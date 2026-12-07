package web

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/guohuiyuan/go-music-dl/core"
)

// 后台版本检测：服务端定时查仓库最新发布并缓存，
// 前端启动时零等待就能知道「有没有新版本」，网络抖动也不会让检测静默失败。

const (
	// releaseWatchInterval 两次检测之间的间隔。
	releaseWatchInterval = 6 * time.Hour
	// releaseWatchStartupDelay 启动后首次检测的等待时间，避开启动高峰。
	releaseWatchStartupDelay = 5 * time.Second
	// defaultReleaseRepoURL 用户没有自定义仓库时使用的地址。
	defaultReleaseRepoURL = "https://github.com/Wu0417/soda-music-downloader"
)

type releaseSnapshot struct {
	Info      updateCheckResponse
	Err       string
	CheckedAt time.Time
}

var (
	releaseWatchMu   sync.RWMutex
	releaseSnapshotV *releaseSnapshot
	releaseWatchOnce sync.Once
)

// StartReleaseWatcher 启动后台检测循环，重复调用无副作用。
func StartReleaseWatcher() {
	releaseWatchOnce.Do(func() {
		go func() {
			timer := time.NewTimer(releaseWatchStartupDelay)
			defer timer.Stop()
			<-timer.C
			refreshReleaseSnapshot(context.Background())
			ticker := time.NewTicker(releaseWatchInterval)
			defer ticker.Stop()
			for range ticker.C {
				refreshReleaseSnapshot(context.Background())
			}
		}()
	})
}

// refreshReleaseSnapshot 查询一次最新发布并写入缓存。
func refreshReleaseSnapshot(ctx context.Context) *releaseSnapshot {
	settings := core.GetWebSettings()
	repoURL := strings.TrimSpace(settings.UpdateRepoURL)
	if repoURL == "" {
		repoURL = defaultReleaseRepoURL
	}
	return refreshReleaseSnapshotFor(ctx, repoURL, settings.GithubProxyEnabled, settings.GithubProxyURL)
}

func refreshReleaseSnapshotFor(ctx context.Context, repoURL string, proxyEnabled bool, proxyURL string) *releaseSnapshot {
	if strings.TrimSpace(repoURL) == "" {
		repoURL = defaultReleaseRepoURL
	}
	// 单独给一个比请求更宽的超时，后台检测不受页面请求时限影响。
	checkCtx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()

	info, err := checkLatestRelease(checkCtx, repoURL, proxyEnabled, proxyURL)
	snapshot := &releaseSnapshot{CheckedAt: time.Now()}
	if err != nil {
		snapshot.Err = err.Error()
	} else {
		snapshot.Info = info
	}

	releaseWatchMu.Lock()
	if err == nil || releaseSnapshotV == nil {
		releaseSnapshotV = snapshot
	} else {
		// 查询失败时保留上一次成功结果，只更新时间戳与错误，避免界面上「新版本」突然消失。
		previous := *releaseSnapshotV
		previous.Err = snapshot.Err
		previous.CheckedAt = snapshot.CheckedAt
		releaseSnapshotV = &previous
	}
	releaseWatchMu.Unlock()
	return snapshot
}

// currentReleaseSnapshot 读取缓存，不做任何网络请求。
func currentReleaseSnapshot() *releaseSnapshot {
	releaseWatchMu.RLock()
	defer releaseWatchMu.RUnlock()
	if releaseSnapshotV == nil {
		return nil
	}
	copyOf := *releaseSnapshotV
	return &copyOf
}

// registerReleaseWatchRoutes 注册缓存读取与手动刷新接口。
func registerReleaseWatchRoutes(api *gin.RouterGroup) {
	// 缓存读取：前端启动时调用，立即返回。
	api.GET("/app_update/latest", func(c *gin.Context) {
		snapshot := currentReleaseSnapshot()
		if snapshot == nil {
			c.JSON(http.StatusOK, gin.H{
				"ready":            false,
				"current_version":  core.AppVersion,
				"update_available": false,
				"message":          "正在检查最新版本",
			})
			return
		}
		payload := gin.H{
			"ready":      snapshot.Err == "" || snapshot.Info.LatestVersion != "",
			"checked_at": snapshot.CheckedAt,
		}
		if snapshot.Err != "" {
			payload["error"] = snapshot.Err
		}
		info := snapshot.Info
		payload["current_version"] = info.CurrentVersion
		payload["latest_version"] = info.LatestVersion
		payload["update_available"] = info.UpdateAvailable
		payload["release_name"] = info.ReleaseName
		payload["release_url"] = info.ReleaseURL
		payload["download_url"] = info.DownloadURL
		payload["proxied_url"] = info.ProxiedURL
		payload["repo_url"] = info.RepoURL
		payload["body"] = info.Body
		payload["assets"] = info.Assets
		c.JSON(http.StatusOK, payload)
	})

	// 当前运行版本：前端启动时用它判断「刚升级完的版本是否已经生效」。
	api.GET("/app_version", func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		c.JSON(http.StatusOK, gin.H{"version": core.AppVersion})
	})
	// 手动刷新：可指定仓库，便于切仓库或临时排查。
	api.POST("/app_update/refresh", func(c *gin.Context) {
		settings := core.GetWebSettings()
		repoURL := strings.TrimSpace(c.Query("repo"))
		if repoURL == "" {
			repoURL = settings.UpdateRepoURL
		}
		if repoURL == "" {
			repoURL = defaultReleaseRepoURL
		}
		proxyEnabled := settings.GithubProxyEnabled
		if raw := strings.TrimSpace(c.Query("use_proxy")); raw != "" {
			proxyEnabled = raw == "1" || strings.EqualFold(raw, "true")
		}
		proxyURL := strings.TrimSpace(c.Query("proxy"))
		if proxyURL == "" {
			proxyURL = settings.GithubProxyURL
		}

		snapshot := refreshReleaseSnapshotFor(c.Request.Context(), repoURL, proxyEnabled, proxyURL)
		if snapshot.Err != "" && snapshot.Info.LatestVersion == "" {
			c.JSON(http.StatusBadGateway, gin.H{
				"ready":           false,
				"current_version": core.AppVersion,
				"error":           fmt.Sprintf("检查最新版本失败：%s", snapshot.Err),
			})
			return
		}
		c.JSON(http.StatusOK, gin.H{
			"ready":            true,
			"checked_at":       snapshot.CheckedAt,
			"current_version":  snapshot.Info.CurrentVersion,
			"latest_version":   snapshot.Info.LatestVersion,
			"update_available": snapshot.Info.UpdateAvailable,
			"release_url":      snapshot.Info.ReleaseURL,
			"download_url":     snapshot.Info.DownloadURL,
			"proxied_url":      snapshot.Info.ProxiedURL,
			"repo_url":         snapshot.Info.RepoURL,
			"release_name":     snapshot.Info.ReleaseName,
			"body":             snapshot.Info.Body,
			"assets":           snapshot.Info.Assets,
		})
	})
}
