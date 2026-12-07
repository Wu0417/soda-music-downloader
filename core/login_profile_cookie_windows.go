//go:build windows

package core

import (
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// 内置登录窗口用的 Cookie 读取：只读 Default 配置、缓存解密密钥，
// 登录窗口运行期间数据库被占用时才复制一份临时读取。

var profileKeyCache sync.Map // profileDir -> []byte

// webviewProfileRoot 返回真正存放 Chromium 配置的目录。
// WebView2 会在 DataPath 下再套一层 EBWebView，Cookie 库在 EBWebView\Default\Network\Cookies。
func webviewProfileRoot(dir string) string {
	if info, err := os.Stat(filepath.Join(dir, "EBWebView")); err == nil && info.IsDir() {
		return filepath.Join(dir, "EBWebView")
	}
	return dir
}

// ProfileCookieDBPath 返回 WebView2 用户目录里 Cookie 库的位置。
func ProfileCookieDBPath(profileDir string) string {
	return filepath.Join(webviewProfileRoot(profileDir), "Default", "Network", "Cookies")
}

func cachedChromiumKey(dir string) ([]byte, error) {
	if cached, ok := profileKeyCache.Load(dir); ok {
		return cached.([]byte), nil
	}
	key, err := chromiumKey(dir)
	if err != nil {
		return nil, err
	}
	profileKeyCache.Store(dir, key)
	return key, nil
}

// ReadCookieHeaderFromProfile 读取指定 WebView2 数据目录里属于 domains 的 Cookie。
func ReadCookieHeaderFromProfile(profileDir string, domains []string) (string, int, error) {
	if strings.TrimSpace(profileDir) == "" || len(domains) == 0 {
		return "", 0, nil
	}
	root := webviewProfileRoot(profileDir)
	key, err := cachedChromiumKey(root)
	if err != nil {
		return "", 0, err
	}

	profiles := chromiumProfiles(root)
	if _, statErr := os.Stat(filepath.Join(root, "Default")); statErr == nil {
		profiles = []string{"Default"}
	}

	rows := make([]rawBrowserCookie, 0, 256)
	var lastErr error
	for _, profile := range profiles {
		db := chromiumCookieDB(root, profile)
		if db == "" {
			continue
		}
		part, queryErr := queryBrowserCookieRowsOrCopy(db)
		if queryErr != nil {
			lastErr = queryErr
			continue
		}
		rows = append(rows, part...)
	}
	if len(rows) == 0 {
		return "", 0, lastErr
	}

	seen := make(map[string]bool, len(rows))
	parts := make([]string, 0, len(rows))
	for _, row := range rows {
		if !hostMatches(row.Host, domains) {
			continue
		}
		name := strings.TrimSpace(row.Name)
		if name == "" || seen[name] {
			continue
		}
		value := row.Value
		if value == "" && len(row.Encrypted) > 0 {
			plain, decryptErr := decryptChromiumValue(key, row.Host, row.Encrypted)
			if decryptErr != nil {
				continue
			}
			value = plain
		}
		if strings.TrimSpace(value) == "" {
			continue
		}
		seen[name] = true
		parts = append(parts, name+"="+value)
	}
	if len(parts) == 0 {
		return "", 0, nil
	}
	return strings.Join(parts, "; "), len(parts), nil
}

func queryBrowserCookieRowsOrCopy(dbPath string) ([]rawBrowserCookie, error) {
	// 登录窗口开着时库一直被写，偶发的读取失败隔一会儿重试即可。
	var err error
	for attempt := 0; attempt < 3; attempt++ {
		var rows []rawBrowserCookie
		rows, err = queryBrowserCookieRows(dbPath)
		if err == nil {
			return rows, nil
		}
		time.Sleep(time.Duration(120*(attempt+1)) * time.Millisecond)
	}
	// 库被 WebView2 独占时，复制一份到临时目录再读，避免重试卡住轮询。
	temp := filepath.Join(os.TempDir(), "soda-cookies-"+filepath.Base(filepath.Dir(dbPath))+"-"+filepath.Base(dbPath))
	if copyErr := copyFileForCookieRead(dbPath, temp); copyErr != nil {
		return nil, err
	}
	defer func() { _ = os.Remove(temp) }()
	return queryBrowserCookieRows(temp)
}

func copyFileForCookieRead(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer func() { _ = in.Close() }()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	if _, err = io.Copy(out, in); err != nil {
		_ = out.Close()
		return err
	}
	return out.Close()
}
