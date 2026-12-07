package web

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/guohuiyuan/music-lib/model"

	"github.com/guohuiyuan/go-music-dl/core"
)

// lazySourceEntry 是懒人模式实测可用的一路搜索源。
type lazySourceEntry struct {
	Source       string `json:"source"`
	Name         string `json:"name"`
	LatencyMS    int64  `json:"latency_ms"`
	Count        int    `json:"count"`
	HasCookie    bool   `json:"has_cookie"`
	BestQuality  string `json:"best_quality,omitempty"`
	QualityLabel string `json:"quality_label,omitempty"`
	Reason       string `json:"reason,omitempty"`
}

const (
	lazyProbeKeyword = "晴天"
	// 单源探测预算上限：绝大多数平台 1 秒内返回，超过这个时间就不再等。
	lazyProbeTimeout = 3200 * time.Millisecond
	// 音质档位补测预算与并发上限：够用就好，不为它拖慢整体响应。
	lazyQualityBudget   = 900 * time.Millisecond
	lazyQualityProbeCap = 8
	// 同时出网的平台数：太多会在弱网互相抢带宽，太少排队拖慢整体。
	lazyProbeConcurrency = 8
)

// lazySourceLatency 记录每个源上一次实测耗时，下一次给它更贴合的等待预算，
// 快的源不等满，慢的源也不会被过早判死。
var lazySourceLatency sync.Map // source -> int64 毫秒

// 音质从低到高，用来在所有可选项里挑最高的一档。
var lazyQualityRank = map[model.AudioQuality]int{
	model.AudioQualityPreview:  0,
	model.AudioQualityLow:      1,
	model.AudioQualityStandard: 2,
	model.AudioQualityHigher:   3,
	model.AudioQualityHigh:     4,
	model.AudioQualityLossless: 5,
	model.AudioQualityHiRes:    6,
	model.AudioQualityUltra:    7,
	model.AudioQualitySpatial:  8,
	model.AudioQualityVivid:    9,
	model.AudioQualityAtmos:    10,
	model.AudioQualityAtmos51:  11,
	model.AudioQualityMaster:   12,
}

// bestAudioQualityOption 在平台给出的可选项里挑最高的一档，同档优先非会员档。
func bestAudioQualityOption(options []model.AudioQualityOption) (model.AudioQualityOption, bool) {
	var best model.AudioQualityOption
	found := false
	for _, option := range options {
		if option.Value == model.AudioQualityAuto {
			continue
		}
		if !found {
			best, found = option, true
			continue
		}
		left, right := lazyQualityRank[option.Value], lazyQualityRank[best.Value]
		switch {
		case left > right:
			best = option
		case left == right && best.VIP && !option.VIP:
			best = option
		case left == right && option.Bitrate > best.Bitrate:
			best = option
		}
	}
	return best, found
}

// probeQualityOptions 补测单个平台的音质档位，最多等 2 秒，避免整体被拖住。
func probeQualityOptions(source string) []model.AudioQualityOption {
	type result struct {
		options []model.AudioQualityOption
	}
	done := make(chan result, 1)
	go func() {
		options, _ := core.GetAudioQualityOptions(source)
		done <- result{options: options}
	}()
	select {
	case res := <-done:
		return res.options
	case <-time.After(lazyQualityBudget):
		return nil
	}
}

// probeSearchSource 真发一次搜索，确认这一路源现在能不能搜出东西。
// 返回结果数、耗时、状态：ok / empty（有响应但没结果）/ timeout / error。
func probeSearchSource(source string) (int, int64, string) {
	fn := core.GetSearchFunc(source)
	if fn == nil {
		return 0, 0, "error"
	}
	type result struct {
		count  int
		took   time.Duration
		status string
	}
	done := make(chan result, 1)
	started := time.Now()
	go func() {
		songs, err := fn(lazyProbeKeyword)
		took := time.Since(started)
		switch {
		case err != nil:
			done <- result{0, took, "error"}
		case len(songs) == 0:
			done <- result{0, took, "empty"}
		default:
			done <- result{len(songs), took, "ok"}
		}
	}()
	budget := probeBudget(source)
	select {
	case res := <-done:
		return res.count, res.took.Milliseconds(), res.status
	case <-time.After(budget):
		return 0, budget.Milliseconds(), "timeout"
	}
}

