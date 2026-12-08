package core

import (
	"errors"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"
)

// 全平台 Cookie 自动择优。
//
// 每个平台的候选来自三处：
//   1. 已在配置里保存的 Cookie（网页扫码 / 手动粘贴）
//   2. 本机浏览器（Chrome / Edge / Brave / Firefox）里该平台的 Cookie
//   3. 能识别到本机客户端的平台（目前是汽水音乐）
// 然后逐个用真实域名测一次往返延迟，选「带登录态 + 能连通 + 延迟最低」的那份写回配置。

// cookieProbeTimeout 单次探测上限。
const cookieProbeTimeout = 4 * time.Second

// errAppBoundCookie 出现在新版 Chromium 把 Cookie 值换成应用绑定加密时。
var errAppBoundCookie = errors.New("浏览器 Cookie 已启用应用绑定加密")

// cookieLoginNames 通用登录态字段（命中任意一个即认为带登录态）。
var cookieLoginNames = []string{
	"sessionid", "sid_guard", "sessionid_ss", "sid_tt", "uid_tt",
	"sessdata", "music_u", "media-user-token", "__csrf",
	"qm_keyst", "qqmusic_key", "kw_token", "token", "userid",
	"sp_dc", "migu_music_token", "access_token",
}

// platformCookieSpec 描述一个平台的 Cookie 归属。
type platformCookieSpec struct {
	Source     string   // 配置里的键名，例如 "qq"
	Name       string   // 展示名
	Domains    []string // Cookie 库里的 host 关键字（小写）
	ProbeURL   string   // 探测地址
	LoginNames []string // 额外认定的登录态字段
}

// platformCookieSpecs 覆盖所有支持 Cookie 的平台。
func platformCookieSpecs() []platformCookieSpec {
	return []platformCookieSpec{
		{Source: "netease", Name: "网易云音乐", Domains: []string{"music.163.com", "163.com"}, ProbeURL: "https://music.163.com/", LoginNames: []string{"music_u", "__csrf"}},
		{Source: "qq", Name: "QQ 音乐", Domains: []string{"y.qq.com", "qq.com"}, ProbeURL: "https://y.qq.com/", LoginNames: []string{"qm_keyst", "qqmusic_key", "uin"}},
		{Source: "kugou", Name: "酷狗音乐", Domains: []string{"kugou.com"}, ProbeURL: "https://www.kugou.com/", LoginNames: []string{"kugoo", "kg_mid"}},
		{Source: "kuwo", Name: "酷我音乐", Domains: []string{"kuwo.cn"}, ProbeURL: "https://www.kuwo.cn/", LoginNames: []string{"kw_token", "kwmusicid"}},
		{Source: "migu", Name: "咪咕音乐", Domains: []string{"migu.cn"}, ProbeURL: "https://music.migu.cn/", LoginNames: []string{"migu_music_token"}},
		{Source: "fivesing", Name: "5sing", Domains: []string{"5sing.kugou.com", "5sing.com"}, ProbeURL: "https://5sing.kugou.com/"},
		{Source: "jamendo", Name: "Jamendo", Domains: []string{"jamendo.com"}, ProbeURL: "https://www.jamendo.com/"},
		{Source: "joox", Name: "JOOX", Domains: []string{"joox.com"}, ProbeURL: "https://www.joox.com/"},
		{Source: "qianqian", Name: "千千音乐", Domains: []string{"taihe.com", "qianqian.com"}, ProbeURL: "https://music.taihe.com/"},
		{Source: "bilibili", Name: "哔哩哔哩", Domains: []string{"bilibili.com", "b23.tv"}, ProbeURL: "https://api.bilibili.com/x/web-interface/nav", LoginNames: []string{"sessdata"}},
		{Source: "spotify", Name: "Spotify", Domains: []string{"spotify.com"}, ProbeURL: "https://open.spotify.com/", LoginNames: []string{"sp_dc", "sp_key"}},
		{Source: "apple", Name: "Apple Music", Domains: []string{"music.apple.com", "apple.com"}, ProbeURL: "https://music.apple.com/", LoginNames: []string{"media-user-token"}},
		{Source: "soda", Name: "汽水音乐", Domains: []string{"qishui.com"}, ProbeURL: sodaCookieProbeURL, LoginNames: []string{"sessionid", "sid_guard"}},
	}
}

// cookieCandidate 是一份候选 Cookie。
type cookieCandidate struct {
	Source    string
	Origin    string // web / browser / client
	OriginText string
	Cookie    string
	Count     int
	ExpiresAt time.Time
	Latency   time.Duration
	Reachable bool
	HasLogin  bool
}

