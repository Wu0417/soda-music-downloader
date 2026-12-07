package web

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/guohuiyuan/go-music-dl/core"
)

// 一键升级（静默升级）：下载最新发布里的桌面程序，校验大小与 SHA256 后替换自身并重启。
// 下载、校验、替换都在后台跑，前端通过 /app_update/install/status 轮询进度。

const desktopExeName = "Soda Music Downloader.exe"

type updateInstallState struct {
	mu         sync.Mutex
	Running    bool
	Stage      string
	Percent    int
	Downloaded int64
	Total      int64
	Speed      int64
	Version    string
	Attempt    int
	Source     string
	Error      string
	UpdatedAt  time.Time
}

var installProgress = &updateInstallState{Stage: "idle"}

func (s *updateInstallState) setStage(stage string, percent int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.Stage = stage
	if percent >= 0 {
		s.Percent = percent
	}
	s.UpdatedAt = time.Now()
}

func (s *updateInstallState) setSource(attempt int, source string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.Attempt = attempt
	s.Source = sourceHost(source)
	s.UpdatedAt = time.Now()
}

func (s *updateInstallState) fail(err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.Running = false
	s.Stage = "failed"
	s.Error = err.Error()
	s.UpdatedAt = time.Now()
}

func (s *updateInstallState) progress(done, total, speed int64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.Downloaded = done
	if total > 0 {
		s.Total = total
		s.Percent = int(done * 100 / total)
	}
	s.Speed = speed
	s.UpdatedAt = time.Now()
}

func (s *updateInstallState) snapshot() gin.H {
	s.mu.Lock()
	defer s.mu.Unlock()
	return gin.H{
		"running":    s.Running,
		"stage":      s.Stage,
		"percent":    s.Percent,
		"downloaded": s.Downloaded,
		"total":      s.Total,
		"speed":      s.Speed,
		"version":    s.Version,
		"attempt":    s.Attempt,
		"source":     s.Source,
		"error":      s.Error,
		"updated_at": s.UpdatedAt,
	}
}

func registerUpdateInstallRoute(api *gin.RouterGroup) {
	api.POST("/app_update/install", handleInstallUpdate)
	api.GET("/app_update/install/status", func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		c.JSON(http.StatusOK, installProgress.snapshot())
	})
}

func handleInstallUpdate(c *gin.Context) {
	if runtime.GOOS != "windows" {
		c.JSON(http.StatusNotImplemented, gin.H{"error": "一键升级目前只支持 Windows 桌面版"})
		return
	}
	installProgress.mu.Lock()
	running := installProgress.Running
	installProgress.mu.Unlock()
	if running {
		c.JSON(http.StatusConflict, gin.H{"error": "升级已经在进行中"})
		return
	}

	selfPath, err := os.Executable()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "无法定位当前程序路径"})
		return
	}
	if !strings.EqualFold(filepath.Base(selfPath), desktopExeName) {
		c.JSON(http.StatusNotImplemented, gin.H{"error": "当前运行的是命令行版本，请手动下载新版桌面程序"})
		return
	}

	settings := core.GetWebSettings()
	proxyEnabled := settings.GithubProxyEnabled
	proxyURL := strings.TrimSpace(settings.GithubProxyURL)
	release, err := fetchLatestGitHubRelease(c.Request.Context(), "Wu0417", "soda-music-downloader", proxyEnabled, proxyURL)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": "获取最新版本失败：" + err.Error()})
		return
	}
	latest := normalizeVersion(release.TagName)
	if latest == "" {
		latest = normalizeVersion(release.Name)
	}
	if latest != "" && compareVersions(latest, core.AppVersion) <= 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "当前已经是最新版本 v" + normalizeVersion(core.AppVersion)})
		return
	}
	assetURL, assetSize, assetDigest := pickDesktopAsset(&release)
	if assetURL == "" {
		c.JSON(http.StatusNotFound, gin.H{"error": "最新发布里没有找到桌面安装程序"})
		return
	}

	installProgress.mu.Lock()
	installProgress.Running = true
	installProgress.Stage = "connecting"
	installProgress.Percent = 0
	installProgress.Downloaded = 0
	installProgress.Total = assetSize
	installProgress.Speed = 0
	installProgress.Version = latest
	installProgress.Attempt = 0
	installProgress.Source = ""
	installProgress.Error = ""
	installProgress.UpdatedAt = time.Now()
	installProgress.mu.Unlock()

	go runInstallUpdate(selfPath, assetURL, assetSize, assetDigest, proxyEnabled, proxyURL)

	c.JSON(http.StatusAccepted, gin.H{"status": "started", "version": latest})
}

