//go:build windows

package main

import (
	"sync"
	"syscall"

	"github.com/guohuiyuan/go-music-dl/core"
	"github.com/guohuiyuan/go-music-dl/internal/web"
	"github.com/jchv/go-webview2"
)

// 「外观与窗口」里的桌面能力：窗口透明度。
type windowAppearance struct {
	mu   sync.Mutex
	hwnd uintptr
}

var desktopWindow = &windowAppearance{}

var (
	appearanceUser32 = syscall.NewLazyDLL("user32.dll")

	procGetWindowLongPtrW     = appearanceUser32.NewProc("GetWindowLongPtrW")
	procSetWindowLongPtrW     = appearanceUser32.NewProc("SetWindowLongPtrW")
	procSetLayeredWindowAttrs = appearanceUser32.NewProc("SetLayeredWindowAttributes")
)

const (
	gwlExStylePtr = ^uintptr(19) // GWL_EXSTYLE = -20，用补码写法避免常量溢出
	wsExLayered   = 0x00080000
	lwaAlpha      = 0x00000002
)

func installWindowAppearance(w webview2.WebView, settings core.WebSettings) func() {
	desktopWindow.mu.Lock()
	desktopWindow.hwnd = uintptr(w.Window())
	desktopWindow.mu.Unlock()

	desktopWindow.applyOpacity(settings.WindowOpacity)
	web.SetDesktopWindowStyle(func(percent int) {
		desktopWindow.applyOpacity(percent)
	})

	return func() {
		web.SetDesktopWindowStyle(nil)
	}
}

// applySettings 在保存设置后调用，透明度即时生效。
func (a *windowAppearance) applySettings(settings core.WebSettings) {
	a.applyOpacity(settings.WindowOpacity)
}

func (a *windowAppearance) applyOpacity(percent int) {
	a.mu.Lock()
	hwnd := a.hwnd
	a.mu.Unlock()
	if hwnd == 0 {
		return
	}
	if percent <= 0 || percent > 100 {
		percent = 100
	}
	exStyle, _, _ := procGetWindowLongPtrW.Call(hwnd, gwlExStylePtr)
	if uint32(exStyle)&wsExLayered == 0 {
		_, _, _ = procSetWindowLongPtrW.Call(hwnd, gwlExStylePtr, exStyle|wsExLayered)
	}
	alpha := uintptr(percent * 255 / 100)
	_, _, _ = procSetLayeredWindowAttrs.Call(hwnd, 0, alpha, lwaAlpha)
}
