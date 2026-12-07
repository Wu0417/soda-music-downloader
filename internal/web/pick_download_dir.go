package web

import (
	"errors"
	"net/http"
	"strings"
	"sync/atomic"

	"github.com/gin-gonic/gin"
	"github.com/guohuiyuan/go-music-dl/core"
)

var (
	errPickDirectoryCancelled   = errors.New("pick directory cancelled")
	errPickDirectoryUnsupported = errors.New("this platform cannot open a directory picker")

	// 同一时间只允许一个系统目录选择框，避免连点弹出多个。
	pickDownloadDirBusy atomic.Bool

	// 便于测试替换。
	pickDownloadDirectory = pickDirectoryNative
	pickDownloadDirInit   = func() string {
		return strings.TrimSpace(core.GetWebSettings().DownloadDir)
	}
)

// allowLocalHostAction 与 allowLocalDownloadOpen 同源校验：只允许本机同源 POST。
func allowLocalHostAction(c *gin.Context, action string) bool {
	if c.Request.Method != http.MethodPost {
		c.JSON(http.StatusMethodNotAllowed, gin.H{"error": action + " requires POST"})
		return false
	}
	if !allowSameOriginWrite(c) {
		c.JSON(http.StatusForbidden, gin.H{"error": "forbidden"})
		return false
	}
	if !isLoopbackOpenDownloadRequest(c.Request) {
		c.JSON(http.StatusForbidden, gin.H{
			"error": action + " is only available on the computer running go-music-dl",
		})
		return false
	}
	return true
}

// pickDownloadDirectoryHandler 在本机弹出系统目录选择框，返回绝对路径。
// 桌面版和浏览器访问 127.0.0.1 都能用，避免让用户手工粘贴路径。
func pickDownloadDirectoryHandler(c *gin.Context) {
	if !allowLocalHostAction(c, "picking a download directory") {
		return
	}
	if !pickDownloadDirBusy.CompareAndSwap(false, true) {
		c.JSON(http.StatusOK, gin.H{"status": "busy"})
		return
	}
	defer pickDownloadDirBusy.Store(false)

	path, err := pickDownloadDirectory(pickDownloadDirInit())
	switch {
	case errors.Is(err, errPickDirectoryCancelled):
		c.JSON(http.StatusOK, gin.H{"status": "cancelled"})
	case errors.Is(err, errPickDirectoryUnsupported):
		c.JSON(http.StatusNotImplemented, gin.H{"error": err.Error()})
	case err != nil:
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
	default:
		path = strings.TrimSpace(path)
		if path == "" {
			c.JSON(http.StatusOK, gin.H{"status": "cancelled"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"status": "ok", "path": path})
	}
}
