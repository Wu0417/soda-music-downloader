//go:build windows

package core

import (
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

// 内置登录窗口用的 Cookie 读取：只读 Default 配置、缓存解密密钥，
// 登录窗口运行期间数据库被占用时才复制一份临时读取。

var profileKeyCache sync.Map // profileDir -> []byte

// ProfileCookieDBPath 返回 WebView2 用户目录里 Cookie 库的位置。
func ProfileCookieDBPath(profileDir string) string {
	return filepath.Join(profileDir, "Default", "Network", "Cookies")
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
	key, err := cachedChromiumKey(profileDir)
	if err != nil {
		return "", 0, err
	}

	profiles := chromiumProfiles(profileDir)
	if _, statErr := os.Stat(filepath.Join(profileDir, "Default")); statErr == nil {
		profiles = []string{"Default"}
	}

	rows := make([]rawBrowserCookie, 0, 256)
	for _, profile := range profiles {
		db := chromiumCookieDB(profileDir, profile)
		if db == "" {
			continue
		}
		part, queryErr := queryBrowserCookieRowsOrCopy(db)
		if queryErr != nil {
			continue
		}
		rows = append(rows, part...)
	}
	if len(rows) == 0 {
		return "", 0, nil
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
	rows, err := queryBrowserCookieRows(dbPath)
	if err == nil {
		return rows, nil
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