// probeSearchSourceSlow 用更长的预算补测慢源，结果不阻塞首屏。
func probeSearchSourceSlow(source string) (int, int64, string) {
	fn := core.GetSearchFunc(source)
	if fn == nil {
		return 0, 0, "error"
	}
	type result struct {
		count  int
		took   time.Duration
		status string
	}
	done := make(chan result, 1)
	started := time.Now()
	go func() {
		songs, err := fn(lazyProbeKeyword)
		took := time.Since(started)
		switch {
		case err != nil:
			done <- result{0, took, "error"}
		case len(songs) == 0:
			done <- result{0, took, "empty"}
		default:
			done <- result{len(songs), took, "ok"}
		}
	}()
	budget := 12 * time.Second
	select {
	case res := <-done:
		return res.count, res.took.Milliseconds(), res.status
	case <-time.After(budget):
		return 0, budget.Milliseconds(), "timeout"
	}
}

// probeBudget 给已知很慢的源更短的等待时间，别让一个源决定整体速度。
func probeBudget(source string) time.Duration {
	if source == "spotify" {
		return 2500 * time.Millisecond
	}
	if value, ok := lazySourceLatency.Load(source); ok {
		if last, _ := value.(int64); last > 0 {
			budget := time.Duration(last*2)*time.Millisecond + 600*time.Millisecond
			if budget < 1200*time.Millisecond {
				budget = 1200 * time.Millisecond
			}
			if budget > lazyProbeTimeout {
				budget = lazyProbeTimeout
			}
			return budget
		}
	}
	return lazyProbeTimeout
}

// rememberLazyLatency 记录实测耗时，供下次探测自适应预算。
func rememberLazyLatency(source string, ms int64) {
	if source == "" || ms <= 0 {
		return
	}
	lazySourceLatency.Store(source, ms)
}

var lastSearchActivity int64

// markSearchActivity 记录前台搜索时间，供后台探测让路。
func markSearchActivity() { atomic.StoreInt64(&lastSearchActivity, time.Now().UnixNano()) }

// waitSearchQuiet 前台刚发起搜索时先等一等，别和用户这次搜索抢带宽。
func waitSearchQuiet() {
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		last := atomic.LoadInt64(&lastSearchActivity)
		if last == 0 || time.Since(time.Unix(0, last)) > 700*time.Millisecond {
			return
		}
		time.Sleep(100 * time.Millisecond)
	}
}

// probeWithRetry 失败（超时或报错）时补测一次：单次抖动不该让一个源被判死。
func probeWithRetry(source string) lazySourceEntry {
	waitSearchQuiet()
	count, latency, status := probeSearchSource(source)
	// 只有「很快失败」才补测一次：慢失败再试一次等于把整体时间翻倍。
	if (status == "error" || status == "empty") && latency < 1500 {
		if retryCount, retryLatency, retryStatus := probeSearchSource(source); retryStatus == "ok" {
			count, latency, status = retryCount, retryLatency, "ok"
		} else {
			rememberLazyLatency(source, latency)
		}
	} else if status == "ok" {
		rememberLazyLatency(source, latency)
	}
	entry := lazySourceEntry{Source: source, Name: core.GetSourceDescription(source), LatencyMS: latency, Reason: status}
	if status == "ok" {
		entry.Count = count
	}
	return entry
}

func lazyProbeSources() []string {
	all := core.GetAllSourceNames()
	sources := make([]string, 0, len(all))
	for _, source := range all {
		if strings.EqualFold(source, "local") {
			continue
		}
		sources = append(sources, source)
	}
	return sources
}

// registerLazyModeRoutes 注册懒人模式：Cookie 择优、全平台实测、音质识别三件事并行跑。
func registerLazyModeRoutes(api *gin.RouterGroup) {
	api.POST("/lazy_mode", func(c *gin.Context) {
		// 懒人模式一启动就把本机服务拉起来（命中缓存也照拉，失败不阻塞返回）。
		ensureLocalServicesForLazy()
		// 先尝试从上次运行留下的快照恢复：重启后第一次点也是秒开。
		loadLazyDiskCache()
		// 有任何可用历史结果就先立即返回，再后台补测刷新：
		// 用户看到的永远是「马上有反馈」，探测在暗处完成。
		if payload, ok := lazyCacheAny(); ok {
			go lazyRefresh()
			c.JSON(http.StatusOK, withFreshLocalServices(payload))
			return
		}
		c.JSON(http.StatusOK, runLazyModeProbe())
	})
}

