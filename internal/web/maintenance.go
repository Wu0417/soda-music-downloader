package web

import (
	"archive/zip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/guohuiyuan/go-music-dl/core"
)

// selfCheckItem 是启动自检里的一条结果。
type selfCheckItem struct {
	Key    string `json:"key"`
	Title  string `json:"title"`
	Status string `json:"status"` // ok / warn / fail
	Detail string `json:"detail"`
}

// desktopCookieLogin 由桌面版注入：打开内置 WebView2 登录窗口。
var desktopCookieLogin func(source string) error

// SetDesktopCookieLogin 让桌面版注册内置登录窗口。传 nil 表示取消注册。
func SetDesktopCookieLogin(hook func(source string) error) {
	desktopCookieLogin = hook
}

var (
	cookieLoginMu       sync.Mutex
	cookieLoginSource   string
	cookieLoginRunning  bool
	cookieLoginCaptured time.Time
)

// MarkCookieLoginRunning 由桌面版在登录窗口打开/关闭时调用。
func MarkCookieLoginRunning(source string, running bool) {
	cookieLoginMu.Lock()
	defer cookieLoginMu.Unlock()
	source = strings.ToLower(strings.TrimSpace(source))
	if running {
		cookieLoginSource = source
		cookieLoginRunning = true
		return
	}
	if cookieLoginSource == source {
		cookieLoginRunning = false
	}
}

// MarkCookieLoginCaptured 由桌面版在成功读到并保存 Cookie 后调用。
func MarkCookieLoginCaptured(source string) {
	cookieLoginMu.Lock()
	defer cookieLoginMu.Unlock()
	cookieLoginSource = strings.ToLower(strings.TrimSpace(source))
	cookieLoginRunning = false
	cookieLoginCaptured = time.Now()
}

// cookieLoginSnapshot 返回某个平台的内置登录窗口状态。
func cookieLoginSnapshot(source string) (bool, string) {
	source = strings.ToLower(strings.TrimSpace(source))
	cookieLoginMu.Lock()
	defer cookieLoginMu.Unlock()
	running := cookieLoginRunning && cookieLoginSource == source
	capturedAt := ""
	if cookieLoginSource == source && !cookieLoginCaptured.IsZero() {
		capturedAt = cookieLoginCaptured.Format(time.RFC3339Nano)
	}
	return running, capturedAt
}

// RegisterMaintenanceRoutes 挂载自检、Cookie 体检与诊断包接口。
func RegisterMaintenanceRoutes(api *gin.RouterGroup) {
	api.GET("/system/selfcheck", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"version":    core.AppVersion,
			"checked_at": time.Now(),
			"platform":   runtime.GOOS + "/" + runtime.GOARCH,
			"items":      buildSelfCheck(),
			"cookies":    core.CheckCookieHealth(false),
		})
	})
	api.GET("/system/diagnostics", handleDiagnosticsExport)
	api.POST("/system/open_data_dir", handleOpenDataDir)

	// 内置登录窗口：桌面版提供 WebView2 窗口，网页版返回不可用。
	api.POST("/cookies/login_window", func(c *gin.Context) {
		var body struct {
			Source string `json:"source"`
		}
		if err := c.ShouldBindJSON(&body); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请求格式不正确"})
			return
		}
		source := strings.ToLower(strings.TrimSpace(body.Source))
		if _, _, _, _, ok := core.PlatformLoginTarget(source); !ok {
			c.JSON(http.StatusBadRequest, gin.H{"error": "该平台暂不支持内置登录窗口"})
			return
		}
		hook := desktopCookieLogin
		if hook == nil {
			c.JSON(http.StatusNotImplemented, gin.H{"error": "当前环境不支持内置登录窗口，请在浏览器里登录后再「从浏览器导入」"})
			return
		}
		if err := hook(source); err != nil {
			c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusOK, gin.H{"status": "opened", "source": source})
	})

	// 前端轮询：登录窗口取到 Cookie 后这里会变成 configured + has_login。
	api.GET("/cookies/current", func(c *gin.Context) {
		source := c.Query("source")
		_, _, loginNames, name, ok := core.PlatformLoginTarget(source)
		if !ok {
			c.JSON(http.StatusBadRequest, gin.H{"error": "未知平台"})
			return
		}
		configured, hasLogin, count := core.CookieConfigured(source, loginNames)
		running, capturedAt := cookieLoginSnapshot(source)
		c.JSON(http.StatusOK, gin.H{
			"source":      source,
			"name":        name,
			"configured":  configured,
			"has_login":   hasLogin,
			"count":       count,
			"running":     running,
			"captured_at": capturedAt,
		})
	})
	// Cookie 体检：默认走 10 分钟缓存，?force=1 强制重新探测。
	api.GET("/cookies/health", func(c *gin.Context) {
		force := c.Query("force") == "1"
		items := core.CheckCookieHealth(force)
		_, cachedAt := core.CookieHealthSnapshot()
		c.JSON(http.StatusOK, gin.H{
			"items":     items,
			"counts":    core.CookieHealthCounts(items),
			"cached_at": cachedAt,
		})
	})
}