func runInstallUpdate(selfPath, assetURL string, assetSize int64, assetDigest string, proxyEnabled bool, proxyURL string) {
	data, err := downloadForUpdate(assetURL, assetSize, proxyEnabled, proxyURL)
	if err != nil {
		installProgress.fail(fmt.Errorf("下载新版本失败：%w", err))
		return
	}
	installProgress.setStage("verifying", 96)
	if len(data) < 1<<20 || !bytes.HasPrefix(data, []byte("MZ")) {
		installProgress.fail(fmt.Errorf("下载到的文件不是有效的 Windows 程序"))
		return
	}
	if assetSize > 0 && int64(len(data)) != assetSize {
		installProgress.fail(fmt.Errorf("下载文件大小不符（%d / %d 字节）", len(data), assetSize))
		return
	}
	if err := verifyUpdateDigest(data, assetDigest); err != nil {
		installProgress.fail(err)
		return
	}

	installProgress.setStage("installing", 99)
	if err := swapAndRestart(selfPath, data); err != nil {
		installProgress.fail(fmt.Errorf("替换程序失败：%w", err))
		return
	}
	installProgress.setStage("restarting", 100)
	installProgress.mu.Lock()
	installProgress.Running = false
	installProgress.mu.Unlock()

	// 给响应一点时间写回浏览器，再退出进程；新进程已经启动。
	go func() {
		time.Sleep(600 * time.Millisecond)
		os.Exit(0)
	}()
}

// verifyUpdateDigest 校验 GitHub 发布的 digest（形如 sha256:...）。
// 没有 digest 时只保留大小与 MZ 头校验，不阻断升级。
func verifyUpdateDigest(data []byte, digest string) error {
	digest = strings.TrimSpace(digest)
	if digest == "" {
		return nil
	}
	algorithm, expected, ok := strings.Cut(digest, ":")
	if !ok || !strings.EqualFold(strings.TrimSpace(algorithm), "sha256") {
		return nil
	}
	expected = strings.ToLower(strings.TrimSpace(expected))
	sum := sha256.Sum256(data)
	actual := hex.EncodeToString(sum[:])
	if actual != expected {
		short := expected
		if len(short) > 12 {
			short = short[:12]
		}
		return fmt.Errorf("SHA256 校验不通过（期望 %s…）", short)
	}
	return nil
}

func pickDesktopAsset(release *githubRelease) (string, int64, string) {
	if release == nil {
		return "", 0, ""
	}
	for _, asset := range release.Assets {
		if strings.EqualFold(strings.TrimSpace(asset.Name), desktopExeName) {
			return strings.TrimSpace(asset.BrowserDownloadURL), asset.Size, strings.TrimSpace(asset.Digest)
		}
	}
	for _, asset := range release.Assets {
		name := strings.ToLower(strings.TrimSpace(asset.Name))
		if strings.HasSuffix(name, ".exe") && strings.Contains(name, "downloader") {
			return strings.TrimSpace(asset.BrowserDownloadURL), asset.Size, strings.TrimSpace(asset.Digest)
		}
	}
	return "", 0, ""
}

// updateDownloadMirrors 是发布资源（.exe）的备用下载入口。
// 直连 objects.githubusercontent.com 在国内经常被阻断，表现就是「一直 0%」，
// 所以按「已配置代理 → 直连 → 公共镜像」的顺序逐条尝试，谁先成功就用谁。
var updateDownloadMirrors = []string{
	"https://ghfast.top/",
	"https://gh-proxy.com/",
	"https://ghproxy.net/",
}