// lazyCache 保存上一次实测结果，供短时间内重复请求直接复用。
var lazyCache struct {
	mu      sync.Mutex
	payload gin.H
	at      time.Time
	running bool
}

const lazyCacheTTL = 3 * time.Minute

func lazyCacheFresh(ttl time.Duration) (gin.H, bool) {
	lazyCache.mu.Lock()
	defer lazyCache.mu.Unlock()
	if lazyCache.payload == nil || time.Since(lazyCache.at) > ttl {
		return nil, false
	}
	return lazyCache.payload, true
}

func lazyCacheStore(payload gin.H) {
	lazyCache.mu.Lock()
	lazyCache.payload = payload
	lazyCache.at = time.Now()
	lazyCache.mu.Unlock()
	// 落盘一份快照：下次启动哪怕网络还没热，也能立刻给出一套可用源。
	go lazyCachePersist(payload)
}

// lazyCacheAny 返回任何未过期的历史结果（最多 6 小时），用于秒回。
func lazyCacheAny() (gin.H, bool) {
	lazyCache.mu.Lock()
	defer lazyCache.mu.Unlock()
	if lazyCache.payload == nil {
		return nil, false
	}
	if time.Since(lazyCache.at) > 6*time.Hour {
		return nil, false
	}
	return lazyCache.payload, true
}

var lazyDiskOnce sync.Once

func lazyDiskPath() string {
	return filepath.Join(filepath.Dir(core.ConfigDBPath()), "lazy_cache.json")
}

// lazyCachePersist 把最近一次实测结果写入磁盘，重启后可以秒开。
func lazyCachePersist(payload gin.H) {
	data, err := json.Marshal(payload)
	if err != nil {
		return
	}
	path := lazyDiskPath()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return
	}
	_ = os.WriteFile(path, data, 0o644)
}

// loadLazyDiskCache 在第一次请求时把磁盘快照读进内存。
func loadLazyDiskCache() {
	lazyDiskOnce.Do(func() {
		path := lazyDiskPath()
		data, err := os.ReadFile(path)
		if err != nil {
			return
		}
		var payload gin.H
		if err := json.Unmarshal(data, &payload); err != nil || payload == nil {
			return
		}
		at := time.Now()
		if info, err := os.Stat(path); err == nil {
			at = info.ModTime()
		}
		lazyCache.mu.Lock()
		if lazyCache.payload == nil {
			lazyCache.payload = payload
			lazyCache.at = at
		}
		lazyCache.mu.Unlock()
	})
}

// lazyRefresh 后台补测一次，保证缓存不过期，且同一时间只跑一轮。
func lazyRefresh() {
	lazyCache.mu.Lock()
	if lazyCache.running {
		lazyCache.mu.Unlock()
		return
	}
	lazyCache.running = true
	lazyCache.mu.Unlock()
	defer func() {
		lazyCache.mu.Lock()
		lazyCache.running = false
		lazyCache.mu.Unlock()
	}()
	_ = runLazyModeProbe()
}

