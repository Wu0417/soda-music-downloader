//go:build windows

package web

import (
	"errors"
	"os"
	"runtime"
	"strings"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	modOle32   = windows.NewLazySystemDLL("ole32.dll")
	modShell32 = windows.NewLazySystemDLL("shell32.dll")
	modUser32  = windows.NewLazySystemDLL("user32.dll")

	procCoInitializeEx              = modOle32.NewProc("CoInitializeEx")
	procCoUninitialize              = modOle32.NewProc("CoUninitialize")
	procCoCreateInstance            = modOle32.NewProc("CoCreateInstance")
	procCoTaskMemFree               = modOle32.NewProc("CoTaskMemFree")
	procSHCreateItemFromParsingName = modShell32.NewProc("SHCreateItemFromParsingName")
	procGetForegroundWindow         = modUser32.NewProc("GetForegroundWindow")
)

type comGUID struct {
	Data1 uint32
	Data2 uint16
	Data3 uint16
	Data4 [8]byte
}

var (
	clsidFileOpenDialog = comGUID{0xDC1C5A9C, 0xE88A, 0x4DDE, [8]byte{0xA5, 0xA1, 0x60, 0xF8, 0x2A, 0x20, 0xAE, 0xF7}}
	iidFileOpenDialog   = comGUID{0xD57C7288, 0xD4AD, 0x4768, [8]byte{0xBE, 0x02, 0x9D, 0x96, 0x95, 0x32, 0xD9, 0x60}}
	iidShellItem        = comGUID{0x43826D1E, 0xE718, 0x42EE, [8]byte{0xBC, 0x55, 0xA1, 0xE2, 0x61, 0xC3, 0x7B, 0xFE}}
)

const (
	coinitApartmentThreaded = 0x2
	clsctxInprocServer      = 0x1

	// FOS_NOCHANGEDIR | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST
	fosPickFolderFlags = 0x8 | 0x20 | 0x40 | 0x800

	sigdnFileSysPath = 0x80058000

	// IFileOpenDialog vtable 索引（继承自 IUnknown/IModalWindow/IFileDialog）
	vtblRelease    = 2
	vtblShow       = 3
	vtblSetOptions = 9
	vtblSetFolder  = 12
	vtblSetTitle   = 17
	vtblGetResult  = 20

	// IShellItem::GetDisplayName
	vtblShellItemDisplayName = 5
)

// errPickDirectoryCancelled 之外的 HRESULT 取消码：HRESULT_FROM_WIN32(ERROR_CANCELLED)。
const hrCancelled = -2147023673

// comCall 按 vtable 索引调用 COM 方法，返回 HRESULT（以 uintptr 承载）。
func comCall(target unsafe.Pointer, index int, args ...uintptr) uintptr {
	vtbl := *(*unsafe.Pointer)(target)
	fn := *(*uintptr)(unsafe.Add(vtbl, uintptr(index)*unsafe.Sizeof(uintptr(0))))
	callArgs := make([]uintptr, 0, len(args)+1)
	callArgs = append(callArgs, uintptr(target))
	callArgs = append(callArgs, args...)
	result, _, _ := syscall.SyscallN(fn, callArgs...)
	return result
}

// pickDirectoryNative 调用 Windows 原生 IFileOpenDialog 选择文件夹。
// COM 的 STA 线程模型要求整个生命周期绑定同一 OS 线程，这里 LockOSThread。
func pickDirectoryNative(initial string) (string, error) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	hr, _, _ := procCoInitializeEx.Call(0, coinitApartmentThreaded)
	switch {
	case int32(hr) == 0:
		defer procCoUninitialize.Call()
	case int32(hr) == -2147417850: // RPC_E_CHANGED_MODE：本线程已是 MTA，继续使用即可
	default:
		return "", errors.New("初始化系统目录选择器失败")
	}

	var dialog unsafe.Pointer
	if hr, _, _ := procCoCreateInstance.Call(
		uintptr(unsafe.Pointer(&clsidFileOpenDialog)),
		0,
		clsctxInprocServer,
		uintptr(unsafe.Pointer(&iidFileOpenDialog)),
		uintptr(unsafe.Pointer(&dialog)),
	); int32(hr) < 0 || dialog == nil {
		return "", errors.New("无法创建系统目录选择窗口")
	}
	defer comCall(dialog, vtblRelease)

	comCall(dialog, vtblSetOptions, fosPickFolderFlags)

	if title, err := windows.UTF16PtrFromString("选择下载目录"); err == nil {
		comCall(dialog, vtblSetTitle, uintptr(unsafe.Pointer(title)))
	}
	applyInitialFolder(dialog, initial)

	owner, _, _ := procGetForegroundWindow.Call()
	hr = comCall(dialog, vtblShow, owner)
	if int32(hr) == hrCancelled {
		return "", errPickDirectoryCancelled
	}
	if int32(hr) < 0 {
		return "", errors.New("打开系统目录选择窗口失败")
	}

	var item unsafe.Pointer
	if hr := comCall(dialog, vtblGetResult, uintptr(unsafe.Pointer(&item))); int32(hr) < 0 || item == nil {
		return "", errors.New("未能获取所选目录")
	}
	defer comCall(item, vtblRelease)

	var raw *uint16
	if hr := comCall(item, vtblShellItemDisplayName, sigdnFileSysPath, uintptr(unsafe.Pointer(&raw))); int32(hr) < 0 || raw == nil {
		return "", errors.New("所选目录不可访问")
	}
	defer procCoTaskMemFree.Call(uintptr(unsafe.Pointer(raw)))

	path := strings.TrimSpace(windows.UTF16PtrToString(raw))
	if path == "" {
		return "", errPickDirectoryCancelled
	}
	return path, nil
}

// applyInitialFolder 让对话框从当前下载目录打开；失败不影响选目录。
func applyInitialFolder(dialog unsafe.Pointer, initial string) {
	initial = strings.TrimSpace(initial)
	if initial == "" {
		return
	}
	info, err := os.Stat(initial)
	if err != nil || !info.IsDir() {
		return
	}
	dirPtr, err := windows.UTF16PtrFromString(initial)
	if err != nil {
		return
	}
	var item unsafe.Pointer
	if hr, _, _ := procSHCreateItemFromParsingName.Call(
		uintptr(unsafe.Pointer(dirPtr)),
		0,
		uintptr(unsafe.Pointer(&iidShellItem)),
		uintptr(unsafe.Pointer(&item)),
	); int32(hr) < 0 || item == nil {
		return
	}
	defer comCall(item, vtblRelease)
	comCall(dialog, vtblSetFolder, uintptr(item))
}
