package core

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/guohuiyuan/music-lib/model"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const (
	TaskWaiting     = "waiting"
	TaskDownloading = "downloading"
	TaskCanceled    = "canceled"
)

// DownloadTaskInput stores metadata, not expiring stream URLs. Settings are captured
// when enqueued so a later directory change cannot redirect an existing batch.
type DownloadTaskInput struct {
	Song             model.Song
	Directory        string
	FilenameTemplate string
	Embed            bool
}

type DownloadTask struct {
	ID         uint   `gorm:"primaryKey"`
	Removed    bool   `gorm:"not null;default:false" json:"-"`
	RequestKey string `gorm:"uniqueIndex" json:"-"`
	TaskKey    string `gorm:"index" json:"-"`
	Payload    string `gorm:"type:text;not null" json:"-"`
	Name       string
	Artist     string
	Source     string
	Directory  string
	Status     string `gorm:"index"`
	Attempts   int
	Error      string
	// ErrorKind 是失败归类（network/timeout/...），前端据此显示中文原因。
	ErrorKind string `json:"ErrorKind"`
	// NextAttemptAt 是自动重试的下次可执行时间，为空表示立即可执行。
	NextAttemptAt *time.Time `json:"NextAttemptAt"`
	Warning       string
	Path          string
	// RemotePath 仅用于展示云端位置（WebDAV 直传/双写），不参与本地 reveal。
	RemotePath string
	CreatedAt  time.Time
	UpdatedAt  time.Time
}

// DownloadTaskResult 中 Path 必须是真实本地路径（供 reveal 使用）；云端位置
// 用 RemotePath 单独传递，前端据此展示并决定是否显示「打开文件目录」按钮。
type DownloadTaskResult struct {
	Status     string
	Path       string
	Warning    string
	RemotePath string
}

type DownloadTaskProcessor func(DownloadTaskInput) (DownloadTaskResult, error)

type DownloadQueue struct {
	db       *gorm.DB
	start    sync.Once
	startErr error
	mu       sync.Mutex
	done     chan struct{}
}

func OpenDownloadQueue() (*DownloadQueue, error) {
	if err := ensureConfigDB(); err != nil {
		return nil, err
	}
	if err := configDB.AutoMigrate(&DownloadTask{}); err != nil {
		return nil, err
	}
	if err := configDB.Exec("CREATE UNIQUE INDEX IF NOT EXISTS download_tasks_active_key ON download_tasks(task_key) WHERE status IN ('waiting', 'downloading')").Error; err != nil {
		return nil, err
	}
	return &DownloadQueue{db: configDB, done: make(chan struct{})}, nil
}

// Enqueue commits the entire batch before acknowledging it to the client.
func (q *DownloadQueue) Enqueue(requestID string, inputs []DownloadTaskInput) (added int, err error) {
	q.mu.Lock()
	defer q.mu.Unlock()
	if strings.TrimSpace(requestID) == "" || len(requestID) > 128 || len(inputs) == 0 || len(inputs) > 20000 {
		return 0, errors.New("invalid download batch")
	}
	err = q.db.Transaction(func(tx *gorm.DB) error {
		for i, input := range inputs {
			if strings.TrimSpace(input.Song.ID) == "" || strings.TrimSpace(input.Song.Source) == "" {
				return errors.New("missing song id or source")
			}
			payload, err := json.Marshal(input)
			if err != nil {
				return err
			}
			identity, _ := json.Marshal([]string{input.Song.Source, input.Song.ID, input.Directory})
			task := DownloadTask{RequestKey: fmt.Sprintf("%s:%d", requestID, i), TaskKey: fmt.Sprintf("%x", sha256.Sum256(identity)), Payload: string(payload), Name: input.Song.Name, Artist: input.Song.Artist, Source: input.Song.Source, Directory: input.Directory, Status: TaskWaiting}
			result := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&task)
			if result.Error != nil {
				return result.Error
			}
			added += int(result.RowsAffected)
		}
		return nil
	})
	if err != nil {
		added = 0
	}
	return
}

func (q *DownloadQueue) List(page, size int, status string) ([]DownloadTask, int64, map[string]int64, error) {
	if page < 1 {
		page = 1
	}
	if size < 1 || size > 200 {
		size = 50
	}
	counts := map[string]int64{}
	var groups []struct {
		Status string
		Count  int64
	}
	if err := q.db.Model(&DownloadTask{}).Where("removed = ?", false).Select("status, count(*) as count").Group("status").Scan(&groups).Error; err != nil {
		return nil, 0, nil, err
	}
	for _, g := range groups {
		counts[g.Status] = g.Count
	}
	query := q.db.Model(&DownloadTask{}).Where("removed = ?", false)
	if status == "active" {
		query = query.Where("status IN ?", []string{TaskWaiting, TaskDownloading})
	} else if status != "" {
		query = query.Where("status = ?", status)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, nil, err
	}
	tasks := []DownloadTask{}
	err := query.Order("CASE status WHEN 'downloading' THEN 0 WHEN 'waiting' THEN 1 ELSE 2 END, CASE WHEN status IN ('waiting', 'downloading') THEN id END ASC, id DESC").Offset((page - 1) * size).Limit(size).Find(&tasks).Error
	return tasks, total, counts, err
}

