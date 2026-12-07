package core

import (
	"errors"
	"net"
	"os"
	"strings"
	"syscall"
)

// 下载失败原因归类：队列用它决定「要不要自动重试」以及给用户看的中文说明。
const (
	DownloadErrorNetwork   = "network"   // 网络中断、连接被重置、DNS 失败
	DownloadErrorTimeout   = "timeout"   // 请求超时
	DownloadErrorRate      = "rate"      // 上游限流
	DownloadErrorAuth      = "auth"      // 登录态失效 / 无权限
	DownloadErrorCopyright = "copyright" // 版权缺失或下架
	DownloadErrorNotFound  = "not_found" // 资源不存在
	DownloadErrorDisk      = "disk"      // 磁盘写入失败或空间不足
	DownloadErrorFFmpeg    = "ffmpeg"    // 外部工具缺失
	DownloadErrorUnknown   = "unknown"
)

var downloadErrorLabels = map[string]string{
	DownloadErrorNetwork:   "网络异常",
	DownloadErrorTimeout:   "请求超时",
	DownloadErrorRate:      "上游限流",
	DownloadErrorAuth:      "登录态失效",
	DownloadErrorCopyright: "版权缺失",
	DownloadErrorNotFound:  "资源不存在",
	DownloadErrorDisk:      "磁盘写入失败",
	DownloadErrorFFmpeg:    "缺少外部工具",
	DownloadErrorUnknown:   "未知错误",
}

// DownloadErrorLabel 返回给用户看的中文归类名。
func DownloadErrorLabel(kind string) string {
	if label, ok := downloadErrorLabels[kind]; ok {
		return label
	}
	return downloadErrorLabels[DownloadErrorUnknown]
}

// DownloadErrorRetryable 判断这类错误是否值得自动重试（指数退避）。
func DownloadErrorRetryable(kind string) bool {
	switch kind {
	case DownloadErrorNetwork, DownloadErrorTimeout, DownloadErrorRate, DownloadErrorUnknown:
		return true
	}
	return false
}

// DownloadErrorKind 把底层错误映射成归类。判定顺序从最具体到最笼统，
// 避免「timeout while reading copyright 接口」被误归成版权问题。
func DownloadErrorKind(err error) string {
	if err == nil {
		return ""
	}
	if errors.Is(err, os.ErrNotExist) {
		return DownloadErrorNotFound
	}
	var netErr net.Error
	if errors.As(err, &netErr) && netErr.Timeout() {
		return DownloadErrorTimeout
	}
	if errors.Is(err, os.ErrDeadlineExceeded) || errors.Is(err, syscall.ETIMEDOUT) {
		return DownloadErrorTimeout
	}
	if errors.Is(err, syscall.ENOSPC) || errors.Is(err, syscall.EACCES) || errors.Is(err, os.ErrPermission) {
		return DownloadErrorDisk
	}
	if errors.Is(err, syscall.ECONNRESET) || errors.Is(err, syscall.ECONNREFUSED) || errors.Is(err, syscall.EHOSTUNREACH) {
		return DownloadErrorNetwork
	}

	message := strings.ToLower(err.Error())
	switch {
	case strings.Contains(message, "timeout") || strings.Contains(message, "timed out") || strings.Contains(message, "超时"):
		return DownloadErrorTimeout
	case strings.Contains(message, "ffmpeg"):
		return DownloadErrorFFmpeg
	case strings.Contains(message, "no space") || strings.Contains(message, "not enough space") || strings.Contains(message, "磁盘空间"):
		return DownloadErrorDisk
	case strings.Contains(message, "429") || strings.Contains(message, "too many requests") || strings.Contains(message, "频繁"):
		return DownloadErrorRate
	case strings.Contains(message, "401") || strings.Contains(message, "403") || strings.Contains(message, "unauthorized") || strings.Contains(message, "forbidden"):
		return DownloadErrorAuth
	case strings.Contains(message, "版权") || strings.Contains(message, "copyright") || strings.Contains(message, "not available in your") || strings.Contains(message, "下架"):
		return DownloadErrorCopyright
	case strings.Contains(message, "404") || strings.Contains(message, "not found") || strings.Contains(message, "不存在"):
		return DownloadErrorNotFound
	case strings.Contains(message, "connection") || strings.Contains(message, "eof") ||
		strings.Contains(message, "no such host") || strings.Contains(message, "network") ||
		strings.Contains(message, "网络") || strings.Contains(message, "connection reset"):
		return DownloadErrorNetwork
	}
	return DownloadErrorUnknown
}
