package core

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// UnblockNeteaseMusic（UNM）本地代理接入。
//
// UNM 0.29 起只做反向代理：把发往 music.163.com 的请求转发或替换，本身没有
// /match 接口。因此这里的调用方式是「请求本地 UNM 端口，但 Host 头写
// music.163.com」，取 /api/song/enhance/player/url 的结果；UNM 会把无版权 /
// 会员曲目替换成其它平台可直链的地址。
//
// 启动顺序：程序启动时若端口未监听，会尝试拉起 exe 同级 node-unm 目录下的
// Node 服务；找不到 node 或没装依赖时静默跳过，不影响主流程。

const unmDefaultBase = "http://127.0.0.1:3000"

var (
	unmHealthMu   sync.Mutex
	unmHealthAt   time.Time
	unmHealthy    bool
	unmStartMu    sync.Mutex
	unmStartAt    time.Time
	unmHTTPClient = &http.Client{Timeout: 6 * time.Second}
)

func unmBaseURL() string {
	if value := strings.TrimSpace(os.Getenv("SODA_UNM_URL")); value != "" {
		return strings.TrimRight(value, "/")
	}
	return unmDefaultBase
}

// UnmAvailable 报告本地 UNM 服务是否可用，结果缓存 30 秒。
func UnmAvailable() bool {
	unmHealthMu.Lock()
	if time.Since(unmHealthAt) < 30*time.Second {
		healthy := unmHealthy
		unmHealthMu.Unlock()
		return healthy
	}
	unmHealthMu.Unlock()

	healthy := unmPortOpen(unmBaseURL())

	unmHealthMu.Lock()
	unmHealthy = healthy
	unmHealthAt = time.Now()
	unmHealthMu.Unlock()
	return healthy
}

func unmPortOpen(base string) bool {
	parsed, err := url.Parse(base)
	if err != nil {
		return false
	}
	host := parsed.Host
	if !strings.Contains(host, ":") {
		host += ":80"
	}
	conn, err := net.DialTimeout("tcp", host, 500*time.Millisecond)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

type unmPlayURLPayload struct {
	Data []struct {
		ID   int64  `json:"id"`
		URL  string `json:"url"`
		BR   int    `json:"br"`
		Size int64  `json:"size"`
		Code int    `json:"code"`
	} `json:"data"`
	Code int `json:"code"`
}

// UnmResolveURL 通过本地 UNM 取一首网易云歌曲的可播放直链。
func UnmResolveURL(id string, br int) (string, error) {
	id = strings.TrimSpace(id)
	if id == "" {
		return "", fmt.Errorf("netease id is empty")
	}
	if br <= 0 {
		br = 320000
	}
	if !UnmAvailable() {
		return "", fmt.Errorf("UNM service is not reachable at %s", unmBaseURL())
	}

	requestURL := fmt.Sprintf("%s/api/song/enhance/player/url?ids=%s&br=%d",
		unmBaseURL(), url.QueryEscape("["+id+"]"), br)
	req, err := http.NewRequest(http.MethodGet, requestURL, nil)
	if err != nil {
		return "", err
	}
	// UNM 按 Host 判定是否需要代理，必须伪造成网易云域名。
	req.Host = "music.163.com"
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36")
	req.Header.Set("Referer", "https://music.163.com/")

	resp, err := unmHTTPClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("UNM responded with status %d", resp.StatusCode)
	}

	var payload unmPlayURLPayload
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return "", err
	}
	for _, item := range payload.Data {
		if direct := unmUnwrapPackageURL(item.URL); direct != "" {
			return direct, nil
		}
	}
	return "", fmt.Errorf("UNM has no playable url for netease id %s", id)
}

// unmUnwrapPackageURL 处理 UNM 的「接包」地址：
// https://music.163.com/package/<base64(real-url)>/<id>.mp3
func unmUnwrapPackageURL(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	marker := "/package/"
	index := strings.Index(raw, marker)
	if index < 0 {
		return raw
	}
	rest := raw[index+len(marker):]
	if question := strings.IndexAny(rest, "?#"); question >= 0 {
		rest = rest[:question]
	}
	if slash := strings.LastIndex(rest, "/"); slash >= 0 {
		rest = rest[:slash]
	}
	decoded, err := base64.StdEncoding.DecodeString(rest)
	if err != nil {
		decoded, err = base64.RawStdEncoding.DecodeString(strings.TrimRight(rest, "="))
	}
	if err != nil {
		return raw
	}
	text := strings.TrimSpace(string(decoded))
	if strings.HasPrefix(text, "http://") || strings.HasPrefix(text, "https://") {
		return text
	}
	return raw
}

// EnsureUnmServer 在端口未监听时尝试拉起 UNM（exe 同级 node-unm 目录）。
func EnsureUnmServer() bool {
	if unmPortOpen(unmBaseURL()) {
		return true
	}
	unmStartMu.Lock()
	if time.Since(unmStartAt) < 8*time.Second {
		unmStartMu.Unlock()
		return unmPortOpen(unmBaseURL())
	}
	unmStartAt = time.Now()
	unmStartMu.Unlock()

	if !startUnmProcess() {
		return unmPortOpen(unmBaseURL())
	}
	for i := 0; i < 20; i++ {
		time.Sleep(250 * time.Millisecond)
		if unmPortOpen(unmBaseURL()) {
			unmHealthMu.Lock()
			unmHealthy = true
			unmHealthAt = time.Now()
			unmHealthMu.Unlock()
			return true
		}
	}
	return false
}

func startUnmProcess() bool {
	appPath, ok := unmAppPath()
	if !ok {
		return false
	}
	nodePath, err := exec.LookPath("node")
	if err != nil {
		return false
	}
	port := "3000"
	if parsed, err := url.Parse(unmBaseURL()); err == nil && parsed.Port() != "" {
		port = parsed.Port()
	}
	// 不加 -o：限定匹配顺序会让部分歌曲匹配失败，默认顺序最稳。
	cmd := exec.Command(nodePath, appPath, "-p", port)
	cmd.Dir = filepath.Dir(filepath.Dir(filepath.Dir(filepath.Dir(filepath.Dir(appPath)))))
	cmd.Stdout = nil
	cmd.Stderr = nil
	HideCommandWindow(cmd)
	if err := cmd.Start(); err != nil {
		return false
	}
	return true
}

func unmAppPath() (string, bool) {
	if custom := strings.TrimSpace(os.Getenv("SODA_UNM_APP")); custom != "" {
		if _, err := os.Stat(custom); err == nil {
			return custom, true
		}
		return "", false
	}
	exePath, err := os.Executable()
	if err != nil {
		return "", false
	}
	candidate := filepath.Join(filepath.Dir(exePath),
		"node-unm", "node_modules", "@unblockneteasemusic", "server", "precompiled", "app.js")
	if _, err := os.Stat(candidate); err != nil {
		return "", false
	}
	return candidate, true
}
