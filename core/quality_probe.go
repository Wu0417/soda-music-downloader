package core

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/guohuiyuan/music-lib/model"
)

// 音质探测：点「下载」时才跑，只把「真的能取到直链」的档位显示出来，
// 同时给出真实体积（Content-Range 总长）。
//
// 判定规则：
//   - 取不到直链的档位直接丢弃（不展示没识别出来的音质）；
//   - 多个档位落到同一条流（源在做降级兜底）只保留最高一档，避免出现两行一样的东西；
//   - 体积按真实总长显示，取不到长度就不显示体积，而不是编一个。
//
// 结果按 源 + 曲目 + 平台 缓存 10 分钟。

type qualityProbeEntry struct {
	options []SourceQualityOption
	expire  time.Time
}

var (
	qualityProbeMu    sync.Mutex
	qualityProbeCache = make(map[string]qualityProbeEntry, 128)
)

const (
	qualityProbeTTL      = 10 * time.Minute
	qualityProbeBudget   = 7 * time.Second
	qualityProbeAttempts = 8
)

// qualityRank 用于跨档位比较：数字越大越「高档」。
func qualityRank(value string) int {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "flac24bit", "flac24", "master":
		return 60
	case "flac", "lossless":
		return 50
	case "hires":
		return 45
	case "spatial", "atmos":
		return 40
	case "vivid":
		return 35
	case "320k", "320", "high", "exhigh":
		return 30
	case "192k", "192", "higher":
		return 20
	case "128k", "128", "standard":
		return 10
	case "64k", "64", "low":
		return 5
	}
	return 0
}

type probeResult struct {
	option SourceQualityOption
	url    string
	ok     bool
}

// probeOneTier 尝试取这一档的直链，并量一次真实体积。
func probeOneTier(source string, song *model.Song, option SourceQualityOption, duration int) probeResult {
	probeSong := *song
	extra := make(map[string]string, len(song.Extra)+1)
	for k, v := range song.Extra {
		extra[k] = v
	}
	extra["quality"] = option.Value
	probeSong.Extra = extra

	var urlStr string
	var err error
	if IsPluginSource(source) {
		entry, ok := findPlugin(source)
		if !ok {
			return probeResult{}
		}
		urlStr, err = pluginDownloadURL(entry, &probeSong)
		if err != nil || strings.TrimSpace(urlStr) == "" {
			return probeResult{}
		}
		// 脚本会按档位降级兜底：只有真的拿到这一档才算数。
		actual := strings.ToLower(strings.TrimSpace(probeSong.Extra["quality_actual"]))
		if actual != "" && qualityRank(actual) < qualityRank(option.Value) {
			return probeResult{}
		}
	} else {
		fn := GetDownloadFuncWithQuality(source, option.Value)
		if fn == nil {
			return probeResult{}
		}
		urlStr, err = fn(&probeSong)
		if err != nil || strings.TrimSpace(urlStr) == "" {
			return probeResult{}
		}
	}

	size, kbps := measureMediaSize(urlStr, source, duration)
	if size > 0 {
		option.Size = size
	}
	if kbps > 0 {
		// 用「实测」码率命名这一档：源标注的档位经常名不副实，
		// 原始标注挪到副标题，免得出现「超清母带 220kbps」这种自相矛盾。
		declared := option.Label
		if option.Detail != "" {
			declared += " · " + option.Detail
		}
		option.Bitrate = kbps
		if label := labelByMeasuredBitrate(kbps); label != "" {
			option.Label = label
		}
		option.Detail = "源标注 " + declared
	}
	return probeResult{option: option, url: urlStr, ok: true}
}

// labelByMeasuredBitrate 把实测码率翻成人话，界面按它显示档位名。
func labelByMeasuredBitrate(kbps int) string {
	switch {
	case kbps >= 800:
		return "无损 / 母带级"
	case kbps >= 280:
		return "高品质 320k"
	case kbps >= 160:
		return "较高品质 192k"
	case kbps >= 96:
		return "标准 128k"
	case kbps > 0:
		return fmt.Sprintf("低码率 %d kbps", kbps)
	}
	return ""
}