func updateDownloadCandidates(rawURL string, proxyEnabled bool, proxyURL string) []string {
	rawURL = strings.TrimSpace(rawURL)
	if rawURL == "" {
		return nil
	}
	candidates := make([]string, 0, len(updateDownloadMirrors)+2)
	seen := make(map[string]struct{}, len(updateDownloadMirrors)+2)
	add := func(candidate string) {
		candidate = strings.TrimSpace(candidate)
		if candidate == "" {
			return
		}
		if _, ok := seen[candidate]; ok {
			return
		}
		seen[candidate] = struct{}{}
		candidates = append(candidates, candidate)
	}
	if proxyEnabled && strings.TrimSpace(proxyURL) != "" {
		add(proxiedGitHubURL(rawURL, proxyURL, true))
	}
	add(rawURL)
	for _, mirror := range updateDownloadMirrors {
		add(strings.TrimRight(mirror, "/") + "/" + rawURL)
	}
	return candidates
}

func newUpdateHTTPClient() *http.Client {
	transport := &http.Transport{
		Proxy:                 http.ProxyFromEnvironment,
		ForceAttemptHTTP2:     true,
		MaxIdleConns:          8,
		MaxIdleConnsPerHost:   4,
		IdleConnTimeout:       60 * time.Second,
		TLSHandshakeTimeout:   10 * time.Second,
		ResponseHeaderTimeout: 20 * time.Second,
		ExpectContinueTimeout: time.Second,
		DialContext: (&net.Dialer{
			Timeout:   12 * time.Second,
			KeepAlive: 30 * time.Second,
		}).DialContext,
	}
	return &http.Client{Transport: transport}
}

// sourceHost 只把线路主机名带给前端，避免在界面上暴露完整下载地址。
func sourceHost(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	if idx := strings.Index(trimmed, "://"); idx >= 0 {
		trimmed = trimmed[idx+3:]
	}
	if idx := strings.Index(trimmed, "/"); idx >= 0 {
		trimmed = trimmed[:idx]
	}
	return trimmed
}

// downloadForUpdate 把所有可用线路同时打出去抢响应头：
// 国内直连 GitHub 资源域名经常直接挂住，串行等只会白等十几秒；
// 谁先返回 200 就用谁的连接继续下载，其余连接立刻取消。
func downloadForUpdate(rawURL string, expectedSize int64, proxyEnabled bool, proxyURL string) ([]byte, error) {
	candidates := updateDownloadCandidates(rawURL, proxyEnabled, proxyURL)
	if len(candidates) == 0 {
		return nil, fmt.Errorf("没有可用的下载地址")
	}

	installProgress.setStage("connecting", 0)
	resp, source, failures, err := raceUpdateDownload(candidates)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	installProgress.setSource(len(failures)+1, source)
	installProgress.setStage("downloading", 0)

	total := resp.ContentLength
	if total <= 0 {
		total = expectedSize
	}
	installProgress.progress(0, total, 0)

	var buffer bytes.Buffer
	if total > 0 && total < 512<<20 {
		buffer.Grow(int(total))
	}
	written, err := copyUpdateBody(&buffer, resp.Body, total)
	if err != nil {
		return nil, fmt.Errorf("下载中断（%s）：%w", sourceHost(source), err)
	}
	installProgress.progress(written, total, 0)
	return buffer.Bytes(), nil
}

type updateFetch struct {
	index int
	resp  *http.Response
	url   string
	err   error
}

