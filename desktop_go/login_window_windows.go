//go:build windows

package main

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"time"
	"unsafe"

	"github.com/guohuiyuan/go-music-dl/core"
	"github.com/guohuiyuan/go-music-dl/internal/web"
	"github.com/jchv/go-webview2"
)

// 内置登录窗口。
//
// 针对「打开卡、操作卡」的优化：
//  1. 所有平台共用同一份 WebView2 数据目录，窗口只创建一次，之后复用（隐藏/显示），
//     第二次打开基本是瞬间的，不再等 WebView2 环境冷启动。
//  2. 不再每 2 秒查一次 Cookie 库，只在 Cookies 文件修改时间/大小变化时才读，
//     空闲时几乎不占 CPU 与磁盘。
//  3. 读取时只读 Default 配置并缓存解密密钥，避免重复读 Local State 和多次 DPAPI。
//  4. 登录成功、超时都只隐藏窗口不销毁，保证下次还是秒开。

var (
	loginMu  sync.Mutex
	loginWin *cookieLoginWindow
)

const loginIdleTimeout = 10 * time.Minute

type cookieLoginWindow struct {
	w    webview2.WebView
	hwnd uintptr

	mu       sync.Mutex
	stop     chan struct{}
	closed   bool
	creating bool
}

func loginWindowProfileDir() string {
	base := filepath.Dir(core.ConfigDBPath())
	return filepath.Join(base, "weblogin", "shared")
}

func openCookieLoginWindow(source string) error {
	source = strings.ToLower(strings.TrimSpace(source))
	loginURL, domains, loginNames, platformName, ok := core.PlatformLoginTarget(source)
	if !ok {
		return fmt.Errorf("该平台暂不支持内置登录窗口")
	}

	profileDir := loginWindowProfileDir()
	if err := os.MkdirAll(profileDir, 0o755); err != nil {
		return fmt.Errorf("创建登录数据目录失败：%v", err)
	}

	loginMu.Lock()
	existing := loginWin
	if existing != nil && !existing.closed && !existing.creating {
		loginMu.Unlock()
		existing.reuse(source, platformName, loginURL, domains, loginNames, profileDir)
		return nil
	}
	if existing != nil && existing.creating {
		loginMu.Unlock()
		return fmt.Errorf("登录窗口正在打开，稍等一下再点")
	}
	lw := &cookieLoginWindow{creating: true}
	loginWin = lw
	loginMu.Unlock()

	go lw.create(source, platformName, loginURL, domains, loginNames, profileDir)
	return nil
}

func (lw *cookieLoginWindow) create(source, platformName, loginURL string, domains, loginNames []string, profileDir string) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	w := webview2.NewWithOptions(webview2.WebViewOptions{
		DataPath:  profileDir,
		AutoFocus: true,
		WindowOptions: webview2.WindowOptions{
			Title:  "登录 " + platformName + "（登录后自动保存 Cookie）",
			Width:  1020,
			Height: 760,
			IconId: 2,
			Center: true,
		},
	})
	if w == nil {
		loginMu.Lock()
		lw.closed = true
		lw.creating = false
		if loginWin == lw {
			loginWin = nil
		}
		loginMu.Unlock()
		go showLoginMessage("内置登录窗口打开失败", "未检测到 WebView2 运行时，请先安装 Microsoft Edge WebView2 运行时。")
		return
	}

	lw.w = w
	lw.hwnd = uintptr(w.Window())
	loginMu.Lock()
	lw.creating = false
	loginMu.Unlock()

	lw.restartWatch(source, platformName, domains, loginNames, profileDir)
	web.MarkCookieLoginRunning(source, true)
	w.Navigate(loginURL)

	// Run 阻塞在当前线程；用户点右上角关闭后返回，标记已关闭，下次重新创建。
	w.Run()
	web.MarkCookieLoginRunning(source, false)
	loginMu.Lock()
	lw.closed = true
	if loginWin == lw {
		loginWin = nil
	}
	loginMu.Unlock()
}

func (lw *cookieLoginWindow) reuse(source, platformName, loginURL string, domains, loginNames []string, profileDir string) {
	lw.restartWatch(source, platformName, domains, loginNames, profileDir)
	web.MarkCookieLoginRunning(source, true)
	if lw.w == nil {
		return
	}
	title := "登录 " + platformName + "（登录后自动保存 Cookie）"
	lw.w.Dispatch(func() {
		lw.w.SetTitle(title)
		lw.w.Navigate(loginURL)
	})
	showWindow(lw.hwnd, 5) // SW_SHOW
	setForegroundWindow(lw.hwnd)
}

func (lw *cookieLoginWindow) stopWatch() {
	lw.mu.Lock()
	if lw.stop != nil {
		close(lw.stop)
		lw.stop = nil
	}
	lw.mu.Unlock()
}

// restartWatch 只监听 Cookies 文件变化，没变化就什么都不做。
func (lw *cookieLoginWindow) restartWatch(source, platformName string, domains, loginNames []string, profileDir string) {
	lw.stopWatch()
	stop := make(chan struct{})
	lw.mu.Lock()
	lw.stop = stop
	lw.mu.Unlock()

	dbPath := core.ProfileCookieDBPath(profileDir)
	go func() {
		var lastMod time.Time
		var lastSize int64
		deadline := time.Now().Add(loginIdleTimeout)
		ticker := time.NewTicker(1500 * time.Millisecond)
		defer ticker.Stop()
		for {
			select {
			case <-stop:
				return
			case <-ticker.C:
			}
			if time.Now().After(deadline) {
				lw.hide()
				return
			}
			info, err := os.Stat(dbPath)
			if err != nil {
				// 数据库还没落盘，保持安静，不反复读库。
				continue
			}
			if info.ModTime().Equal(lastMod) && info.Size() == lastSize {
				continue
			}
			lastMod = info.ModTime()
			lastSize = info.Size()

			header, count, err := core.ReadCookieHeaderFromProfile(profileDir, domains)
			if err != nil || count == 0 {
				continue
			}
			if len(loginNames) > 0 && !core.CookieHeaderHasLogin(header, loginNames) {
				continue
			}
			if err := core.SavePlatformCookie(source, header); err != nil {
				continue
			}
			web.MarkCookieLoginCaptured(source)
			lw.close()
			return
		}
	}()
}

func (lw *cookieLoginWindow) hide() {
	hideWindow(lw.hwnd)
}

// close 立即隐藏窗口，随后销毁 WebView2 实例，做到登录完就真正关掉。
func (lw *cookieLoginWindow) close() {
	lw.hide()
	w := lw.w
	if w == nil {
		return
	}
	go func() {
		time.Sleep(400 * time.Millisecond)
		w.Dispatch(func() { w.Destroy() })
	}()
}

func showWindow(hwnd uintptr, cmd int32) {
	if hwnd == 0 {
		return
	}
	user32.NewProc("ShowWindow").Call(hwnd, uintptr(cmd))
}

func hideWindow(hwnd uintptr) {
	showWindow(hwnd, 0) // SW_HIDE
}

func setForegroundWindow(hwnd uintptr) {
	if hwnd == 0 {
		return
	}
	user32.NewProc("SetForegroundWindow").Call(hwnd)
}

var user32 = syscall.NewLazyDLL("user32.dll")

func showLoginMessage(title, text string) {
	titlePtr, _ := syscall.UTF16PtrFromString(title)
	textPtr, _ := syscall.UTF16PtrFromString(text)
	user32.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(textPtr)), uintptr(unsafe.Pointer(titlePtr)), 0x00000040)
}