// PlatformCookieStatus 是单个平台的择优结果，用于界面展示。
type PlatformCookieStatus struct {
	Source    string `json:"source"`
	Name      string `json:"name"`
	Origin    string `json:"origin"`
	OriginText string `json:"origin_text"`
	Count     int    `json:"count"`
	LatencyMS int64  `json:"latency_ms"`
	Reachable bool   `json:"reachable"`
	Changed   bool   `json:"changed"`
	Expires   string `json:"expires,omitempty"`
	Error     string `json:"error,omitempty"`
}

// cookieHeaderHasLogin 判断 Cookie 串是否带登录态。
func cookieHeaderHasLogin(cookie string, extra []string) bool {
	names := cookieLoginNames
	if len(extra) > 0 {
		names = append(append([]string{}, cookieLoginNames...), extra...)
	}
	for _, part := range strings.Split(cookie, ";") {
		name := strings.ToLower(strings.TrimSpace(strings.SplitN(part, "=", 2)[0]))
		if name == "" {
			continue
		}
		for _, want := range names {
			if name == strings.ToLower(want) {
				return true
			}
		}
	}
	return false
}

// cookieCandidateBetter 排序规则：带登录态 > 能连通 > 延迟低 > 过期晚。
func cookieCandidateBetter(a, b cookieCandidate) bool {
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
	return a.Origin < b.Origin
}

// pickBestCookieCandidate 从候选里挑最好的一份。
func pickBestCookieCandidate(candidates []cookieCandidate, now time.Time) (cookieCandidate, bool) {
	usable := make([]cookieCandidate, 0, len(candidates))
	for _, c := range candidates {
		if strings.TrimSpace(c.Cookie) == "" {
			continue
		}
		if !c.ExpiresAt.IsZero() && !c.ExpiresAt.After(now) {
			continue
		}
		usable = append(usable, c)
	}
	if len(usable) == 0 {
		return cookieCandidate{}, false
	}
	sort.SliceStable(usable, func(i, j int) bool { return cookieCandidateBetter(usable[i], usable[j]) })
	return usable[0], true
}

// sanitizeCookieHeader 丢弃含控制字符或非 ASCII 的 Cookie 片段，
// 否则 net/http 会直接拒绝发送整个请求头。
func sanitizeCookieHeader(cookie string) string {
	parts := make([]string, 0, 24)
	for _, part := range strings.Split(cookie, ";") {
		part = strings.TrimSpace(part)
		if part == "" || !strings.Contains(part, "=") {
			continue
		}
		bad := false
		for i := 0; i < len(part); i++ {
			if part[i] < 0x20 || part[i] > 0x7e {
				bad = true
				break
			}
		}
		if bad {
			continue
		}
		parts = append(parts, part)
	}
	return strings.Join(parts, "; ")
}

// probeCookieLatency 用真实域名测一次往返。
func probeCookieLatency(probeURL, cookie string) (time.Duration, bool) {
	if strings.TrimSpace(probeURL) == "" {
		return 0, false
	}
	req, err := http.NewRequest(http.MethodGet, probeURL, nil)
	if err != nil {
		return 0, false
	}
	req.Header.Set("Cookie", cookie)
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0 Safari/537.36")
	client := &http.Client{Timeout: cookieProbeTimeout}
	start := time.Now()
	resp, err := client.Do(req)
	if err != nil {
		return 0, false
	}
	defer resp.Body.Close()
	buf := make([]byte, 512)
	_, _ = resp.Body.Read(buf)
	cost := time.Since(start)
	if resp.StatusCode >= 500 {
		return cost, false
	}
	return cost, true
}

// sodaPlatformCookieCandidates 汽水额外支持从本机客户端取。
func sodaPlatformCookieCandidates() []cookieCandidate {
	client, err := ReadSodaClientCookie()
	if err != nil || client == nil || strings.TrimSpace(client.Cookie) == "" {
		return nil
	}
	return []cookieCandidate{{
		Source:     "soda",
		Origin:     "client",
		OriginText: "汽水音乐客户端",
		Cookie:     client.Cookie,
		Count:      client.Count,
		ExpiresAt:  client.ExpiresAt,
	}}
}

// AutoSelectAllCookies 对所有平台执行一次「自动择优」，返回每个平台的结果。
func AutoSelectAllCookies() []PlatformCookieStatus {
	return autoSelectAllCookies(true)
}