// measureMediaSize 用 Range 请求拿总长度，并按时长折算实际码率。
func measureMediaSize(urlStr, source string, duration int) (int64, int) {
	req, err := BuildSourceRequest("GET", urlStr, source, "bytes=0-1")
	if err != nil {
		return 0, 0
	}
	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Do(req)
	if err != nil || resp == nil {
		return 0, 0
	}
	defer func() {
		_ = resp.Body.Close()
	}()
	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusPartialContent {
		return 0, 0
	}
	var size int64
	if cr := resp.Header.Get("Content-Range"); cr != "" {
		if parts := strings.Split(cr, "/"); len(parts) == 2 {
			size, _ = strconv.ParseInt(strings.TrimSpace(parts[1]), 10, 64)
		}
	}
	if size <= 0 {
		size = resp.ContentLength
	}
	if size <= 0 {
		return 0, 0
	}
	kbps := 0
	if duration > 0 {
		kbps = int(size * 8 / int64(duration) / 1000)
	}
	return size, kbps
}

// ProbeQualityTiers 并发探测每档，只返回真能取到直链的档位（保持声明顺序）。
func ProbeQualityTiers(source string, song *model.Song, options []SourceQualityOption) []SourceQualityOption {
	if song == nil || len(options) == 0 {
		return nil
	}
	key := fmt.Sprintf("%s|%s|%s|%d", strings.ToLower(source), song.ID, song.Extra["lx_source"], song.Duration)
	now := time.Now()
	qualityProbeMu.Lock()
	if hit, ok := qualityProbeCache[key]; ok && hit.expire.After(now) {
		cached := append([]SourceQualityOption(nil), hit.options...)
		qualityProbeMu.Unlock()
		return cached
	}
	qualityProbeMu.Unlock()

	sem := make(chan struct{}, qualityProbeAttempts)
	outCh := make(chan probeResult, len(options))
	for _, opt := range options {
		go func(option SourceQualityOption) {
			sem <- struct{}{}
			defer func() { <-sem }()
			outCh <- probeOneTier(source, song, option, song.Duration)
		}(opt)
	}

	deadline := time.After(qualityProbeBudget)
	collected := 0
	results := make([]probeResult, 0, len(options))
	for collected < len(options) {
		select {
		case res := <-outCh:
			collected++
			if res.ok {
				results = append(results, res)
			}
		case <-deadline:
			collected = len(options)
		}
	}

	// 同一条流只留最高档（源的兜底会让低档位返回高档位的地址）。
	order := make(map[string]int, len(options))
	for i, opt := range options {
		order[strings.ToLower(opt.Value)] = i
	}
	for i := 1; i < len(results); i++ {
		for j := i; j > 0 && order[strings.ToLower(results[j].option.Value)] < order[strings.ToLower(results[j-1].option.Value)]; j-- {
			results[j], results[j-1] = results[j-1], results[j]
		}
	}
	kept := make([]SourceQualityOption, 0, len(results))
	seenURL := make(map[string]bool, len(results))
	seenShape := make(map[string]bool, len(results))
	for _, res := range results {
		urlKey := res.url
		if idx := strings.IndexByte(urlKey, '?'); idx > 0 {
			urlKey = urlKey[:idx]
		}
		if urlKey != "" && seenURL[urlKey] {
			continue
		}
		if urlKey != "" {
			seenURL[urlKey] = true
		}
		shape := fmt.Sprintf("%d|%d", res.option.Bitrate, res.option.Size)
		if res.option.Size > 0 && seenShape[shape] {
			continue
		}
		if res.option.Size > 0 {
			seenShape[shape] = true
		}
		kept = append(kept, res.option)
	}

	qualityProbeMu.Lock()
	if len(qualityProbeCache) > 256 {
		for k, v := range qualityProbeCache {
			if v.expire.Before(now) {
				delete(qualityProbeCache, k)
			}
		}
	}
	qualityProbeCache[key] = qualityProbeEntry{
		options: append([]SourceQualityOption(nil), kept...),
		expire:  now.Add(qualityProbeTTL),
	}
	qualityProbeMu.Unlock()
	return kept
}