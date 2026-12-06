//go:build !windows

package core

// 非 Windows 平台暂不实现：客户端 Cookie 库的读取依赖 winsqlite3.dll。
func readSodaClientCookieRows(string) ([]sodaClientCookieRow, error) {
	return nil, ErrSodaClientCookieUnsupported
}