// buildSelfCheck 依次检查下载目录、Cookie、汽水签名器与配置文件。
func buildSelfCheck() []selfCheckItem {
	items := make([]selfCheckItem, 0, 5)
	settings := core.GetWebSettings()

	items = append(items, checkDownloadDir(settings.DownloadDir))
	items = append(items, checkCookies())
	items = append(items, checkSodaSigner())
	items = append(items, checkConfigDB(settings))
	return items
}

func checkDownloadDir(dir string) selfCheckItem {
	item := selfCheckItem{Key: "download_dir", Title: "下载目录"}
	dir = strings.TrimSpace(dir)
	if dir == "" {
		dir = core.DefaultWebDownloadDir
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		item.Status = "fail"
		item.Detail = fmt.Sprintf("%s 不可创建：%v", dir, err)
		return item
	}
	probe := filepath.Join(dir, ".music-dl-write-test")
	if err := os.WriteFile(probe, []byte("ok"), 0o644); err != nil {
		item.Status = "fail"
		item.Detail = fmt.Sprintf("%s 不可写入：%v", dir, err)
		return item
	}
	_ = os.Remove(probe)
	item.Status = "ok"
	item.Detail = dir + " 可读写"
	return item
}

func checkCookies() selfCheckItem {
	item := selfCheckItem{Key: "cookies", Title: "平台 Cookie"}
	healths := core.CheckCookieHealth(false)
	counts := core.CookieHealthCounts(healths)
	empty := make([]string, 0, len(healths))
	for _, health := range healths {
		if health.State == "empty" {
			empty = append(empty, health.Name)
		}
	}
	detail := fmt.Sprintf("%d 个平台正常，%d 个未登录，%d 个不可达，%d 个未配置",
		counts["ok"], counts["login_missing"], counts["unreachable"], counts["empty"])
	if len(empty) > 0 {
		detail += "；未配置：" + strings.Join(empty, "、")
	}
	switch {
	case counts["ok"] == 0 && counts["total"] > 0:
		item.Status = "fail"
		item.Detail = detail + "。可在「平台 Cookie」一键自动择优"
	case counts["ok"] == counts["total"]:
		item.Status = "ok"
		item.Detail = detail
	default:
		item.Status = "warn"
		item.Detail = detail
	}
	return item
}

func checkSodaSigner() selfCheckItem {
	item := selfCheckItem{Key: "soda_signer", Title: "汽水签名器"}
	if core.LocalSodaSignerAvailable() {
		item.Status = "ok"
		item.Detail = "本机签名器可用，会员音质可正常取流"
		return item
	}
	item.Status = "warn"
	item.Detail = "未发现本机汽水客户端签名器，会员曲目将回退到公开接口"
	return item
}

func checkConfigDB(settings core.WebSettings) selfCheckItem {
	item := selfCheckItem{Key: "config_db", Title: "配置文件"}
	path := core.ConfigDBPath()
	info, err := os.Stat(path)
	if err != nil {
		item.Status = "fail"
		item.Detail = fmt.Sprintf("%s 读取失败：%v", path, err)
		return item
	}
	item.Status = "ok"
	item.Detail = fmt.Sprintf("%s（%.1f KB，音质默认 %s）", path, float64(info.Size())/1024, settings.DefaultAudioQuality)
	return item
}

