//go:build windows

package core

import "os/exec"

// hidePluginWindow 让插件进程不弹黑框。
func hidePluginWindow(cmd *exec.Cmd) {
	HideCommandWindow(cmd)
}