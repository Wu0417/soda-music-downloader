//go:build !windows

package core

import "errors"

// ReadClipboardText 在非 Windows 平台不可用，剪贴板 Cookie 只在桌面上用。
func ReadClipboardText() (string, error) {
	return "", errors.New("当前平台不支持读取剪贴板")
}