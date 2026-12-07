package web

import (
	"fmt"
	"sync/atomic"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/guohuiyuan/go-music-dl/core"
	"gorm.io/gorm"
)

// 进程被强杀后立刻重启时，Windows 上偶尔会出现 WAL/共享内存文件
// 尚未释放的瞬时错误（SQLITE_IOERR_DELETE）。这里做几次退避重试，
// 而不是直接 panic 让窗口消失。
const (
	configDBOpenAttempts = 8
	configDBOpenInterval = 300 * time.Millisecond
)

func openConfigDBWithRetry(dbPath string) (*gorm.DB, error) {
	dsn := core.SQLiteDSN(dbPath, "foreign_keys(1)")
	var lastErr error
	for attempt := 0; attempt < configDBOpenAttempts; attempt++ {
		opened, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{})
		if err == nil {
			sqlDB, sqlErr := opened.DB()
			if sqlErr == nil {
				if pingErr := sqlDB.Ping(); pingErr == nil {
					return opened, nil
				} else {
					lastErr = pingErr
				}
			} else {
				lastErr = sqlErr
			}
		} else {
			lastErr = err
		}
		time.Sleep(configDBOpenInterval)
	}
	if lastErr == nil {
		lastErr = fmt.Errorf("unknown sqlite open failure")
	}
	return nil, lastErr
}

const configDBWalCheckpointInterval = 5 * time.Minute

var walCheckpointStarted atomic.Bool

// ensureConfigDBWalCheckpoint 定期做一次 PASSIVE checkpoint：
// 长时间挂着运行时 WAL 只进不退，checkpoint 把能落盘的页写回主库，
// 让 WAL 不再无限增长，也不会阻塞正在进行的读写。
func ensureConfigDBWalCheckpoint(db *gorm.DB) {
	if db == nil || walCheckpointStarted.Swap(true) {
		return
	}
	go func() {
		ticker := time.NewTicker(configDBWalCheckpointInterval)
		defer ticker.Stop()
		for range ticker.C {
			if err := db.Exec("PRAGMA wal_checkpoint(PASSIVE)").Error; err != nil {
				continue
			}
		}
	}()
}
