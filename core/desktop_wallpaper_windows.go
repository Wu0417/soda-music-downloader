//go:build windows

package core

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"
)

var (
	wallpaperUser32          = syscall.NewLazyDLL("user32.dll")
	procSystemParametersInfo = wallpaperUser32.NewProc("SystemParametersInfoW")
	procGetSysColor          = wallpaperUser32.NewProc("GetSysColor")
)

const (
	spiGetDeskWallpaper = 0x0073
	colorDesktop        = 1
)

// CaptureDesktopBackground 读取当前桌面壁纸，落盘成应用背景图并返回文件名。
// 桌面是纯色（没有壁纸文件）时，按桌面颜色生成一张纯色图，
// 这样「跟随桌面」在任何桌面配置下都能出图。
func CaptureDesktopBackground() (string, error) {
	buf := make([]uint16, 32768)
	_, _, _ = procSystemParametersInfo.Call(
		spiGetDeskWallpaper,
		uintptr(len(buf)),
		uintptr(unsafe.Pointer(&buf[0])),
		0,
	)
	path := strings.TrimSpace(syscall.UTF16ToString(buf))
	if path != "" {
		if file, err := os.Open(path); err == nil {
			defer file.Close()
			ext := strings.ToLower(filepath.Ext(path))
			switch ext {
			case ".jpg", ".jpeg", ".png", ".bmp", ".gif", ".webp":
			default:
				// 系统缩放过的壁纸可能没有扩展名，按 JPEG 处理。
				ext = ".jpg"
			}
			if name, err := SaveAppBackground(file, ext); err == nil {
				return name, nil
			}
		}
	}

	// 兜底：纯色桌面。
	ref, _, _ := procGetSysColor.Call(colorDesktop) // COLORREF: 0x00BBGGRR
	c := color.RGBA{
		R: uint8(ref & 0xFF),
		G: uint8((ref >> 8) & 0xFF),
		B: uint8((ref >> 16) & 0xFF),
		A: 0xFF,
	}
	img := image.NewRGBA(image.Rect(0, 0, 8, 8))
	for y := 0; y < 8; y++ {
		for x := 0; x < 8; x++ {
			img.Set(x, y, c)
		}
	}
	var encoded bytes.Buffer
	if err := png.Encode(&encoded, img); err != nil {
		return "", err
	}
	return SaveAppBackground(bytes.NewReader(encoded.Bytes()), ".png")
}