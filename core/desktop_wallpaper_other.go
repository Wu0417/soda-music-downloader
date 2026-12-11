//go:build !windows

package core

import "errors"

// CaptureDesktopBackground 在非 Windows 平台上不可用。
func CaptureDesktopBackground() (string, error) {
	return "", errors.New("当前系统不支持读取桌面壁纸")
}