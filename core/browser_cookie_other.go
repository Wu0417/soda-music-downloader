//go:build !windows

package core

import "errors"

// readBrowserCookies 目前只在 Windows 上实现（Chromium 用 DPAPI 解密）。
var ErrBrowserCookieUnsupported = errors.New("当前平台不支持自动读取浏览器 Cookie")

func readBrowserCookies(domains []string) (*browserCookieSet, error) {
	return nil, ErrBrowserCookieUnsupported
}