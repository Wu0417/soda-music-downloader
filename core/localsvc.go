package core

import (
	"fmt"
	"net"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// 本机辅助服务统一管理（启动 / 暂停 / 状态）。
//
// 目前有两类服务：
//   - unm：网易云解锁代理（Node，默认 127.0.0.1:3000）
//   - src：多平台源服务（Node，默认 127.0.0.1:3001，酷我/酷狗/咪咕）
//
// UI 上每个平台各有一行「本机服务」，共用同一套启动 / 暂停按钮逻辑。

// LocalServiceInfo 描述一个本机服务的对外状态。
type LocalServiceInfo struct {
	Key     string `json:"key"`
	Name    string `json:"name"`
	Addr    string `json:"addr"`
	Detail  string `json:"detail"`
	Running bool   `json:"running"`
}

type localServiceDef struct {
	key    string
	name   string
	detail string
	base   func() string
	start  func() bool
}

type localServiceHealth struct {
	at      time.Time
	running bool
}

var (
	localSvcMu     sync.Mutex
	localSvcHealth = map[string]localServiceHealth{}
)

func localServiceDefs() []localServiceDef {
	return []localServiceDef{
		{
			key:    "unm",
			name:   "网易云·UNM 解锁",
			detail: "网易云会员 / 无版权曲目改走本机代理取流",
			base:   unmBaseURL,
			start:  EnsureUnmServer,
		},
		{
			key:    "src",
			name:   "本机源服务（酷我·酷狗·咪咕）",
			detail: "酷我 / 酷狗 / 咪咕 的搜索与直链聚合，原生取流失败时兜底",
			base:   nodeSrcBaseURL,
			start:  EnsureNodeSrc,
		},
	}
}

func findLocalServiceDef(key string) (localServiceDef, bool) {
	key = strings.ToLower(strings.TrimSpace(key))
	for _, def := range localServiceDefs() {
		if def.key == key {
			return def, true
		}
	}
	return localServiceDef{}, false
}

// LocalServiceList 返回所有本机服务状态（状态带 10 秒缓存）。
func LocalServiceList() []LocalServiceInfo {
	defs := localServiceDefs()
	out := make([]LocalServiceInfo, 0, len(defs))
	for _, def := range defs {
		out = append(out, localServiceInfo(def))
	}
	return out
}

// LocalServiceStatus 返回单个本机服务状态。
func LocalServiceStatus(key string) (LocalServiceInfo, bool) {
	def, ok := findLocalServiceDef(key)
	if !ok {
		return LocalServiceInfo{}, false
	}
	return localServiceInfo(def), true
}

func localServiceInfo(def localServiceDef) LocalServiceInfo {
	base := def.base()
	return LocalServiceInfo{
		Key:     def.key,
		Name:    def.name,
		Addr:    strings.TrimPrefix(strings.TrimPrefix(base, "http://"), "https://"),
		Detail:  def.detail,
		Running: localServiceRunning(def.key, base),
	}
}

func localServiceRunning(key, base string) bool {
	localSvcMu.Lock()
	hit, ok := localSvcHealth[key]
	localSvcMu.Unlock()
	if ok && time.Since(hit.at) < 10*time.Second {
		return hit.running
	}
	running := portOpen(base, 400*time.Millisecond)
	localSvcMu.Lock()
	localSvcHealth[key] = localServiceHealth{at: time.Now(), running: running}
	localSvcMu.Unlock()
	return running
}

func invalidateLocalService(key string) {
	localSvcMu.Lock()
	delete(localSvcHealth, key)
	localSvcMu.Unlock()
}

// LocalServiceStart 拉起指定本机服务。
func LocalServiceStart(key string) bool {
	def, ok := findLocalServiceDef(key)
	if !ok {
		return false
	}
	started := def.start()
	invalidateLocalService(def.key)
	if def.key == "unm" {
		unmHealthMu.Lock()
		unmHealthAt = time.Time{}
		unmHealthMu.Unlock()
	}
	return started
}

// LocalServiceStop 停止指定本机服务（按端口找监听进程并结束）。
func LocalServiceStop(key string) bool {
	def, ok := findLocalServiceDef(key)
	if !ok {
		return false
	}
	port := portOfBase(def.base())
	if port <= 0 {
		return false
	}
	stopped := killPortListeners(port)
	invalidateLocalService(def.key)
	if def.key == "unm" {
		unmHealthMu.Lock()
		unmHealthy = false
		unmHealthAt = time.Now()
		unmHealthMu.Unlock()
	}
	return stopped
}

func portOfBase(base string) int {
	parsed, err := url.Parse(base)
	if err != nil {
		return 0
	}
	if port := parsed.Port(); port != "" {
		if value, convErr := strconv.Atoi(port); convErr == nil {
			return value
		}
	}
	if parsed.Scheme == "https" {
		return 443
	}
	return 80
}

// portOpen 探测某个地址的 TCP 端口是否可连接。
func portOpen(base string, timeout time.Duration) bool {
	parsed, err := url.Parse(base)
	if err != nil {
		return false
	}
	host := parsed.Host
	if !strings.Contains(host, ":") {
		if parsed.Scheme == "https" {
			host += ":443"
		} else {
			host += ":80"
		}
	}
	conn, err := net.DialTimeout("tcp", host, timeout)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

// killPortListeners 结束监听指定端口的进程（Windows 用 netstat + taskkill）。
func killPortListeners(port int) bool {
	cmd := exec.Command("netstat", "-ano", "-p", "TCP")
	HideCommandWindow(cmd)
	out, err := cmd.Output()
	if err != nil {
		return false
	}
	needle := fmt.Sprintf(":%d", port)
	killed := false
	seen := map[string]bool{}
	for _, line := range strings.Split(string(out), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || !strings.Contains(line, "LISTENING") {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) < 5 {
			continue
		}
		if !strings.HasSuffix(fields[1], needle) {
			continue
		}
		pid := fields[len(fields)-1]
		if pid == "" || pid == "0" || seen[pid] {
			continue
		}
		seen[pid] = true
		kill := exec.Command("taskkill", "/F", "/PID", pid)
		HideCommandWindow(kill)
		kill.Stdout = nil
		kill.Stderr = nil
		if killErr := kill.Run(); killErr == nil {
			killed = true
		}
	}
	if killed {
		time.Sleep(200 * time.Millisecond)
	}
	return killed
}

// nodeExecutable 找到可用的 node 可执行文件。
func nodeExecutable() (string, bool) {
	if custom := strings.TrimSpace(os.Getenv("SODA_NODE")); custom != "" {
		if _, err := os.Stat(custom); err == nil {
			return custom, true
		}
	}
	// 优先使用随包自带的运行时（runtime/node.exe 或同目录 node.exe），
	// 这样用户解压即用，不必先装 Node.js。
	if exePath, exeErr := os.Executable(); exeErr == nil {
		base := filepath.Dir(exePath)
		for _, candidate := range []string{
			filepath.Join(base, "runtime", "node.exe"),
			filepath.Join(base, "node.exe"),
		} {
			if info, statErr := os.Stat(candidate); statErr == nil && !info.IsDir() {
				return candidate, true
			}
		}
	}
	path, err := exec.LookPath("node")
	if err != nil {
		return "", false
	}
	return path, true
}