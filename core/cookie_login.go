package core

import "strings"

// 内置登录窗口用到的平台信息：登录页地址、Cookie 归属域名、登录态字段名。

var platformLoginURLs = map[string]string{
	"netease":  "https://music.163.com/",
	"qq":       "https://y.qq.com/",
	"kugou":    "https://www.kugou.com/",
	"kuwo":     "https://www.kuwo.cn/",
	"migu":     "https://music.migu.cn/",
	"fivesing": "https://5sing.kugou.com/",
	"jamendo":  "https://www.jamendo.com/",
	"joox":     "https://www.joox.com/",
	"qianqian": "https://music.taihe.com/",
	"bilibili": "https://www.bilibili.com/",
	"spotify":  "https://open.spotify.com/",
	"apple":    "https://music.apple.com/",
	"soda":     "https://qishui.douyin.com/",
}

// PlatformLoginTarget 返回 source 对应的登录页、域名与登录态字段。
func PlatformLoginTarget(source string) (loginURL string, domains []string, loginNames []string, name string, ok bool) {
	source = strings.ToLower(strings.TrimSpace(source))
	for _, spec := range platformCookieSpecs() {
		if spec.Source != source {
			continue
		}
		loginURL = platformLoginURLs[spec.Source]
		if loginURL == "" {
			loginURL = spec.ProbeURL
		}
		return loginURL, spec.Domains, spec.LoginNames, spec.Name, true
	}
	return "", nil, nil, "", false
}

// CookieHeaderHasLogin 判断一串 Cookie 里是否已经有登录态字段。
func CookieHeaderHasLogin(header string, loginNames []string) bool {
	return cookieHeaderHasLogin(sanitizeCookieHeader(header), loginNames)
}

// SavePlatformCookie 把内置登录窗口读到的 Cookie 写进配置并落库。
func SavePlatformCookie(source, header string) error {
	source = strings.ToLower(strings.TrimSpace(source))
	header = sanitizeCookieHeader(header)
	if source == "" || header == "" {
		return nil
	}
	CM.SetAll(map[string]string{source: header})
	CM.Save()
	return nil
}

// CookieConfigured 返回当前是否已配置该平台 Cookie 以及是否带登录态。
func CookieConfigured(source string, loginNames []string) (configured bool, hasLogin bool, count int) {
	header := sanitizeCookieHeader(strings.TrimSpace(CM.Get(strings.ToLower(strings.TrimSpace(source)))))
	if header == "" {
		return false, false, 0
	}
	return true, cookieHeaderHasLogin(header, loginNames), strings.Count(header, ";") + 1
}