// Get returns one visible queue task by ID.
func (q *DownloadQueue) Get(id uint) (DownloadTask, error) {
	var task DownloadTask
	if id == 0 {
		return task, gorm.ErrRecordNotFound
	}
	err := q.db.Where("id = ? AND removed = ?", id, false).First(&task).Error
	return task, err
}

func (q *DownloadQueue) Retry(id uint) error {
	q.mu.Lock()
	defer q.mu.Unlock()
	result := q.db.Model(&DownloadTask{}).Where("id = ? AND status IN ?", id, []string{DownloadStatusFailed, TaskCanceled}).Updates(map[string]interface{}{"status": TaskWaiting, "error": "", "error_kind": "", "next_attempt_at": nil, "attempts": 0, "warning": "", "path": "", "remote_path": ""})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return errors.New("task cannot be retried")
	}
	return nil
}
func (q *DownloadQueue) Cancel(id uint) error {
	q.mu.Lock()
	defer q.mu.Unlock()
	result := q.db.Model(&DownloadTask{}).Where("id = ? AND status = ?", id, TaskWaiting).Update("status", TaskCanceled)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return errors.New("only waiting tasks can be canceled")
	}
	return nil
}

// Remove hides an in-flight task until its write completes; waiting tasks are
// deleted immediately. Files and the separate download history are untouched.
func (q *DownloadQueue) Remove(id uint) error {
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.db.Transaction(func(tx *gorm.DB) error {
		var task DownloadTask
		if err := tx.Where("id = ? AND removed = ?", id, false).First(&task).Error; err != nil {
			return err
		}
		if task.Status == TaskDownloading {
			return tx.Model(&task).Update("removed", true).Error
		}
		return tx.Delete(&task).Error
	})
}

func (q *DownloadQueue) Clear() error {
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("status <> ?", TaskDownloading).Delete(&DownloadTask{}).Error; err != nil {
			return err
		}
		return tx.Model(&DownloadTask{}).Where("status = ?", TaskDownloading).Update("removed", true).Error
	})
}

// MaxDownloadAutoRetries 是自动重试上限（不含首次尝试）。
const MaxDownloadAutoRetries = 3

// downloadRetryDelay 返回第 attempt 次失败后的等待时间：2s、4s、8s。
func downloadRetryDelay(attempt int) time.Duration {
	if attempt < 1 {
		attempt = 1
	}
	delay := time.Duration(1<<uint(attempt)) * time.Second
	if delay > 30*time.Second {
		delay = 30 * time.Second
	}
	return delay
}

// reschedule 把失败任务放回等待队列，并记录下次可执行时间与失败原因。
func (q *DownloadQueue) reschedule(task *DownloadTask, cause error, kind string, attempt int) error {
	q.mu.Lock()
	defer q.mu.Unlock()
	delay := downloadRetryDelay(attempt)
	next := time.Now().Add(delay)
	return q.db.Model(&DownloadTask{}).Where("id = ? AND status = ?", task.ID, TaskDownloading).Updates(map[string]interface{}{
		"status":          TaskWaiting,
		"error":           cause.Error(),
		"error_kind":      kind,
		"next_attempt_at": next,
		"warning":         fmt.Sprintf("%s，%d 秒后自动重试（%d/%d）", DownloadErrorLabel(kind), int(delay.Seconds()), attempt, MaxDownloadAutoRetries),
	}).Error
}

// RetryFailed 把所有失败/取消的任务重新排队，返回被重排的数量。
func (q *DownloadQueue) RetryFailed() (int64, error) {
	q.mu.Lock()
	defer q.mu.Unlock()
	result := q.db.Model(&DownloadTask{}).Where("removed = ? AND status IN ?", false, []string{DownloadStatusFailed, TaskCanceled}).Updates(map[string]interface{}{
		"status": TaskWaiting, "error": "", "error_kind": "", "next_attempt_at": nil, "attempts": 0, "warning": "", "path": "", "remote_path": "",
	})
	return result.RowsAffected, result.Error
}

// Stats 只返回各状态计数，供进度条与通知使用，避免拉整页任务。
func (q *DownloadQueue) Stats() (map[string]int64, error) {
	var groups []struct {
		Status string
		Count  int64
	}
	if err := q.db.Model(&DownloadTask{}).Where("removed = ?", false).Select("status, count(*) as count").Group("status").Scan(&groups).Error; err != nil {
		return nil, err
	}
	counts := make(map[string]int64, len(groups)+1)
	for _, group := range groups {
		counts[group.Status] = group.Count
	}
	return counts, nil
}