// handleDiagnosticsExport 打包版本、配置、Cookie 摘要与日志，供排查问题使用。
// handleOpenDataDir 打开配置/日志所在目录，方便反馈问题时打包材料。
func handleOpenDataDir(c *gin.Context) {
	if !allowLocalDownloadOpen(c) {
		return
	}
	dir := filepath.Dir(core.ConfigDBPath())
	target, err := prepareOpenDownloadDirectory(dir)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if err := openDownloadDirectory(target); err != nil {
		c.JSON(http.StatusNotImplemented, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok", "path": target})
}

func handleDiagnosticsExport(c *gin.Context) {
	buffer, err := buildDiagnosticsArchive()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	name := fmt.Sprintf("soda-diagnostics-%s.zip", time.Now().Format("20060102-150405"))
	c.Header("Content-Type", "application/zip")
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=%q", name))
	c.Data(http.StatusOK, "application/zip", buffer)
}

func buildDiagnosticsArchive() ([]byte, error) {
	temp, err := os.CreateTemp("", "soda-diag-*.zip")
	if err != nil {
		return nil, err
	}
	defer os.Remove(temp.Name())
	defer temp.Close()

	writer := zip.NewWriter(temp)
	if err := writeDiagnosticsFiles(writer); err != nil {
		writer.Close()
		return nil, err
	}
	if err := writer.Close(); err != nil {
		return nil, err
	}
	return os.ReadFile(temp.Name())
}

func writeDiagnosticsFiles(writer *zip.Writer) error {
	summary := map[string]any{
		"version":         core.AppVersion,
		"generated_at":    time.Now().Format(time.RFC3339),
		"platform":        runtime.GOOS + "/" + runtime.GOARCH,
		"go_version":      runtime.Version(),
		"config_db":       core.ConfigDBPath(),
		"self_check":      buildSelfCheck(),
		"cookie_health":   core.CheckCookieHealth(false),
		"processor_count": runtime.NumCPU(),
	}
	if err := writeZipJSON(writer, "diagnostics.json", summary); err != nil {
		return err
	}
	if err := writeZipJSON(writer, "settings.json", redactSettings(core.GetWebSettings())); err != nil {
		return err
	}
	if err := writeZipJSON(writer, "cookies.json", maskCookies(core.CM.GetAll())); err != nil {
		return err
	}
	return appendLogFiles(writer)
}

func writeZipJSON(writer *zip.Writer, name string, payload any) error {
	file, err := writer.Create(name)
	if err != nil {
		return err
	}
	data, err := json.MarshalIndent(payload, "", "  ")
	if err != nil {
		return err
	}
	_, err = file.Write(data)
	return err
}

// redactSettings 去掉设置里的敏感字段（WebDAV 密码、签名 Token 等）。
func redactSettings(settings core.WebSettings) map[string]any {
	raw, err := json.Marshal(settings)
	if err != nil {
		return map[string]any{"error": err.Error()}
	}
	var fields map[string]any
	if err := json.Unmarshal(raw, &fields); err != nil {
		return map[string]any{"error": err.Error()}
	}
	for key := range fields {
		lower := strings.ToLower(key)
		if strings.Contains(lower, "password") || strings.Contains(lower, "token") || strings.Contains(lower, "secret") {
			fields[key] = "[redacted]"
		}
	}
	return fields
}

// maskCookies 只保留 Cookie 的长度与指纹，避免把登录态写进诊断包。
func maskCookies(cookies map[string]string) map[string]any {
	result := make(map[string]any, len(cookies))
	keys := make([]string, 0, len(cookies))
	for source := range cookies {
		keys = append(keys, source)
	}
	sort.Strings(keys)
	for _, source := range keys {
		value := strings.TrimSpace(cookies[source])
		entry := map[string]any{"configured": value != "", "length": len(value)}
		if value != "" {
			sum := sha256.Sum256([]byte(value))
			entry["fingerprint"] = hex.EncodeToString(sum[:])[:12]
		}
		result[source] = entry
	}
	return result
}

// appendLogFiles 收集 data 目录下的日志，每个文件最多 200 KB。
func appendLogFiles(writer *zip.Writer) error {
	const maxLogSize = 200 * 1024
	dir := filepath.Dir(core.ConfigDBPath())
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(strings.ToLower(entry.Name()), ".log") {
			continue
		}
		path := filepath.Join(dir, entry.Name())
		file, err := os.Open(path)
		if err != nil {
			continue
		}
		data := make([]byte, maxLogSize)
		n, _ := file.Read(data)
		file.Close()
		zipFile, err := writer.Create("logs/" + entry.Name())
		if err != nil {
			return err
		}
		if _, err := zipFile.Write(data[:n]); err != nil {
			return err
		}
	}
	return nil
}
