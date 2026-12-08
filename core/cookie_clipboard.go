package core

import (
	"strings"
)

// 剪贴板 Cookie：用户把浏览器里的 Cookie 复制到剪贴板，懒人模式一跑就顺手取用。
//
// 为什么需要：落雪那几个音源全是酷我通道，带上登录态 Cookie 才能拿到 320k/无损，
// 不带只能拿到 128k 试听。手动粘贴太麻烦，直接读剪贴板最省事。

// clipboardCookieHint 用一个平台的登录态字段认出 Cookie 属于哪个平台。
type clipboardCookieHint struct {
	Source string
	Names  []string
}

var clipboardCookieHints = []clipboardCookieHint{
	{Source: "kuwo", Names: []string{"kw_token", "kwmusicid", "kw_id", "kw_token", "kwbduss"}},
	{Source: "qq", Names: []string{"qm_keyst", "qqmusic_key", "wxuin"}},
	{Source: "netease", Names: []string{"music_u", "__csrf", "music_a"}},
	{Source: "kugou", Names: []string{"kg_mid", "kg_music", "kugoo"}},
	{Source: "migu", Names: []string{"migu_music_token"}},
	{Source: "bilibili", Names: []string{"sessdata"}},
	{Source: "spotify", Names: []string{"sp_dc", "sp_key"}},
}

// ClipboardCookieResult 是「从剪贴板取 Cookie」的结果，给懒人模式回传给界面。
type ClipboardCookieResult struct {
	Applied bool   `json:"applied"`
	Source  string `json:"source,omitempty"`
	Name    string `json:"name,omitempty"`
	Count   int    `json:"count,omitempty"`
	Reason  string `json:"reason,omitempty"`
}

// normalizeClipboardCookie 把各种粘贴形态收拾成一条标准 Cookie 串：
// 允许带 "Cookie:" 前缀、允许按行分隔、允许包一层引号。
func normalizeClipboardCookie(raw string) string {
	text := strings.TrimSpace(raw)
	if text == "" {
		return ""
	}
	if index := strings.Index(strings.ToLower(text), "cookie:"); index >= 0 && index < 8 {
		text = text[index+len("cookie:"):]
	}
	text = strings.Trim(text, "\"'` \r\n\t")
	text = strings.ReplaceAll(text, "\r\n", "; ")
	text = strings.ReplaceAll(text, "\n", "; ")
	text = strings.ReplaceAll(text, "\t", " ")
	return sanitizeCookieHeader(text)
}

// detectCookieSource 靠登录态字段认平台，认不出来返回空。
func detectCookieSource(cookie string) string {
	names := make(map[string]bool, 16)
	for _, part := range strings.Split(cookie, ";") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		name := strings.ToLower(strings.TrimSpace(strings.SplitN(part, "=", 2)[0]))
		if name != "" {
			names[name] = true
		}
	}
	for _, hint := range clipboardCookieHints {
		for _, want := range hint.Names {
			if names[strings.ToLower(want)] {
				return hint.Source
			}
		}
	}
	return ""
}

// looksLikeCookie 判断一段文本够不够像 Cookie，避免把随手复制的一句话写进配置。
func looksLikeCookie(cookie string) bool {
	if len(cookie) < 8 || len(cookie) > 8192 {
		return false
	}
	pairs := 0
	for _, part := range strings.Split(cookie, ";") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		if !strings.Contains(part, "=") {
			return false
		}
		pairs++
	}
	return pairs >= 2
}

// ApplyClipboardCookie 读剪贴板里的 Cookie 并写入配置。没有可用内容时什么也不做。
func ApplyClipboardCookie() ClipboardCookieResult {
	raw, err := ReadClipboardText()
	if err != nil {
		return ClipboardCookieResult{Reason: err.Error()}
	}
	cookie := normalizeClipboardCookie(raw)
	if cookie == "" {
		return ClipboardCookieResult{Reason: "剪贴板里没有 Cookie"}
	}
	if !looksLikeCookie(cookie) {
		return ClipboardCookieResult{Reason: "剪贴板内容不像 Cookie，已忽略"}
	}
	source := detectCookieSource(cookie)
	note := ""
	if source == "" {
		// 认不出平台时按酷我处理：懒人模式里这几个音源全是酷我通道。
		source = "kuwo"
		note = "未识别到平台字段，按酷我写入"
	}
	count := strings.Count(cookie, "=")
	if current := strings.TrimSpace(CM.Get(source)); current == cookie {
		return ClipboardCookieResult{Source: source, Name: clipboardSourceName(source), Count: count, Reason: "剪贴板 Cookie 与当前一致" + noteSuffix(note)}
	}
	CM.SetAll(map[string]string{source: cookie})
	CM.Save()
	result := ClipboardCookieResult{Applied: true, Source: source, Name: clipboardSourceName(source), Count: count}
	if note != "" {
		result.Reason = note
	}
	return result
}

func noteSuffix(note string) string {
	if note == "" {
		return ""
	}
	return "（" + note + "）"
}

func clipboardSourceName(source string) string {
	for _, spec := range platformCookieSpecs() {
		if spec.Source == source {
			return spec.Name
		}
	}
	return source
}