func (q *DownloadQueue) recoverInterrupted() error {
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("removed = ?", true).Delete(&DownloadTask{}).Error; err != nil {
			return err
		}
		return tx.Model(&DownloadTask{}).Where("status = ?", TaskDownloading).Updates(map[string]interface{}{"status": TaskWaiting, "error": ""}).Error
	})
}
func (q *DownloadQueue) claim() (*DownloadTask, error) {
	q.mu.Lock()
	defer q.mu.Unlock()
	var task DownloadTask
	err := q.db.Transaction(func(tx *gorm.DB) error {
		lookup := tx.Where("status = ? AND (next_attempt_at IS NULL OR next_attempt_at <= ?)", TaskWaiting, time.Now()).Order("id ASC").Limit(1).Find(&task)
		if lookup.Error != nil {
			return lookup.Error
		}
		if lookup.RowsAffected == 0 {
			return gorm.ErrRecordNotFound
		}
		result := tx.Model(&DownloadTask{}).Where("id = ? AND status = ?", task.ID, TaskWaiting).Updates(map[string]interface{}{"status": TaskDownloading, "attempts": gorm.Expr("attempts + 1"), "next_attempt_at": nil})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return gorm.ErrRecordNotFound
		}
		return nil
	})
	return &task, err
}
func (q *DownloadQueue) finish(id uint, result DownloadTaskResult, err error) error {
	q.mu.Lock()
	defer q.mu.Unlock()
	status := result.Status
	message := ""
	if err != nil {
		status = DownloadStatusFailed
		message = err.Error()
	}
	if status != DownloadStatusSuccess && status != DownloadStatusSkipped && status != DownloadStatusFailed {
		status = DownloadStatusFailed
		message = "invalid download result"
	}
	return q.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("id = ? AND removed = ?", id, true).Delete(&DownloadTask{}).Error; err != nil {
			return err
		}
		return tx.Model(&DownloadTask{}).Where("id = ? AND status = ?", id, TaskDownloading).Updates(map[string]interface{}{"status": status, "error": message, "error_kind": DownloadErrorKind(err), "next_attempt_at": nil, "warning": result.Warning, "path": result.Path, "remote_path": result.RemotePath}).Error
	})
}
func processDownloadTask(process DownloadTaskProcessor, input DownloadTaskInput) (result DownloadTaskResult, err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("download panic: %v", r)
		}
	}()
	return process(input)
}

// Start is called once after the server has bound its port. 多个 worker 并行消耗队列，
// 每个任务仍然独占自己的输出文件；同一首歌不会重复入队（唯一索引保证）。
func (q *DownloadQueue) Start(ctx context.Context, process DownloadTaskProcessor) error {
	q.start.Do(func() {
		if q.startErr = q.recoverInterrupted(); q.startErr != nil {
			return
		}
		workers := downloadWorkerCount()
		var wg sync.WaitGroup
		for worker := 0; worker < workers; worker++ {
			wg.Add(1)
			go func() {
				defer wg.Done()
				ticker := time.NewTicker(time.Second)
				defer ticker.Stop()
				for {
					if ctx.Err() != nil {
						return
					}
					task, err := q.claim()
					if err == nil {
						var input DownloadTaskInput
						err = json.Unmarshal([]byte(task.Payload), &input)
						var result DownloadTaskResult
						if err == nil {
							result, err = processDownloadTask(process, input)
						}
						// 可恢复错误（网络/超时/限流）先指数退避重排，不直接判死。
						if err != nil {
							kind := DownloadErrorKind(err)
							// claim 返回的是自增前的 attempts，这里用 realAttempt 判断是否还有重试额度。
							realAttempt := task.Attempts + 1
							if DownloadErrorRetryable(kind) && realAttempt <= MaxDownloadAutoRetries {
								rescheduleErr := q.reschedule(task, err, kind, realAttempt)
								if rescheduleErr == nil {
									continue
								}
								log.Printf("reschedule download task %d: %v", task.ID, rescheduleErr)
							}
						}
						for {
							if saveErr := q.finish(task.ID, result, err); saveErr == nil {
								break
							} else {
								log.Printf("persist download task %d: %v", task.ID, saveErr)
							}
							select {
							case <-ctx.Done():
								return
							case <-ticker.C:
							}
						}
						continue
					}
					if !errors.Is(err, gorm.ErrRecordNotFound) {
						log.Printf("claim download task: %v", err)
					}
					select {
					case <-ctx.Done():
						return
					case <-ticker.C:
					}
				}
			}()
		}
		go func() {
			wg.Wait()
			close(q.done)
		}()
	})
	return q.startErr
}

// downloadWorkerCount 决定并行下载数：默认 2，可用环境变量 MUSICDL_DOWNLOAD_WORKERS 调整。
func downloadWorkerCount() int {
	const defaultWorkers = 2
	raw := strings.TrimSpace(os.Getenv("MUSICDL_DOWNLOAD_WORKERS"))
	if raw == "" {
		return defaultWorkers
	}
	count, err := strconv.Atoi(raw)
	if err != nil || count < 1 {
		return defaultWorkers
	}
	if count > 6 {
		return 6
	}
	return count
}