//go:build !windows

package web

// pickDirectoryNative 在非 Windows 平台由前端桥接（macOS 桌面版）或手动输入兜底。
func pickDirectoryNative(string) (string, error) {
	return "", errPickDirectoryUnsupported
}
