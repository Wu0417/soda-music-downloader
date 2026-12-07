package core

import (
	"os"
	"path/filepath"
	"strings"
)

// SQLite 连接参数的统一入口。
//
// 本地盘默认开 WAL：读不再被写阻塞（下载队列每 1.5 秒写一次状态，之前会把界面查询挡住）。
// 但 WAL 依赖共享内存映射，在网络路径（UNC / 网络盘挂载）上会变慢甚至失败，
// 因此检测到网络路径、或显式设置 MUSICDL_SQLITE_JOURNAL=delete 时，退回 DELETE 模式。
const (
	sqliteLocalPragmas   = "_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=synchronous(NORMAL)&_pragma=temp_store(MEMORY)&_pragma=cache_size(-8000)"
	sqliteNetworkPragmas = "_pragma=busy_timeout(8000)&_pragma=synchronous(FULL)"
)

// SQLiteDSN 拼出带调优参数的数据库连接串，extra 为额外的 pragma，例如 "foreign_keys(1)"。
func SQLiteDSN(path string, extra ...string) string {
	pragmas := sqliteLocalPragmas
	if SQLiteJournalDisabled() || isNetworkPath(path) {
		pragmas = sqliteNetworkPragmas
	}
	parts := []string{pragmas}
	for _, item := range extra {
		item = strings.TrimSpace(item)
		if item == "" {
			continue
		}
		parts = append(parts, "_pragma="+item)
	}
	return path + "?" + strings.Join(parts, "&")
}

// SQLiteJournalDisabled 允许用户强制退回 DELETE 日志模式（例如数据目录放在同步盘）。
func SQLiteJournalDisabled() bool {
	value := strings.ToLower(strings.TrimSpace(os.Getenv("MUSICDL_SQLITE_JOURNAL")))
	return value == "delete" || value == "off" || value == "0"
}

func isNetworkPath(path string) bool {
	path = strings.TrimSpace(path)
	if path == "" {
		return false
	}
	// UNC：\\server\share 或 //server/share
	if strings.HasPrefix(path, `\\`) || strings.HasPrefix(path, "//") {
		return true
	}
	// Windows 映射网络盘无法从路径字符串判断，交给环境变量显式指定。
	return false
}

// SQLiteSidecarFiles 返回与数据库同目录的 WAL 辅助文件，备份或迁移时需要一并处理。
func SQLiteSidecarFiles(path string) []string {
	clean := filepath.Clean(path)
	return []string{clean + "-wal", clean + "-shm"}
}