// autoSelectAllCookies 是择优的实际实现。
// includeSoda=false 时完全跳过汽水：启动阶段不再自动读取汽水 Cookie，
// 只能由用户在界面上点「从汽水客户端读取 Cookie」手动触发。
func autoSelectAllCookies(includeSoda bool) []PlatformCookieStatus {
	specs := platformCookieSpecs()
	statuses := make([]PlatformCookieStatus, 0, len(specs))
	now := time.Now()

	for _, spec := range specs {
		if !includeSoda && spec.Source == "soda" {
			continue
		}
		candidates := make([]cookieCandidate, 0, 4)

		if web := strings.TrimSpace(CM.Get(spec.Source)); web != "" {
			candidates = append(candidates, cookieCandidate{
				Source:     spec.Source,
				Origin:     "web",
				OriginText: "网页端登录",
				Cookie:     web,
				Count:      strings.Count(web, "="),
			})
		}

		appBound := false
		if browser, err := readBrowserCookies(spec.Domains); err == nil && browser != nil && strings.TrimSpace(browser.Cookie) != "" {
			candidates = append(candidates, cookieCandidate{
				Source:     spec.Source,
				Origin:     "browser",
				OriginText: browser.Label,
				Cookie:     browser.Cookie,
				Count:      browser.Count,
				ExpiresAt:  browser.ExpiresAt,
			})
		} else if errors.Is(err, errAppBoundCookie) {
			appBound = true
		}

		if spec.Source == "soda" {
			candidates = append(candidates, sodaPlatformCookieCandidates()...)
		}

		status := PlatformCookieStatus{Source: spec.Source, Name: spec.Name}
		if len(candidates) == 0 {
			if appBound {
				status.Error = "浏览器 Cookie 已启用应用绑定加密，需要在网页端重新登录"
			} else {
				status.Error = "没有找到可用 Cookie"
			}
			statuses = append(statuses, status)
			continue
		}

		// 同一份 Cookie 只探测一次。
		seen := make(map[string]int, len(candidates))
		uniq := make([]cookieCandidate, 0, len(candidates))
		for _, c := range candidates {
			c.Cookie = sanitizeCookieHeader(c.Cookie)
			if c.Cookie == "" {
				continue
			}
			c.Count = strings.Count(c.Cookie, "=")
			if idx, ok := seen[c.Cookie]; ok {
				if c.Origin == "browser" {
					uniq[idx].OriginText = c.OriginText
					uniq[idx].Origin = c.Origin
				}
				continue
			}
			c.HasLogin = cookieHeaderHasLogin(c.Cookie, spec.LoginNames)
			seen[c.Cookie] = len(uniq)
			uniq = append(uniq, c)
		}

		var wg sync.WaitGroup
		for i := range uniq {
			wg.Add(1)
			go func(idx int) {
				defer wg.Done()
				latency, reachable := probeCookieLatency(spec.ProbeURL, uniq[idx].Cookie)
				uniq[idx].Latency = latency
				uniq[idx].Reachable = reachable
			}(i)
		}
		wg.Wait()

		best, ok := pickBestCookieCandidate(uniq, now)
		if !ok {
			status.Error = "候选 Cookie 均已过期"
			statuses = append(statuses, status)
			continue
		}

		status.Origin = best.Origin
		status.OriginText = best.OriginText
		status.Count = best.Count
		status.LatencyMS = best.Latency.Milliseconds()
		status.Reachable = best.Reachable
		if !best.ExpiresAt.IsZero() {
			status.Expires = best.ExpiresAt.Local().Format("2006-01-02")
		}

		current := strings.TrimSpace(CM.Get(spec.Source))
		// 探测失败一律不写，避免把能用的换掉、或写入没验证过的 Cookie。
		if !best.Reachable {
			status.Error = "探测失败，已保留原 Cookie"
			statuses = append(statuses, status)
			continue
		}
		if current != best.Cookie {
			CM.SetAll(map[string]string{spec.Source: best.Cookie})
			CM.Save()
			status.Changed = true
		}
		statuses = append(statuses, status)
	}

	return statuses
}

// AutoSelectAllCookiesWithoutSoda 供启动与懒人模式使用：完全不碰汽水 Cookie。
func AutoSelectAllCookiesWithoutSoda() []PlatformCookieStatus {
	return autoSelectAllCookies(false)
}

// AutoSelectAllCookiesOnStart 启动时静默执行一次，不阻塞启动。
// 汽水被排除在外：启动不再自动读取汽水 Cookie。
func AutoSelectAllCookiesOnStart() {
	_ = autoSelectAllCookies(false)
}