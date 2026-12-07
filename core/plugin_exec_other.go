//go:build !windows

package core

import "os/exec"

// hidePluginWindow 非 Windows 平台无需隐藏控制台。
func hidePluginWindow(cmd *exec.Cmd) {}