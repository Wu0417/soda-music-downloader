package core

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// 自定义背景图存放在配置库同级的 backgrounds/ 目录，
// 设置里只保存文件名（如 background-1a2b3c4d.jpg），避免把几 MB 的图片塞进设置 JSON。

const appBackgroundDirName = "backgrounds"

var appBackgroundNamePattern = regexp.MustCompile(`^background-[0-9a-f]{8,16}\.(jpg|jpeg|png|webp|bmp|gif)$`)

// AppBackgroundDir 返回背景图目录。
func AppBackgroundDir() string {
	return filepath.Join(filepath.Dir(configDBPath()), appBackgroundDirName)
}

// AppBackgroundPath 把设置里的文件名解析成绝对路径；名字非法时返回空串，防止路径穿越。
func AppBackgroundPath(name string) string {
	name = normalizeBackgroundImageName(name)
	if name == "" {
		return ""
	}
	return filepath.Join(AppBackgroundDir(), name)
}

func normalizeBackgroundImageName(name string) string {
	name = strings.ToLower(strings.TrimSpace(filepath.Base(strings.TrimSpace(name))))
	if name == "." || name == "" {
		return ""
	}
	if !appBackgroundNamePattern.MatchString(name) {
		return ""
	}
	return name
}

// NormalizeAppBackgroundName 供 web 层复用同一套文件名规则。
func NormalizeAppBackgroundName(name string) string {
	return normalizeBackgroundImageName(name)
}

// SaveAppBackground 把上传的图片落盘并返回文件名；写入前会清掉旧的背景图，避免目录里堆积。
func SaveAppBackground(r io.Reader, ext string) (string, error) {
	ext = strings.ToLower(strings.TrimSpace(ext))
	switch ext {
	case ".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif":
	default:
		return "", fmt.Errorf("不支持的图片格式：%s", ext)
	}
	dir := AppBackgroundDir()
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	tmp, err := os.CreateTemp(dir, "upload-*.tmp")
	if err != nil {
		return "", err
	}
	tmpPath := tmp.Name()
	hasher := sha256.New()
	if _, err := io.Copy(io.MultiWriter(tmp, hasher), r); err != nil {
		tmp.Close()
		os.Remove(tmpPath)
		return "", err
	}
	if err := tmp.Close(); err != nil {
		os.Remove(tmpPath)
		return "", err
	}
	sum := hex.EncodeToString(hasher.Sum(nil))[:12]
	name := fmt.Sprintf("background-%s%s", sum, ext)
	finalPath := filepath.Join(dir, name)
	if err := os.Rename(tmpPath, finalPath); err != nil {
		os.Remove(tmpPath)
		return "", err
	}
	removeOtherAppBackgrounds(name)
	return name, nil
}

// ClearAppBackground 删除所有已落盘的背景图。
func ClearAppBackground() error {
	entries, err := os.ReadDir(AppBackgroundDir())
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		name := entry.Name()
		if appBackgroundNamePattern.MatchString(name) || strings.HasPrefix(name, "upload-") {
			_ = os.Remove(filepath.Join(AppBackgroundDir(), name))
		}
	}
	return nil
}

func removeOtherAppBackgrounds(keep string) {
	entries, err := os.ReadDir(AppBackgroundDir())
	if err != nil {
		return
	}
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		name := entry.Name()
		if name == keep {
			continue
		}
		if appBackgroundNamePattern.MatchString(name) || strings.HasPrefix(name, "upload-") {
			_ = os.Remove(filepath.Join(AppBackgroundDir(), name))
		}
	}
}