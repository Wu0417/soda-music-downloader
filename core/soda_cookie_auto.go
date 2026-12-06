package core

import (
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"
)

// 汽水 Cookie 自动择优：
// 网页端（扫码/手动保存的那份，存在配置里）和本机客户端（SodaMusic 的 Cookies 库）
// 各取一份候选，用同一个探测请求测一次往返延迟，选出「能用且最快」的那份写回配置。

const sodaCookieProbeURL = "https://api.qishui.com/luna/user/info"

// sodaCookieProbeTimeout 单次探测上限，超时即视为不可用。
const sodaCookieProbeTimeout = 4 * time.Second

// sodaLoginCookieNames 这几项任意存在，才认为这份 Cookie 带着登录态。
var sodaLoginCookieNames = []string{"sessionid", "sid_guard", "sessionid_ss", "sid_tt", "uid_tt"}

// SodaCookieCandidate 是一份候选 Cookie。
type SodaCookieCandidate struct {
	Source    string // "web"（网页端/手填）或 "client"（本机客户端）
	Label     string
	Cookie    string
	Count     int
	ExpiresAt time.Time
	Latency   time.Duration
	Reachable bool
	HasLogin  bool
}

// SodaCookiePickResult 是自动择优的结果。
type SodaCookiePickResult struct {
	Source    string
	Label     string
	Count     int
	ExpiresAt time.Time
	Latency   time.Duration
	Cookie    string
}

// sodaCookieHasLogin 判断 Cookie 串里是否带着登录态字段。
func sodaCookieHasLogin(cookie string) bool {
	for _, part := range strings.Split(cookie, ";") {
		name := strings.TrimSpace(strings.SplitN(part, "=", 2)[0])
		for _, want := range sodaLoginCookieNames {
			if name == want {
				return true
			}
		}
	}
	return false
}

// sodaCookieScoreLess 定义「更好」的排序：能带登录态 > 能连通 > 延迟低 > 过期时间晚。
func sodaCookieScoreLess(a, b SodaCookieCandidate) bool {
	if a.HasLogin != b.HasLogin {
		return a.HasLogin
	}
	if a.Reachable != b.Reachable {
		return a.Reachable
	}
	if a.Reachable && b.Reachable && a.Latency != b.Latency {
		return a.Latency < b.Latency
	}
	if !a.ExpiresAt.Equal(b.ExpiresAt) {
		if a.ExpiresAt.IsZero() {
			return false
		}
		if b.ExpiresAt.IsZero() {
			return true
		}
		return a.ExpiresAt.After(b.ExpiresAt)
	}
	return a.Source < b.Source
}

// PickBestSodaCookie 从候选里挑最好的一份（不写配置，便于单测）。
func PickBestSodaCookie(candidates []SodaCookieCandidate) (SodaCookieCandidate, bool) {
	usable := make([]SodaCookieCandidate, 0, len(candidates))
	now := time.Now()
	for _, c := range candidates {
		if strings.TrimSpace(c.Cookie) == "" {
			continue
		}
		if c.Count == 0 {
			c.Count = strings.Count(c.Cookie, "=")
		}
		c.HasLogin = sodaCookieHasLogin(c.Cookie)
		if !c.ExpiresAt.IsZero() && !c.ExpiresAt.After(now) {
			continue
		}
		usable = append(usable, c)
	}
	if len(usable) == 0 {
		return SodaCookieCandidate{}, false
	}
	sort.SliceStable(usable, func(i, j int) bool { return sodaCookieScoreLess(usable[i], usable[j]) })
	return usable[0], true
}

// probeSodaCookie 用真实接口测一次往返，拿到延迟与是否可达。
func probeSodaCookie(cookie string) (time.Duration, bool) {
	req, err := http.NewRequest(http.MethodGet, sodaCookieProbeURL, nil)
	if err != nil {
		return 0, false
	}
	req.Header.Set("Cookie", cookie)
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) SodaMusic")
	client := &http.Client{Timeout: sodaCookieProbeTimeout}
	start := time.Now()
	resp, err := client.Do(req)
	if err != nil {
		return 0, false
	}
	defer resp.Body.Close()
	// 只读掉少量内容即可关闭连接。
	buf := make([]byte, 512)
	_, _ = resp.Body.Read(buf)
	cost := time.Since(start)
	if resp.StatusCode >= 500 {
		return cost, false
	}
	return cost, true
}

// collectSodaCookieCandidates 收集网页端与客户端的候选 Cookie。
func collectSodaCookieCandidates() []SodaCookieCandidate {
	list := make([]SodaCookieCandidate, 0, 2)

	if web := strings.TrimSpace(CM.Get(sodaCookieSource)); web != "" {
		list = append(list, SodaCookieCandidate{
			Source: "web",
			Label:  "网页端登录",
			Cookie: web,
			Count:  strings.Count(web, "="),
		})
	}

	if client, err := ReadSodaClientCookie(); err == nil && client != nil && strings.TrimSpace(client.Cookie) != "" {
		list = append(list, SodaCookieCandidate{
			Source:    "client",
			Label:     "汽水音乐客户端",
			Cookie:    client.Cookie,
			Count:     client.Count,
			ExpiresAt: client.ExpiresAt,
		})
	}

	return list
}

// probeSodaCandidates 并发探测所有候选，回填延迟与可达性。
func probeSodaCandidates(candidates []SodaCookieCandidate) []SodaCookieCandidate {
	var wg sync.WaitGroup
	for i := range candidates {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			latency, reachable := probeSodaCookie(candidates[idx].Cookie)
			candidates[idx].Latency = latency
			candidates[idx].Reachable = reachable
		}(i)
	}
	wg.Wait()
	return candidates
}

// AutoSelectSodaCookie 自动挑选可用且延迟最低的汽水 Cookie 并写入配置。
// overwrite=false 时只在配置为空时写入（启动静默同步用）。
func AutoSelectSodaCookie(overwrite bool) (*SodaCookiePickResult, bool, error) {
	candidates := collectSodaCookieCandidates()
	if len(candidates) == 0 {
		return nil, false, ErrSodaClientCookieNotFound
	}
	if !overwrite && strings.TrimSpace(CM.Get(sodaCookieSource)) != "" && len(candidates) == 1 {
		// 只有一份网页端 Cookie，且不要求覆盖，直接沿用。
		return nil, false, nil
	}

	candidates = probeSodaCandidates(candidates)
	best, ok := PickBestSodaCookie(candidates)
	if !ok {
		return nil, false, ErrSodaClientCookieNotFound
	}

	result := &SodaCookiePickResult{
		Source:    best.Source,
		Label:     best.Label,
		Count:     best.Count,
		ExpiresAt: best.ExpiresAt,
		Latency:   best.Latency,
		Cookie:    best.Cookie,
	}

	current := strings.TrimSpace(CM.Get(sodaCookieSource))
	// 探测全部失败时不要动已有配置，避免把能用的 Cookie 换掉。
	if current != "" && !best.Reachable {
		result.Cookie = current
		result.Source = "web"
		result.Label = "网页端登录（探测失败，保留原值）"
		return result, false, nil
	}

	changed := current != best.Cookie
	if changed {
		CM.SetAll(map[string]string{sodaCookieSource: best.Cookie})
		CM.Save()
	}
	return result, changed, nil
}

// AutoSyncSodaCookieOnStart 启动时静默择优：有更快的可用 Cookie 就换上，绝不因为探测失败清空配置。
func AutoSyncSodaCookieOnStart() {
	_, _, _ = AutoSelectSodaCookie(true)
}