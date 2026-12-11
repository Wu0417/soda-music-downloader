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
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/guohuiyuan/go-music-dl/core"
)

// 一键升级（静默升级）：下载最新发布里的桌面程序，校验大小与 SHA256 后替换自身并重启。
// 下载、校验、替换都在后台跑，前端通过 /app_update/install/status 轮询进度。

const desktopExeName = "TvT Music.exe"

// legacyDesktopExeNames 是改名（TvT Music）之前的旧文件名。
// 保留它们是为了让仍在跑旧版桌面程序的用户也能一键升级到新版。
var legacyDesktopExeNames = []string{"Soda Music Downloader.exe", "Soda.Music.Downloader.exe"}

// isDesktopExecutableName 判断当前进程文件名是不是桌面版主程序（新旧名字都认）。
func isDesktopExecutableName(name string) bool {
	base := filepath.Base(strings.TrimSpace(name))
	if strings.EqualFold(base, desktopExeName) {
		return true
	}
	for _, legacy := range legacyDesktopExeNames {
		if strings.EqualFold(base, legacy) {
			return true
		}
	}
	return false
}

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
	if !isDesktopExecutableName(selfPath) {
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
		// GitHub 会把附件名里的空格换成点，所以这里先去掉分隔符再判断。
		name := strings.ToLower(strings.TrimSpace(asset.Name))
		normalized := strings.NewReplacer(" ", "", ".", "", "-", "", "_", "").Replace(name)
		if !strings.HasSuffix(normalized, "exe") {
			continue
		}
		if strings.Contains(normalized, "tvtmusic") ||
			strings.Contains(normalized, "downloader") ||
			strings.Contains(normalized, "sodamusic") {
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

const (
	// updateProbeSize 每条线路先拉这么多字节用来测速，成本低又能反映真实带宽。
	updateProbeSize = 192 << 10
	// updateProbeTimeout 单条线路的测速上限，慢线不会拖住整体判断。
	updateProbeTimeout = 7 * time.Second
	// updatePartCount 最快线路上的并发分段数，多连接通常能明显抬高总带宽。
	updatePartCount = 4
	// updateMinPartSize 文件小于这个值时不值得分段，直接单连接下载。
	updateMinPartSize = 4 << 20
	// updateStallTimeout 某条连接这么久没有任何新数据就判定卡死并切线路。
	updateStallTimeout = 15 * time.Second
	// updateCandidateTimeout 单条连接的总时长上限，防止极小速度无限拖。
	updateCandidateTimeout = 30 * time.Minute
)

type updateCandidate struct {
	url   string
	speed int64 // 探测到的字节/秒，0 表示探测失败
}

// probeUpdateCandidate 用 Range 拉一小段数据测真实带宽，
// 光看谁先返回响应头会挑到「连得上但只有 20KB/s」的线路。
func probeUpdateCandidate(target string) updateCandidate {
	ctx, cancel := context.WithTimeout(context.Background(), updateProbeTimeout)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return updateCandidate{url: target}
	}
	req.Header.Set("User-Agent", "go-music-dl/"+core.AppVersion)
	req.Header.Set("Range", fmt.Sprintf("bytes=0-%d", updateProbeSize-1))

	started := time.Now()
	resp, err := newUpdateHTTPClient().Do(req)
	if err != nil {

		return updateCandidate{url: target}
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusPartialContent && resp.StatusCode != http.StatusOK {

		return updateCandidate{url: target}
	}

	n, _ := io.Copy(io.Discard, io.LimitReader(resp.Body, updateProbeSize))
	if n <= 0 {
		return updateCandidate{url: target}
	}
	elapsed := time.Since(started).Nanoseconds()
	if elapsed <= 0 {
		// Windows 的计时器粒度约 1ms，极快线路会量出 0 时长：按下限代替，
		// 让这类线路排到最前，而不是被当成不可用丢弃。
		elapsed = 1
	}
	return updateCandidate{url: target, speed: n * int64(time.Second) / elapsed}
}

// updateProbeFn 可被测试替换，用来在同一条测速逻辑上做确定性断言。
var updateProbeFn = probeUpdateCandidate

// rankUpdateCandidates 并发测速并按实测带宽从高到低排序。
func rankUpdateCandidates(candidates []string) []updateCandidate {
	results := make([]updateCandidate, len(candidates))
	var wg sync.WaitGroup
	for index, candidate := range candidates {
		wg.Add(1)
		go func(index int, candidate string) {
			defer wg.Done()
			results[index] = updateProbeFn(candidate)
		}(index, candidate)
	}
	wg.Wait()

	ranked := make([]updateCandidate, 0, len(candidates))
	for _, result := range results {
		if result.speed > 0 {
			ranked = append(ranked, result)
		}
	}
	sort.SliceStable(ranked, func(a, b int) bool { return ranked[a].speed > ranked[b].speed })
	if len(ranked) == 0 {
		// 全都探测失败时保留原顺序兜底，让下载阶段再试一次。
		for _, candidate := range candidates {
			ranked = append(ranked, updateCandidate{url: candidate})
		}
	}
	return ranked
}

// downloadForUpdate 先给所有线路测速，再用最快的那条多连接分段下载。
func downloadForUpdate(rawURL string, expectedSize int64, proxyEnabled bool, proxyURL string) ([]byte, error) {
	candidates := updateDownloadCandidates(rawURL, proxyEnabled, proxyURL)
	if len(candidates) == 0 {
		return nil, fmt.Errorf("没有可用的下载地址")
	}

	installProgress.setStage("probing", 0)
	ranked := rankUpdateCandidates(candidates)
	installProgress.setSource(1, ranked[0].url)

	if expectedSize <= 0 || expectedSize < updateMinPartSize {
		return downloadSingleStream(ranked, expectedSize)
	}
	return downloadParallel(ranked, expectedSize)
}

// downloadParallel 把文件切成若干段，用最快线路并发拉取，单段失败会自动换下一条线路。
func downloadParallel(ranked []updateCandidate, total int64) ([]byte, error) {
	parts := updatePartCount
	if total/int64(parts) < 2<<20 {
		parts = 2
	}
	data := make([]byte, total)

	var written int64
	installProgress.setStage("downloading", 0)
	installProgress.progress(0, total, 0)
	stop := make(chan struct{})
	reportDone := make(chan struct{})
	go func() {
		defer close(reportDone)
		ticker := time.NewTicker(150 * time.Millisecond)
		defer ticker.Stop()
		var last int64
		lastAt := time.Now()
		for {
			select {
			case <-stop:
				return
			case now := <-ticker.C:
				current := atomic.LoadInt64(&written)
				speed := int64(float64(current-last) / now.Sub(lastAt).Seconds())
				last, lastAt = current, now
				installProgress.progress(current, total, speed)
			}
		}
	}()

	chunk := total / int64(parts)
	errs := make([]error, parts)
	var wg sync.WaitGroup
	for index := 0; index < parts; index++ {
		start := int64(index) * chunk
		end := start + chunk - 1
		if index == parts-1 {
			end = total - 1
		}
		wg.Add(1)
		go func(index int, start, end int64) {
			defer wg.Done()
			errs[index] = downloadPart(ranked, start, end, data[start:end+1], &written)
		}(index, start, end)
	}
	wg.Wait()
	close(stop)
	<-reportDone

	for _, err := range errs {
		if err != nil {
			return nil, err
		}
	}
	installProgress.progress(total, total, 0)
	return data, nil
}

// downloadPart 下载一个字节区间，失败时按速度排名依次换线路重试。
func downloadPart(ranked []updateCandidate, start, end int64, dst []byte, written *int64) error {
	var lastErr error
	for _, candidate := range ranked {
		if err := fetchRange(candidate.url, start, end, dst, written); err == nil {
			return nil
		} else {
			lastErr = err
		}
	}
	if lastErr == nil {
		lastErr = fmt.Errorf("没有可用的下载线路")
	}
	return fmt.Errorf("分段 %d-%d 下载失败：%w", start, end, lastErr)
}

// fetchRange 取一个字节区间，并带头部停顿看门狗：长时间没有新数据就主动断开换线路。
func fetchRange(target string, start, end int64, dst []byte, written *int64) error {
	ctx, cancel := context.WithTimeout(context.Background(), updateCandidateTimeout)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "go-music-dl/"+core.AppVersion)
	req.Header.Set("Range", fmt.Sprintf("bytes=%d-%d", start, end))
	req.Header.Set("Accept", "application/octet-stream")

	resp, err := newUpdateHTTPClient().Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusPartialContent {
		return fmt.Errorf("线路不支持分段（HTTP %d）", resp.StatusCode)
	}

	done := make(chan struct{})
	defer close(done)
	base := atomic.LoadInt64(written)
	go func() {
		ticker := time.NewTicker(3 * time.Second)
		defer ticker.Stop()
		var seen, idle int
		for {
			select {
			case <-done:
				return
			case <-ticker.C:
				current := int(atomic.LoadInt64(written) - base)
				if current == seen {
					idle++
					if idle*3 >= int(updateStallTimeout.Seconds()) {
						cancel()
						return
					}
					continue
				}
				seen, idle = current, 0
			}
		}
	}()

	offset := 0
	buf := make([]byte, 64<<10)
	for offset < len(dst) {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			copy(dst[offset:], buf[:n])
			offset += n
			atomic.AddInt64(written, int64(n))
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			return readErr
		}
	}
	if offset != len(dst) {
		return fmt.Errorf("数据不完整（%d/%d 字节）", offset, len(dst))
	}
	return nil
}

// downloadSingleStream 单连接下载：文件太小或拿不到总大小时走这里，同样按速度排名换线路。
func downloadSingleStream(ranked []updateCandidate, expectedSize int64) ([]byte, error) {
	var lastErr error
	for index, candidate := range ranked {
		installProgress.setSource(index+1, candidate.url)
		installProgress.setStage("downloading", 0)
		data, err := fetchWhole(candidate.url, expectedSize)
		if err == nil {
			return data, nil
		}
		lastErr = err
	}
	if lastErr == nil {
		lastErr = fmt.Errorf("没有可用的下载线路")
	}
	return nil, lastErr
}

func fetchWhole(target string, expectedSize int64) ([]byte, error) {
	ctx, cancel := context.WithTimeout(context.Background(), updateCandidateTimeout)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "go-music-dl/"+core.AppVersion)

	resp, err := newUpdateHTTPClient().Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP %d", resp.StatusCode)
	}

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
		return nil, err
	}
	installProgress.progress(written, total, 0)
	return buffer.Bytes(), nil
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