// raceUpdateDownload 并发抢响应，返回第一个可用的 200 响应；
// 拿到赢家后立刻取消其余请求，避免多份 30MB 同时占用带宽。
func raceUpdateDownload(candidates []string) (*http.Response, string, []string, error) {
	results := make(chan updateFetch, len(candidates))
	cancels := make([]context.CancelFunc, len(candidates))

	for index, candidate := range candidates {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Minute)
		cancels[index] = cancel
		go func(index int, candidate string, ctx context.Context) {
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, candidate, nil)
			if err != nil {
				results <- updateFetch{index: index, url: candidate, err: err}
				return
			}
			req.Header.Set("User-Agent", "go-music-dl/"+core.AppVersion)
			req.Header.Set("Accept", "application/octet-stream")

			resp, err := newUpdateHTTPClient().Do(req)
			if err != nil {
				results <- updateFetch{index: index, url: candidate, err: err}
				return
			}
			if resp.StatusCode != http.StatusOK {
				_ = resp.Body.Close()
				results <- updateFetch{index: index, url: candidate, err: fmt.Errorf("HTTP %d", resp.StatusCode)}
				return
			}
			results <- updateFetch{index: index, resp: resp, url: candidate}
		}(index, candidate, ctx)
	}

	failures := make([]string, 0, len(candidates))
	for i := 0; i < len(candidates); i++ {
		result := <-results
		if result.resp != nil {
			for j, cancel := range cancels {
				if j != result.index && cancel != nil {
					cancel()
				}
			}
			go func() {
				for j := i + 1; j < len(candidates); j++ {
					extra := <-results
					if extra.resp != nil {
						_ = extra.resp.Body.Close()
					}
				}
			}()
			return result.resp, result.url, failures, nil
		}
		failures = append(failures, fmt.Sprintf("%s：%s", sourceHost(result.url), strings.TrimSpace(result.err.Error())))
	}
	for _, cancel := range cancels {
		if cancel != nil {
			cancel()
		}
	}
	return nil, "", failures, fmt.Errorf("所有下载线路都失败 —— %s", strings.Join(failures, "；"))
}

// copyUpdateBody 边下边报进度，最多每 120ms 刷新一次速度，避免刷屏。
func copyUpdateBody(dst io.Writer, src io.Reader, total int64) (int64, error) {
	buf := make([]byte, 64<<10)
	var written int64
	start := time.Now()
	lastReport := start
	var lastBytes int64
	for {
		n, readErr := src.Read(buf)
		if n > 0 {
			if _, err := dst.Write(buf[:n]); err != nil {
				return written, err
			}
			written += int64(n)
			now := time.Now()
			if now.Sub(lastReport) >= 120*time.Millisecond {
				speed := int64(float64(written-lastBytes) / now.Sub(lastReport).Seconds())
				lastReport, lastBytes = now, written
				installProgress.progress(written, total, speed)
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			return written, readErr
		}
	}
	elapsed := time.Since(start).Seconds()
	if elapsed > 0 {
		installProgress.progress(written, total, int64(float64(written)/elapsed))
	}
	return written, nil
}

// swapAndRestart 用「先写 .new、再改名备份、最后替换」的顺序落地，
// 中途失败会尽量把原程序恢复回去，避免留下一个打不开的 exe。
func swapAndRestart(selfPath string, data []byte) error {
	dir := filepath.Dir(selfPath)
	newPath := filepath.Join(dir, ".soda-update.new")
	if err := os.WriteFile(newPath, data, 0o755); err != nil {
		return err
	}

	stamp := time.Now().Format("20060102-150405")
	backupPath := filepath.Join(dir, ".soda-update-old-"+stamp)
	if err := os.Rename(selfPath, backupPath); err != nil {
		_ = os.Remove(newPath)
		return err
	}
	if err := os.Rename(newPath, selfPath); err != nil {
		_ = os.Rename(backupPath, selfPath)
		_ = os.Remove(newPath)
		return err
	}

	cmd := exec.Command(selfPath)
	cmd.Dir = dir
	if err := cmd.Start(); err != nil {
		_ = os.Rename(selfPath, newPath)
		_ = os.Rename(backupPath, selfPath)
		return err
	}

	cleanupOldUpdateFiles(dir)
	return nil
}

// cleanupOldUpdateFiles 清掉历史升级留下的备份，失败无所谓，下次启动再试。
func cleanupOldUpdateFiles(dir string) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() {
			continue
		}
		if strings.HasPrefix(name, ".soda-update-old-") || name == ".soda-update-new" || name == ".soda-update.new" {
			_ = os.Remove(filepath.Join(dir, name))
		}
	}
}