// runLazyModeProbe 真跑一轮：Cookie 择优 + 全源实测 + 音质同步。
func runLazyModeProbe() gin.H {
	started := time.Now()
	// 懒人模式启动即自动拉起本机服务（网易云 UNM 解锁 + 多平台源服务）。
	ensureLocalServicesForLazy()
	sources := lazyProbeSources()
	probes := make([]lazySourceEntry, len(sources))

	// 两件事同时开跑：一边换最快的 Cookie，一边先用现有 Cookie 实测搜索。
	autoCh := make(chan []core.PlatformCookieStatus, 1)
	go func() { autoCh <- core.AutoSelectAllCookies() }()

	var wg sync.WaitGroup
	// 同时最多 6 路出网：一口气开十几个连接会在弱网和开机瞬间互相抢带宽，
	// 既拖慢搜索，也让界面掉帧；限流后整体更快更稳。
	sem := make(chan struct{}, lazyProbeConcurrency)
	for i, source := range sources {
		wg.Add(1)
		go func(index int, name string) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			probes[index] = probeWithRetry(name)
		}(i, source)
	}

	// 懒人模式一跑起来就把本机服务拉起，并把状态一并带回去。
	svcCh := make(chan []core.LocalServiceInfo, 1)
	go func() { svcCh <- core.LocalServiceList() }()

	// Cookie 落定后立刻并行探测各平台可用音质（优先命中快照，没命中再补测）。
	statuses := <-autoCh
	qualityCh := make(chan map[string][]model.AudioQualityOption, 1)
	go func() {
		options, _ := core.GetAllAudioQualityOptions()
		qualityCh <- options
	}()

	wg.Wait()
	qualities := <-qualityCh

	// Cookie 换过的那几个源，用新 Cookie 再测一次，保证排序和可用性是真实的。
	changed := make(map[string]bool, len(statuses))
	updated := make([]string, 0, len(statuses))
	for _, status := range statuses {
		if status.Changed {
			changed[status.Source] = true
			updated = append(updated, status.Source)
		}
	}
	if len(changed) > 0 {
		retrySem := make(chan struct{}, 6)
		var retryWG sync.WaitGroup
		for i := range probes {
			if !changed[probes[i].Source] {
				continue
			}
			// 第一轮就超时的源不重测：再来 6 秒会把整体拖到十几秒。
			if probes[i].Reason == "timeout" || time.Since(started) > 7*time.Second {
				continue
			}
			retryWG.Add(1)
			go func(index int) {
				defer retryWG.Done()
				retrySem <- struct{}{}
				defer func() { <-retrySem }()
				probes[index] = probeWithRetry(sources[index])
			}(i)
		}
		retryWG.Wait()
	}

	// 音质快照有整体预算，个别平台可能没赶上；这里对缺档位的可用源再补测一次。
	missing := make([]string, 0, len(probes))
	for _, entry := range probes {
		// 插件源没有音质档位这个概念，别为它们空等补测。
		if core.PluginSourceDescription(entry.Source) != "" {
			continue
		}
		if entry.Count > 0 && len(qualities[entry.Source]) == 0 {
			missing = append(missing, entry.Source)
		}
	}
	if len(missing) > lazyQualityProbeCap {
		missing = missing[:lazyQualityProbeCap]
	}
	if len(missing) > 0 {
		extraSem := make(chan struct{}, 4)
		var extraWG sync.WaitGroup
		var extraMu sync.Mutex
		for _, source := range missing {
			extraWG.Add(1)
			go func(name string) {
				defer extraWG.Done()
				extraSem <- struct{}{}
				defer func() { <-extraSem }()
				options := probeQualityOptions(name)
				if len(options) == 0 {
					return
				}
				extraMu.Lock()
				qualities[name] = options
				extraMu.Unlock()
			}(source)
		}
		extraWG.Wait()
	}

	cookieSet := core.CM.GetAll()
	available := make([]lazySourceEntry, 0, len(probes))
	unavailable := make([]lazySourceEntry, 0, len(probes))
	for _, entry := range probes {
		entry.HasCookie = strings.TrimSpace(cookieSet[entry.Source]) != ""
		if entry.Count > 0 {
			available = append(available, entry)
		} else {
			unavailable = append(unavailable, entry)
		}
	}
	sort.SliceStable(available, func(i, j int) bool {
		return available[i].LatencyMS < available[j].LatencyMS
	})
	sort.SliceStable(unavailable, func(i, j int) bool {
		return unavailable[i].LatencyMS < unavailable[j].LatencyMS
	})

	// 把每个可用源的最高音质写成默认值，同步到「下载与同步」。
	// 这次没探到档位的平台保留原有默认值，避免一次网络抖动把设置清空。
	synced := make([]string, 0, len(available))
	qualityTotal := 0
	if len(available) > 0 {
		settings := core.GetWebSettings()
		if settings.AudioQualityDefaults == nil {
			settings.AudioQualityDefaults = make(map[string]string, len(available))
		}
		for i := range available {
			entry := &available[i]
			option, ok := bestAudioQualityOption(qualities[entry.Source])
			if ok {
				entry.BestQuality = string(option.Value)
				entry.QualityLabel = option.Label
				if settings.AudioQualityDefaults[entry.Source] != string(option.Value) {
					synced = append(synced, entry.Source)
				}
				settings.AudioQualityDefaults[entry.Source] = string(option.Value)
			}
			if strings.TrimSpace(settings.AudioQualityDefaults[entry.Source]) != "" {
				qualityTotal++
			}
		}
		if err := core.SaveWebSettings(settings); err != nil {
			synced = nil
		}
	}

	services := <-svcCh
	payload := gin.H{
		"status":         "ok",
		"local_services": services,
		"updated":       updated,
		"available":     available,
		"unavailable":   unavailable,
		"quality_sync":  synced,
		"quality_total": qualityTotal,
		"netease_unlock": gin.H{
			"name":      "网易云·UNM 解锁",
			"available": core.UnmAvailable(),
		},
		"probed":     len(probes),
		"elapsed_ms": time.Since(started).Milliseconds(),
	}
	// 超时的慢源不拖首屏，改到后台继续测；测通了就把结果补进缓存，
	// 下一次点开（或自动刷新）就能看到它，既不丢源也不卡界面。
	slow := make([]string, 0, 4)
	for _, entry := range probes {
		if entry.Reason == "timeout" {
			slow = append(slow, entry.Source)
		}
	}
	if len(slow) > 0 {
		payload["slow_pending"] = len(slow)
	}
	lazyCacheStore(payload)
	if len(slow) > 0 {
		go completeSlowProbes(payload, slow)
	}
	return payload
}

