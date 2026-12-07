package core

import (
	"net"
	"net/http"
	"os"
	"strings"
	"time"
)

// 全站共用的媒体连接池。换源探测、直链校验、分片下载都走同一条 keep-alive 连接，
// 避免每次请求重新做 DNS + TCP + TLS 握手（单次约 100~200ms）。
var (
	mediaTransport = &http.Transport{
		Proxy: http.ProxyFromEnvironment,
		DialContext: (&net.Dialer{
			Timeout:   8 * time.Second,
			KeepAlive: 30 * time.Second,
		}).DialContext,
		ForceAttemptHTTP2:     true,
		MaxIdleConns:          256,
		MaxIdleConnsPerHost:   24,
		MaxConnsPerHost:       0,
		IdleConnTimeout:       90 * time.Second,
		TLSHandshakeTimeout:   8 * time.Second,
		ExpectContinueTimeout: 1 * time.Second,
		// 音频是已压缩数据，再套一层 gzip 只增加 CPU 与延迟。
		DisableCompression: true,
	}

	// mediaClient 用于音频流与大文件分片，只受传输层超时约束。
	mediaClient = &http.Client{Transport: mediaTransport, Timeout: 5 * time.Minute}

	// probeClient 用于 1~128KB 的探测请求，超时要短。
	probeClient = &http.Client{Transport: mediaTransport, Timeout: 6 * time.Second}
)

// MediaHTTPClient 返回共享的媒体下载客户端。
func MediaHTTPClient() *http.Client { return mediaClient }

// ProbeHTTPClient 返回共享的短超时探测客户端。
func ProbeHTTPClient() *http.Client { return probeClient }
// PerfLogEnabled 打开后会把每一首歌的直链解析、下载耗时打到日志里，便于定位瓶颈。
func PerfLogEnabled() bool {
	value := strings.ToLower(strings.TrimSpace(os.Getenv("MUSICDL_PERF")))
	return value == "1" || value == "true" || value == "on"
}