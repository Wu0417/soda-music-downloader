package core

import (
	"errors"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// 汽水音乐客户端（SodaMusic，Electron）会把登录态以明文 Cookie 存在
// %APPDATA%\SodaMusic\Network\Cookies（SQLite）。这里只读地把它取出来，
// 转成请求头用的 Cookie 串写进配置，避免用户手动开 DevTools 复制。
//
// 只读取 .qishui.com 域下的 Cookie；不修改客户端任何文件。

// ErrSodaClientCookieUnsupported 当前平台不支持自动读取（目前仅 Windows 实现）。
var ErrSodaClientCookieUnsupported = errors.New("当前平台不支持自动读取汽水客户端 Cookie")

// ErrSodaClientCookieNotFound 没找到客户端 Cookie 库，或库里没有可用的登录态。
var ErrSodaClientCookieNotFound = errors.New("没有找到本机汽水客户端的登录 Cookie：请先打开汽水客户端并登录")

const sodaCookieSource = "soda"

// sodaClientCookieRow 是 Cookie 库里的一行。
type sodaClientCookieRow struct {
	Name    string
	Value   string
	Expires int64 // 1601-01-01 起的微秒数，0 表示会话 Cookie
}

// SodaClientCookieResult 是一次读取的结果，Cookie 字段只在进程内使用。
type SodaClientCookieResult struct {
	Path      string
	Count     int
	Cookie    string
	ExpiresAt time.Time
}

// SodaClientCookieDBPaths 按优先级返回候选的客户端 Cookie 库路径。
// 可用 QISHUI_DATA_DIR 指定客户端数据目录（例如绿色版）。
func SodaClientCookieDBPaths() []string {
	paths := make([]string, 0, 5)
	if dir := strings.TrimSpace(os.Getenv("QISHUI_DATA_DIR")); dir != "" {
		paths = append(paths, filepath.Join(dir, "Network", "Cookies"))
	}
	if appData := strings.TrimSpace(os.Getenv("APPDATA")); appData != "" {
		for _, name := range []string{"SodaMusic", "Soda Music", "luna_pc", "LunaPC"} {
			paths = append(paths, filepath.Join(appData, name, "Network", "Cookies"))
		}
	}
	return paths
}

// ReadSodaClientCookie 读取本机汽水客户端的登录 Cookie。
func ReadSodaClientCookie() (*SodaClientCookieResult, error) {
	now := time.Now()
	for _, path := range SodaClientCookieDBPaths() {
		if _, err := os.Stat(path); err != nil {
			continue
		}
		rows, err := readSodaClientCookieRows(path)
		if err != nil {
			return nil, err
		}
		result := buildSodaClientCookie(path, rows, now)
		if result.Count > 0 {
			return result, nil
		}
	}
	return nil, ErrSodaClientCookieNotFound
}

// buildSodaClientCookie 过滤过期/空值并拼成 Cookie 请求头。
func buildSodaClientCookie(path string, rows []sodaClientCookieRow, now time.Time) *SodaClientCookieResult {
	kept := make([]sodaClientCookieRow, 0, len(rows))
	earliest := time.Time{}
	for _, row := range rows {
		name := strings.TrimSpace(row.Name)
		value := strings.TrimSpace(row.Value)
		if name == "" || value == "" {
			continue
		}
		if row.Expires > 0 {
			expires := sodaCookieExpiry(row.Expires)
			if !expires.After(now) {
				continue
			}
			if earliest.IsZero() || expires.Before(earliest) {
				earliest = expires
			}
		}
		kept = append(kept, sodaClientCookieRow{Name: name, Value: value, Expires: row.Expires})
	}
	sort.Slice(kept, func(i, j int) bool { return kept[i].Name < kept[j].Name })

	parts := make([]string, 0, len(kept))
	for _, row := range kept {
		parts = append(parts, row.Name+"="+row.Value)
	}
	return &SodaClientCookieResult{
		Path:      path,
		Count:     len(kept),
		Cookie:    strings.Join(parts, "; "),
		ExpiresAt: earliest,
	}
}

// sodaCookieExpiry 把 Chrome/SQLite 的「1601-01-01 起的微秒数」换成时间。
// 注意不能直接乘 time.Microsecond 转 Duration：1601 到现在的跨度超过
// Duration 能表示的约 292 年，会溢出成负数。
const sodaCookieEpochOffsetSeconds = 11644473600 // 1601-01-01 到 1970-01-01

func sodaCookieExpiry(microseconds int64) time.Time {
	seconds := microseconds/1_000_000 - sodaCookieEpochOffsetSeconds
	nanos := (microseconds % 1_000_000) * 1000
	return time.Unix(seconds, nanos).UTC()
}

// SyncSodaCookieFromClient 读取客户端 Cookie 并写入配置。
// overwrite=false 时，已有手动配置的汽水 Cookie 不会被覆盖。
// 返回是否真的写入了配置。
func SyncSodaCookieFromClient(overwrite bool) (*SodaClientCookieResult, bool, error) {
	if !overwrite && strings.TrimSpace(CM.Get(sodaCookieSource)) != "" {
		return nil, false, nil
	}
	result, err := ReadSodaClientCookie()
	if err != nil {
		return nil, false, err
	}
	CM.SetAll(map[string]string{sodaCookieSource: result.Cookie})
	CM.Save()
	return result, true, nil
}

// AutoSyncSodaCookieFromClient 启动时静默同步：已有汽水 Cookie 或没装客户端时什么都不做。
func AutoSyncSodaCookieFromClient() {
	_, _, _ = SyncSodaCookieFromClient(false)
}