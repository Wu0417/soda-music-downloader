package core

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// 本机多平台源服务（node-src）客户端。
//
// 服务端是 exe 同级 node-src/server.js，单进程暴露酷我 / 酷狗 / 咪咕 的
// 搜索与直链；桌面端在原生取流失败时用它兜底。服务未启动时会按需拉起。

const nodeSrcDefaultBase = "http://127.0.0.1:3001"

var (
	nodeSrcStartMu sync.Mutex
	nodeSrcStartAt time.Time
	nodeSrcClient  = &http.Client{Timeout: 8 * time.Second}
)

func nodeSrcBaseURL() string {
	if value := strings.TrimSpace(os.Getenv("SODA_SRC_URL")); value != "" {
		return strings.TrimRight(value, "/")
	}
	return nodeSrcDefaultBase
}

// NodeSrcAvailable 报告本机源服务是否可用（状态缓存 10 秒）。
func NodeSrcAvailable() bool {
	return localServiceRunning("src", nodeSrcBaseURL())
}

// EnsureNodeSrc 在端口未监听时拉起本机源服务。
func EnsureNodeSrc() bool {
	base := nodeSrcBaseURL()
	if portOpen(base, 400*time.Millisecond) {
		return true
	}
	nodeSrcStartMu.Lock()
	if time.Since(nodeSrcStartAt) < 8*time.Second {
		nodeSrcStartMu.Unlock()
		return portOpen(base, 400*time.Millisecond)
	}
	nodeSrcStartAt = time.Now()
	nodeSrcStartMu.Unlock()

	if !startNodeSrcProcess() {
		return portOpen(base, 400*time.Millisecond)
	}
	for i := 0; i < 24; i++ {
		time.Sleep(250 * time.Millisecond)
		if portOpen(base, 400*time.Millisecond) {
			invalidateLocalService("src")
			return true
		}
	}
	return false
}

func startNodeSrcProcess() bool {
	script, ok := nodeSrcScriptPath()
	if !ok {
		return false
	}
	nodePath, ok := nodeExecutable()
	if !ok {
		return false
	}
	port := portOfBase(nodeSrcBaseURL())
	if port <= 0 {
		port = 3001
	}
	cmd := exec.Command(nodePath, script, fmt.Sprintf("%d", port))
	cmd.Dir = filepath.Dir(script)
	HideCommandWindow(cmd)
	if err := cmd.Start(); err != nil {
		return false
	}
	return true
}

func nodeSrcScriptPath() (string, bool) {
	if custom := strings.TrimSpace(os.Getenv("SODA_SRC_APP")); custom != "" {
		if _, err := os.Stat(custom); err == nil {
			return custom, true
		}
		return "", false
	}
	exePath, err := os.Executable()
	if err != nil {
		return "", false
	}
	candidate := filepath.Join(filepath.Dir(exePath), "node-src", "server.js")
	if _, statErr := os.Stat(candidate); statErr != nil {
		return "", false
	}
	return candidate, true
}

type nodeSrcURLPayload struct {
	URL       string `json:"url"`
	Ext       string `json:"ext"`
	Provider  string `json:"provider"`
	ElapsedMS int    `json:"elapsed_ms"`
	Error     string `json:"error"`
}

// NodeSrcResolveURL 通过本机源服务取指定平台歌曲的直链。
func NodeSrcResolveURL(provider, id string, extra map[string]string) (string, error) {
	provider = strings.ToLower(strings.TrimSpace(provider))
	id = strings.TrimSpace(id)
	if provider == "" || id == "" {
		return "", fmt.Errorf("provider/id is empty")
	}
	if !NodeSrcAvailable() {
		if !EnsureNodeSrc() {
			return "", fmt.Errorf("node source service is not reachable at %s", nodeSrcBaseURL())
		}
	}

	query := url.Values{}
	query.Set("p", provider)
	query.Set("id", id)
	for key, value := range extra {
		if strings.TrimSpace(value) == "" {
			continue
		}
		query.Set("x_"+key, value)
	}
	requestURL := nodeSrcBaseURL() + "/url?" + query.Encode()

	resp, err := nodeSrcClient.Get(requestURL)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", err
	}
	var payload nodeSrcURLPayload
	if decodeErr := json.Unmarshal(body, &payload); decodeErr != nil {
		return "", decodeErr
	}
	if resp.StatusCode != http.StatusOK {
		if payload.Error != "" {
			return "", fmt.Errorf("%s", payload.Error)
		}
		return "", fmt.Errorf("node source service responded with status %d", resp.StatusCode)
	}
	link := strings.TrimSpace(payload.URL)
	if !strings.HasPrefix(link, "http") {
		return "", fmt.Errorf("node source service returned no playable url")
	}
	return link, nil
}