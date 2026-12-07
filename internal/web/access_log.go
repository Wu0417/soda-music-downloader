package web

import (
	"log"
	"time"

	"github.com/gin-gonic/gin"
)

// desktopRequestLogger 是桌面版的精简访问日志：
// 正常且快速的请求不落盘，只记录失败和慢请求，减少无意义的磁盘写入。
func desktopRequestLogger() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()
		elapsed := time.Since(start)
		status := c.Writer.Status()
		if status < 400 && elapsed < 300*time.Millisecond {
			return
		}
		path := c.Request.URL.Path
		if raw := c.Request.URL.RawQuery; raw != "" {
			path = path + "?" + raw
		}
		log.Printf("[GIN] %3d | %8s | %-6s %s", status, elapsed.Round(time.Microsecond), c.Request.Method, path)
		if len(c.Errors) > 0 {
			log.Printf("[GIN] errors: %s", c.Errors.String())
		}
	}
}

// recoveryLogger 保留 gin.Recovery 的默认行为，但把 panic 栈写进日志方便排查。
func recoveryLogger() gin.HandlerFunc {
	return gin.CustomRecovery(func(c *gin.Context, recovered interface{}) {
		log.Printf("[GIN] panic recovered: %v %s %v", c.Request.Method, c.Request.URL.Path, recovered)
		c.AbortWithStatus(500)
	})
}
