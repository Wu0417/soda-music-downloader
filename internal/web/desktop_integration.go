package web

import (
	"fmt"
	"sync"
	"time"

	"github.com/guohuiyuan/go-music-dl/core"
)

// 桌面端集成钩子：任务栏进度条与系统通知由 desktop_go 注册，网页版不注册就自动跳过。

type downloadProgressFunc func(active bool, percent int, done int64, total int64)
type desktopNotifyFunc func(title string, message string)

var (
	desktopDownloadProgress   downloadProgressFunc
	desktopDownloadProgressMu sync.RWMutex
	desktopNotify             desktopNotifyFunc
	desktopNotifyMu           sync.RWMutex
)

// SetDesktopDownloadProgress 注册任务栏进度条回调（active=false 表示清空进度）。
func SetDesktopDownloadProgress(hook downloadProgressFunc) {
	desktopDownloadProgressMu.Lock()
	defer desktopDownloadProgressMu.Unlock()
	desktopDownloadProgress = hook
}

// SetDesktopNotification 注册系统通知回调。
func SetDesktopNotification(hook desktopNotifyFunc) {
	desktopNotifyMu.Lock()
	defer desktopNotifyMu.Unlock()
	desktopNotify = hook
}

// 窗口外观钩子：透明度由 desktop_go 注册。
type desktopWindowStyleFunc func(opacity int)

var (
	desktopWindowStyle   desktopWindowStyleFunc
	desktopWindowStyleMu sync.RWMutex
)

// SetDesktopWindowStyle 注册窗口透明度回调（网页版不注册则忽略）。
func SetDesktopWindowStyle(hook desktopWindowStyleFunc) {
	desktopWindowStyleMu.Lock()
	defer desktopWindowStyleMu.Unlock()
	desktopWindowStyle = hook
}

func pushDesktopWindowStyle(opacity int) bool {
	desktopWindowStyleMu.RLock()
	hook := desktopWindowStyle
	desktopWindowStyleMu.RUnlock()
	if hook == nil {
		return false
	}
	hook(opacity)
	return true
}

// desktopWindowHooksReady 告诉前端当前是否具备桌面窗口能力，用于灰掉不支持的选项。
func desktopWindowHooksReady() bool {
	desktopWindowStyleMu.RLock()
	hasStyle := desktopWindowStyle != nil
	desktopWindowStyleMu.RUnlock()
	return hasStyle
}
func pushDesktopDownloadProgress(active bool, percent int, done, total int64) {
	desktopDownloadProgressMu.RLock()
	hook := desktopDownloadProgress
	desktopDownloadProgressMu.RUnlock()
	if hook != nil {
		hook(active, percent, done, total)
	}
}

func pushDesktopNotification(title, message string) {
	desktopNotifyMu.RLock()
	hook := desktopNotify
	desktopNotifyMu.RUnlock()
	if hook != nil {
		hook(title, message)
	}
}

// StartDownloadQueueMonitor 每 1.5 秒读一次队列计数：更新任务栏进度，
// 并在「有任务 → 全部结束」时发一条系统通知。
func StartDownloadQueueMonitor(queue *core.DownloadQueue) {
	if queue == nil {
		return
	}
	go func() {
		ticker := time.NewTicker(1500 * time.Millisecond)
		defer ticker.Stop()
		var prevActive int64
		finishedSinceActive := false
		for range ticker.C {
			counts, err := queue.Stats()
			if err != nil {
				continue
			}
			active := counts[core.TaskWaiting] + counts[core.TaskDownloading]
			success := counts[core.DownloadStatusSuccess]
			skipped := counts[core.DownloadStatusSkipped]
			failed := counts[core.DownloadStatusFailed]
			canceled := counts[core.TaskCanceled]
			finished := success + skipped + failed + canceled
			total := active + finished
			percent := 0
			if total > 0 {
				percent = int(finished * 100 / total)
			}
			pushDesktopDownloadProgress(active > 0, percent, finished, total)

			if active > 0 {
				finishedSinceActive = true
			}
			if prevActive > 0 && active == 0 && finishedSinceActive {
				finishedSinceActive = false
				message := fmt.Sprintf("成功 %d · 跳过 %d · 失败 %d", success, skipped, failed)
				if failed == 0 {
					pushDesktopNotification("下载完成", message)
				} else {
					pushDesktopNotification("下载结束，有失败任务", message+"，可在下载队列里一键重试")
				}
			}
			prevActive = active
		}
	}()
}
