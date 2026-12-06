//go:build windows

package core

import (
	"fmt"
	"io"
	"os"
	"path/filepath"
	"syscall"
	"unsafe"
)

// 用 Windows 自带的 winsqlite3.dll 读客户端 Cookie 库，
// 这样不必引入 cgo 或第三方 SQLite 驱动（保持 CGO_ENABLED=0 的纯静态构建）。

const (
	sqliteOK           = 0
	sqliteRow          = 100
	sqliteDone         = 101
	sqliteOpenReadOnly = 0x00000001
)

var (
	winsqlite3DLL     = syscall.NewLazyDLL("winsqlite3.dll")
	sqlite3Open       = winsqlite3DLL.NewProc("sqlite3_open_v2")
	sqlite3Prepare    = winsqlite3DLL.NewProc("sqlite3_prepare_v2")
	sqlite3Step       = winsqlite3DLL.NewProc("sqlite3_step")
	sqlite3ColumnText = winsqlite3DLL.NewProc("sqlite3_column_text")
	sqlite3ColumnSize = winsqlite3DLL.NewProc("sqlite3_column_bytes")
	sqlite3ColumnI64  = winsqlite3DLL.NewProc("sqlite3_column_int64")
	sqlite3Finalize   = winsqlite3DLL.NewProc("sqlite3_finalize")
	sqlite3Shutdown   = winsqlite3DLL.NewProc("sqlite3_close")
)

// readSodaClientCookieRows 复制一份 Cookie 库（避免和正在运行的客户端抢锁）后查询。
func readSodaClientCookieRows(dbPath string) ([]sodaClientCookieRow, error) {
	tempDir, err := os.MkdirTemp("", "music-dl-soda-cookies-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(tempDir)

	local := filepath.Join(tempDir, "Cookies")
	if err := copyCookieFile(dbPath, local); err != nil {
		return nil, fmt.Errorf("复制汽水客户端 Cookie 库失败: %w", err)
	}
	for _, suffix := range []string{"-wal", "-shm", "-journal"} {
		_ = copyCookieFile(dbPath+suffix, local+suffix)
	}
	return querySodaClientCookieRows(local)
}

func copyCookieFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	return out.Close()
}

func querySodaClientCookieRows(dbPath string) ([]sodaClientCookieRow, error) {
	if err := winsqlite3DLL.Load(); err != nil {
		return nil, ErrSodaClientCookieUnsupported
	}

	pathPtr, err := syscall.BytePtrFromString(dbPath)
	if err != nil {
		return nil, err
	}
	var db uintptr
	if rc, _, _ := sqlite3Open.Call(
		uintptr(unsafe.Pointer(pathPtr)),
		uintptr(unsafe.Pointer(&db)),
		uintptr(sqliteOpenReadOnly),
		0,
	); rc != sqliteOK {
		if db != 0 {
			sqlite3Shutdown.Call(db)
		}
		return nil, fmt.Errorf("打开汽水客户端 Cookie 库失败（sqlite code %d）", int32(rc))
	}
	defer sqlite3Shutdown.Call(db)

	const query = `SELECT name, value, expires_utc FROM cookies WHERE host_key LIKE '%qishui.com' AND value <> ''`

	queryPtr, err := syscall.BytePtrFromString(query)
	if err != nil {
		return nil, err
	}
	var stmt uintptr
	if rc, _, _ := sqlite3Prepare.Call(
		db,
		uintptr(unsafe.Pointer(queryPtr)),
		uintptr(^uintptr(0)), // -1：按 nul 结尾解析
		uintptr(unsafe.Pointer(&stmt)),
		0,
	); rc != sqliteOK {
		if stmt != 0 {
			sqlite3Finalize.Call(stmt)
		}
		return nil, fmt.Errorf("读取汽水客户端 Cookie 失败（sqlite code %d）", int32(rc))
	}
	defer sqlite3Finalize.Call(stmt)

	rows := make([]sodaClientCookieRow, 0, 32)
	for {
		rc, _, _ := sqlite3Step.Call(stmt)
		switch int32(rc) {
		case sqliteRow:
			name, _, _ := sqlite3ColumnText.Call(stmt, 0)
			size, _, _ := sqlite3ColumnSize.Call(stmt, 0)
			value, _, _ := sqlite3ColumnText.Call(stmt, 1)
			valueSize, _, _ := sqlite3ColumnSize.Call(stmt, 1)
			expires, _, _ := sqlite3ColumnI64.Call(stmt, 2)
			rows = append(rows, sodaClientCookieRow{
				Name:    sqliteBytesToString(name, size),
				Value:   sqliteBytesToString(value, valueSize),
				Expires: int64(expires),
			})
		case sqliteDone:
			return rows, nil
		default:
			return rows, fmt.Errorf("查询汽水客户端 Cookie 失败（sqlite code %d）", int32(rc))
		}
	}
}

// SQLite 返回的指针只在当前行有效，下一行 step 会覆盖，
// 所以必须复制成独立字符串；逐字节复制也让 uintptr → 指针的转换紧贴解引用，
// 避免 GC 在这中间移动对象（go vet 的 unsafeptr 检查也认可这种写法）。
func sqliteBytesToString(ptr, size uintptr) string {
	if ptr == 0 || int32(size) <= 0 {
		return ""
	}
	n := int(int32(size))
	buf := make([]byte, n)
	for i := 0; i < n; i++ {
		buf[i] = *(*byte)(unsafe.Pointer(ptr + uintptr(i)))
	}
	return string(buf)
}