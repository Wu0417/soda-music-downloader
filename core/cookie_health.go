package core

import (
	"sort"
	"strings"
	"sync"
	"time"
)

// CookieHealth 是单个平台 Cookie 的体检结果。
type CookieHealth struct {
	Source    string `json:"source"`
	Name      string `json:"name"`
	HasCookie bool   `json:"has_cookie"`
	HasLogin  bool   `json:"has_login"`
	Reachable bool   `json:"reachable"`
	LatencyMS int64  `json:"latency_ms"`
	State     string `json:"state"`
	Message   string `json:"message"`
}

// Cookie 体检结果缓存，避免每次打开设置页都重新探测一遍。
var (
	cookieHealthCache   []CookieHealth
	cookieHealthCacheAt time.Time
	cookieHealthMu      sync.Mutex
)

const cookieHealthCacheTTL = 10 * time.Minute

// CookieHealthCounts 汇总各状态数量，供自检面板展示。
func CookieHealthCounts(items []CookieHealth) map[string]int {
	counts := map[string]int{
		"total":         len(items),
		"ok":            0,
		"empty":         0,
		"login_missing": 0,
		"unreachable":   0,
	}
	for _, item := range items {
		counts[item.State]++
	}
	return counts
}

// CheckCookieHealth 并发探测所有平台当前配置的 Cookie 是否还能用。
// force 为 true 时跳过缓存。
func CheckCookieHealth(force bool) []CookieHealth {
	cookieHealthMu.Lock()
	if !force && !cookieHealthCacheAt.IsZero() && time.Since(cookieHealthCacheAt) < cookieHealthCacheTTL {
		cached := append([]CookieHealth(nil), cookieHealthCache...)
		cookieHealthMu.Unlock()
		return cached
	}
	cookieHealthMu.Unlock()

	specs := platformCookieSpecs()
	results := make([]CookieHealth, len(specs))
	var wg sync.WaitGroup
	for i, spec := range specs {
		wg.Add(1)
		go func(idx int, spec platformCookieSpec) {
			defer wg.Done()
			item := CookieHealth{Source: spec.Source, Name: spec.Name}
			cookie := sanitizeCookieHeader(strings.TrimSpace(CM.Get(spec.Source)))
			if cookie == "" {
				item.State = "empty"
				item.Message = "未配置 Cookie"
				results[idx] = item
				return
			}
			item.HasCookie = true
			item.HasLogin = cookieHeaderHasLogin(cookie, spec.LoginNames)
			latency, ok := probeCookieLatency(spec.ProbeURL, cookie)
			item.Reachable = ok
			item.LatencyMS = latency.Milliseconds()
			switch {
			case !ok:
				item.State = "unreachable"
				item.Message = "探测失败，Cookie 可能已失效，建议重新登录"
			case !item.HasLogin:
				item.State = "login_missing"
				item.Message = "能访问但未识别到登录态，可能只有试听音质"
			default:
				item.State = "ok"
				item.Message = "可用"
			}
			results[idx] = item
		}(i, spec)
	}
	wg.Wait()

	sort.Slice(results, func(i, j int) bool { return results[i].Source < results[j].Source })

	cookieHealthMu.Lock()
	cookieHealthCache = append([]CookieHealth(nil), results...)
	cookieHealthCacheAt = time.Now()
	cookieHealthMu.Unlock()
	return results
}

// CookieHealthSnapshot 返回最近一次体检结果（可能为空）。设置页首屏用它，避免等待探测。
func CookieHealthSnapshot() ([]CookieHealth, time.Time) {
	cookieHealthMu.Lock()
	defer cookieHealthMu.Unlock()
	return append([]CookieHealth(nil), cookieHealthCache...), cookieHealthCacheAt
}