// completeSlowProbes 在后台补测首轮超时的源，成功后原地更新共享缓存。
func completeSlowProbes(payload gin.H, sources []string) {
	sem := make(chan struct{}, 3)
	var wg sync.WaitGroup
	var mu sync.Mutex
	for _, source := range sources {
		wg.Add(1)
		go func(name string) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			count, latency, status := probeSearchSourceSlow(name)
			if status != "ok" {
				return
			}
			rememberLazyLatency(name, latency)

			mu.Lock()
			defer mu.Unlock()
			available, _ := payload["available"].([]lazySourceEntry)
			unavailable, _ := payload["unavailable"].([]lazySourceEntry)
			index := -1
			for i := range unavailable {
				if unavailable[i].Source == name {
					index = i
					break
				}
			}
			if index < 0 {
				return
			}
			entry := unavailable[index]
			entry.Count = count
			entry.LatencyMS = latency
			entry.Reason = ""
			entry.HasCookie = true
			unavailable = append(unavailable[:index], unavailable[index+1:]...)
			available = append(available, entry)
			sort.SliceStable(available, func(i, j int) bool {
				return available[i].LatencyMS < available[j].LatencyMS
			})
			payload["available"] = available
			payload["unavailable"] = unavailable
			payload["slow_pending"] = 0
			lazyCacheStore(payload)
		}(source)
	}
	wg.Wait()
}

var (
	lazySvcMu sync.Mutex
	lazySvcAt time.Time
)

// ensureLocalServicesForLazy 懒人模式触发的本机服务自启（30 秒内只尝试一次）。
func ensureLocalServicesForLazy() {
	allUp := core.UnmAvailable() && core.NodeSrcAvailable()
	lazySvcMu.Lock()
	if allUp || time.Since(lazySvcAt) < 3*time.Second {
		lazySvcAt = time.Now()
		lazySvcMu.Unlock()
		return
	}
	lazySvcAt = time.Now()
	lazySvcMu.Unlock()
	// 真有服务没起来才拉，且放到后台跑，不拖慢懒人模式的返回。
	go func() {
		core.EnsureUnmServer()
		core.EnsureNodeSrc()
	}()
}
// withFreshLocalServices 复制一份缓存 payload，并把本机服务状态换成当下的实时值。
func withFreshLocalServices(payload gin.H) gin.H {
	copied := make(gin.H, len(payload)+1)
	for key, value := range payload {
		copied[key] = value
	}
	copied["local_services"] = core.LocalServiceList()
	return copied
}