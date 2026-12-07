//go:build !windows

package core

import "errors"

// ReadCookieHeaderFromProfile 仅在 Windows 上可用（内置登录窗口依赖 WebView2）。
func ReadCookieHeaderFromProfile(profileDir string, domains []string) (string, int, error) {
	return "", 0, errors.New("内置登录窗口仅支持 Windows")
}
