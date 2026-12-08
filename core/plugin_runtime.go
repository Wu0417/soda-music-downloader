package core

import (
	"io"
	"os"
	"path/filepath"
)

// ensurePluginRuntimes 让「解压就能用」：发布包里 node.exe 只跟包带一份
// （runtime/node.exe），程序启动时按需把它硬链接（不支持时退回复制）到每个
// 缺少 node.exe 的插件目录。这样用户直接双击主程序也能跑通，
// 不必先执行启动脚本，几个插件目录也不会各自囤一份 80MB 的运行时。
func ensurePluginRuntimes(pluginRoot string) {
	runtimePath := filepath.Join(filepath.Dir(pluginRoot), "runtime", "node.exe")
	info, err := os.Stat(runtimePath)
	if err != nil || info.IsDir() {
		return
	}
	entries, err := os.ReadDir(pluginRoot)
	if err != nil {
		return
	}
	for _, item := range entries {
		if !item.IsDir() {
			continue
		}
		pluginDir := filepath.Join(pluginRoot, item.Name())
		manifest := filepath.Join(pluginDir, "plugin.json")
		if _, err := os.Stat(manifest); err != nil {
			continue
		}
		target := filepath.Join(pluginDir, "node.exe")
		if _, err := os.Stat(target); err == nil {
			continue
		}
		if err := os.Link(runtimePath, target); err == nil {
			continue
		}
		_ = copyFileForPlugin(runtimePath, target)
	}
}

func copyFileForPlugin(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(dst, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		os.Remove(dst)
		return err
	}
	return out.Close()
}