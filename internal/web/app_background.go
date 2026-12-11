package web

import (
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/guohuiyuan/go-music-dl/core"
)

const appBackgroundMaxBytes = 16 << 20 // 16MB

// RegisterAppBackgroundRoutes 提供自定义背景图的上传、读取与清除。
// 读取走 api（局域网只读也能拿到图），上传/清除走 configAPI（需要登录态）。
func RegisterAppBackgroundRoutes(api *gin.RouterGroup, configAPI *gin.RouterGroup) {
	api.GET("/background", serveAppBackground)
	configAPI.POST("/background", uploadAppBackground)
	configAPI.POST("/background/clear", clearAppBackground)
}

func serveAppBackground(c *gin.Context) {
	name := core.NormalizeAppBackgroundName(c.Query("name"))
	if name == "" {
		name = core.NormalizeAppBackgroundName(core.GetWebSettings().BackgroundImage)
	}
	path := core.AppBackgroundPath(name)
	if path == "" {
		c.Status(http.StatusNotFound)
		return
	}
	info, err := os.Stat(path)
	if err != nil || info.IsDir() {
		c.Status(http.StatusNotFound)
		return
	}
	etag := `"` + name + "-" + strconv.FormatInt(info.Size(), 10) + `"`
	if match := strings.TrimSpace(c.GetHeader("If-None-Match")); match != "" && strings.Contains(match, etag) {
		c.Status(http.StatusNotModified)
		return
	}
	c.Header("ETag", etag)
	// 文件名带内容哈希，可以放心长缓存。
	c.Header("Cache-Control", "public, max-age=31536000, immutable")
	c.Header("Content-Type", backgroundContentType(name))
	http.ServeFile(c.Writer, c.Request, path)
}

func backgroundContentType(name string) string {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".png":
		return "image/png"
	case ".webp":
		return "image/webp"
	case ".gif":
		return "image/gif"
	case ".bmp":
		return "image/bmp"
	default:
		return "image/jpeg"
	}
}

func uploadAppBackground(c *gin.Context) {
	settings := core.GetWebSettings()

	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, appBackgroundMaxBytes+1024*1024)

	file, header, err := c.Request.FormFile("file")
	var reader io.Reader
	ext := ""
	if err == nil {
		defer file.Close()
		reader = file
		ext = strings.ToLower(filepath.Ext(header.Filename))
	} else {
		// 兼容没有文件名的情况：按请求头判断格式。
		if ct := strings.ToLower(c.GetHeader("Content-Type")); strings.HasPrefix(ct, "image/") {
			switch {
			case strings.Contains(ct, "png"):
				ext = ".png"
			case strings.Contains(ct, "webp"):
				ext = ".webp"
			case strings.Contains(ct, "gif"):
				ext = ".gif"
			case strings.Contains(ct, "bmp"):
				ext = ".bmp"
			default:
				ext = ".jpg"
			}
			c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, appBackgroundMaxBytes)
			reader = c.Request.Body
		} else {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请选择图片文件"})
			return
		}
	}
	if ext == ".jpeg" {
		ext = ".jpg"
	}

	name, err := core.SaveAppBackground(reader, ext)
	if err != nil {
		status := http.StatusInternalServerError
		if strings.Contains(err.Error(), "不支持的图片格式") {
			status = http.StatusBadRequest
		}
		c.JSON(status, gin.H{"error": err.Error()})
		return
	}

	settings.BackgroundImage = name
	if settings.BackgroundOpacity < 10 {
		settings.BackgroundOpacity = core.DefaultAppBackgroundOpacity
	}
	if err := core.SaveWebSettings(settings); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	notifyDesktopSettingsObserver(core.GetWebSettings())
	c.JSON(http.StatusOK, gin.H{
		"ok":       true,
		"name":     name,
		"url":      RoutePrefix + "/background?name=" + name,
		"settings": publicWebSettingsPayload(),
	})
}

func clearAppBackground(c *gin.Context) {
	settings := core.GetWebSettings()
	settings.BackgroundImage = ""
	if err := core.SaveWebSettings(settings); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	_ = core.ClearAppBackground()
	notifyDesktopSettingsObserver(core.GetWebSettings())
	c.JSON(http.StatusOK, gin.H{"ok": true, "settings": publicWebSettingsPayload()})
}