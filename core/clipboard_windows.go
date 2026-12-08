//go:build windows

package core

import (
	"errors"
	"syscall"
	"time"
	"unicode/utf16"
	"unsafe"
)

// Windows 剪贴板读取：只用 user32/kernel32 的原生接口，不引第三方依赖。

var (
	user32                     = syscall.NewLazyDLL("user32.dll")
	kernel32                   = syscall.NewLazyDLL("kernel32.dll")
	procOpenClipboard          = user32.NewProc("OpenClipboard")
	procCloseClipboard         = user32.NewProc("CloseClipboard")
	procIsClipboardFormatAvail = user32.NewProc("IsClipboardFormatAvailable")
	procGetClipboardData       = user32.NewProc("GetClipboardData")
	procGlobalLock             = kernel32.NewProc("GlobalLock")
	procGlobalUnlock           = kernel32.NewProc("GlobalUnlock")
)

const cfUnicodeText = 13

// ReadClipboardText 读取剪贴板里的文本（UTF-16 → UTF-8）。
func ReadClipboardText() (string, error) {
	if ok, _, _ := procIsClipboardFormatAvail.Call(cfUnicodeText); ok == 0 {
		return "", errors.New("剪贴板里没有文本")
	}
	opened := false
	// 剪贴板可能被别的程序短暂占用，重试几次再放弃。
	for i := 0; i < 5; i++ {
		if ok, _, _ := procOpenClipboard.Call(0); ok != 0 {
			opened = true
			break
		}
		time.Sleep(30 * time.Millisecond)
	}
	if !opened {
		return "", errors.New("剪贴板被其他程序占用")
	}
	defer procCloseClipboard.Call()

	handle, _, _ := procGetClipboardData.Call(cfUnicodeText)
	if handle == 0 {
		return "", errors.New("剪贴板里没有文本")
	}
	ptr, _, _ := procGlobalLock.Call(handle)
	if ptr == 0 {
		return "", errors.New("读取剪贴板失败")
	}
	defer procGlobalUnlock.Call(handle)

	// 找 UTF-16 的结束符，顺手做个上限，避免异常数据把内存读穿。
	head := (*uint16)(unsafe.Pointer(ptr))
	length := 0
	for length < 1<<20 {
		if *(*uint16)(unsafe.Add(unsafe.Pointer(head), length*2)) == 0 {
			break
		}
		length++
	}
	buf := unsafe.Slice(head, length)
	return string(utf16.Decode(buf)), nil
}
