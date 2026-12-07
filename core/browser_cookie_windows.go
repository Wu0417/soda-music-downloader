//go:build windows

package core

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

// 从本机浏览器读取指定域名的 Cookie。
// Chromium 系（Chrome / Edge / Brave）的值是 v10 加密，用 Local State 里的
// DPAPI 保护密钥解密；Firefox 是明文库。

type browserCookieSet struct {
	Label     string
	Cookie    string
	Count     int
	ExpiresAt time.Time
}

type rawBrowserCookie struct {
	Host      string
	Name      string
	Value     string // 明文值
	Encrypted []byte // Chromium 加密值
	Expires   int64  // Chromium: 1601 起微秒；Firefox: Unix 秒
}

var (
	crypt32            = syscall.NewLazyDLL("crypt32.dll")
	cryptUnprotectData = crypt32.NewProc("CryptUnprotectData")

	sqlite3ColumnBlob = winsqlite3DLL.NewProc("sqlite3_column_blob")
)

type dataBlob struct {
	Size uint32
	Data *byte
}

// readBrowserCookies 汇总所有浏览器里命中的 Cookie。
func readBrowserCookies(domains []string) (*browserCookieSet, error) {
	if len(domains) == 0 {
		return nil, nil
	}

	type snapshot struct {
		label   string
		cookies []rawBrowserCookie
	}
	snaps := make([]snapshot, 0, 8)
	appBoundHits := 0

	for _, brand := range chromiumBrands() {
		key, err := chromiumKey(brand.base)
		if err != nil {
			continue
		}
		for _, profile := range chromiumProfiles(brand.base) {
			db := chromiumCookieDB(brand.base, profile)
			if db == "" {
				continue
			}
			rows, err := queryBrowserCookieRows(db)
			if err != nil || len(rows) == 0 {
				continue
			}
			decoded := make([]rawBrowserCookie, 0, len(rows))
			for _, row := range rows {
				if !hostMatches(row.Host, domains) {
					continue
				}
				if row.Value == "" && len(row.Encrypted) > 0 {
					plain, err := decryptChromiumValue(key, row.Host, row.Encrypted)
					if err != nil {
						if err == errAppBoundCookie {
							appBoundHits++
						}
						continue
					}
					row.Value = plain
				}
				if strings.TrimSpace(row.Value) == "" {
					continue
				}
				decoded = append(decoded, row)
			}
			if len(decoded) > 0 {
				snaps = append(snaps, snapshot{label: brand.name, cookies: decoded})
			}
		}
	}

	for _, profileDir := range firefoxProfiles() {
		db := filepath.Join(profileDir, "cookies.sqlite")
		if _, err := os.Stat(db); err != nil {
			continue
		}
		rows, err := queryBrowserCookieRows(db)
		if err != nil {
			continue
		}
		kept := make([]rawBrowserCookie, 0, len(rows))
		for _, row := range rows {
			if strings.TrimSpace(row.Value) == "" || !hostMatches(row.Host, domains) {
				continue
			}
			kept = append(kept, row)
		}
		if len(kept) > 0 {
			snaps = append(snaps, snapshot{label: "Firefox", cookies: kept})
		}
	}

	if len(snaps) == 0 {
		if appBoundHits > 0 {
			return nil, errAppBoundCookie
		}
		return nil, nil
	}

	// 取命中项最多的那个浏览器快照。
	best := snaps[0]
	for _, s := range snaps[1:] {
		if len(s.cookies) > len(best.cookies) {
			best = s
		}
	}

	parts := make([]string, 0, len(best.cookies))
	earliest := time.Time{}
	now := time.Now()
	for _, c := range best.cookies {
		if c.Expires > 0 {
			var exp time.Time
			if c.Expires > 100000000000 {
				// Chromium: 1601 年起的微秒数
				exp = time.Unix(c.Expires/1000000-11644473600, 0)
			} else {
				// Firefox: Unix 秒
				exp = time.Unix(c.Expires, 0)
			}
			if !exp.After(now) {
				continue
			}
			if earliest.IsZero() || exp.Before(earliest) {
				earliest = exp
			}
		}
		parts = append(parts, c.Name+"="+c.Value)
	}
	if len(parts) == 0 {
		return nil, nil
	}
	return &browserCookieSet{
		Label:     best.label,
		Cookie:    strings.Join(parts, "; "),
		Count:     len(parts),
		ExpiresAt: earliest,
	}, nil
}

func hostMatches(host string, domains []string) bool {
	h := strings.ToLower(strings.TrimPrefix(strings.TrimSpace(host), "."))
	for _, d := range domains {
		d = strings.ToLower(d)
		if h == d || strings.HasSuffix(h, "."+d) {
			return true
		}
	}
	return false
}

type chromiumBrand struct {
	name string
	base string
}

func chromiumBrands() []chromiumBrand {
	local := strings.TrimSpace(os.Getenv("LOCALAPPDATA"))
	if local == "" {
		return nil
	}
	list := []chromiumBrand{
		{name: "Chrome", base: filepath.Join(local, "Google", "Chrome", "User Data")},
		{name: "Edge", base: filepath.Join(local, "Microsoft", "Edge", "User Data")},
		{name: "Brave", base: filepath.Join(local, "BraveSoftware", "Brave-Browser", "User Data")},
		{name: "Chromium", base: filepath.Join(local, "Chromium", "User Data")},
	}
	out := make([]chromiumBrand, 0, len(list))
	for _, b := range list {
		if _, err := os.Stat(b.base); err == nil {
			out = append(out, b)
		}
	}
	return out
}

func chromiumProfiles(base string) []string {
	profiles := make([]string, 0, 8)
	if _, err := os.Stat(filepath.Join(base, "Default")); err == nil {
		profiles = append(profiles, "Default")
	}
	entries, err := os.ReadDir(base)
	if err != nil {
		return profiles
	}
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		name := entry.Name()
		if strings.HasPrefix(name, "Profile ") {
			profiles = append(profiles, name)
		}
	}
	return profiles
}

func chromiumCookieDB(base, profile string) string {
	candidates := []string{
		filepath.Join(base, profile, "Network", "Cookies"),
		filepath.Join(base, profile, "Cookies"),
	}
	for _, p := range candidates {
		if _, err := os.Stat(p); err == nil {
			return p
		}
	}
	return ""
}

// chromiumKey 从 Local State 取出被 DPAPI 保护的 AES 密钥。
func chromiumKey(base string) ([]byte, error) {
	raw, err := os.ReadFile(filepath.Join(base, "Local State"))
	if err != nil {
		return nil, err
	}
	var state struct {
		OSCrypt struct {
			EncryptedKey string `json:"encrypted_key"`
		} `json:"os_crypt"`
	}
	if err := json.Unmarshal(raw, &state); err != nil {
		return nil, err
	}
	if state.OSCrypt.EncryptedKey == "" {
		return nil, fmt.Errorf("Local State 里没有 os_crypt.encrypted_key")
	}
	blob, err := base64.StdEncoding.DecodeString(state.OSCrypt.EncryptedKey)
	if err != nil {
		return nil, err
	}
	if len(blob) > 5 && string(blob[:5]) == "DPAPI" {
		blob = blob[5:]
	}
	return dpapiUnprotect(blob)
}

func dpapiUnprotect(data []byte) ([]byte, error) {
	if len(data) == 0 {
		return nil, fmt.Errorf("空的 DPAPI 数据")
	}
	in := dataBlob{Size: uint32(len(data)), Data: &data[0]}
	var out dataBlob
	ret, _, err := cryptUnprotectData.Call(
		uintptr(unsafe.Pointer(&in)),
		0, 0, 0, 0,
		0,
		uintptr(unsafe.Pointer(&out)),
	)
	if ret == 0 {
		return nil, fmt.Errorf("DPAPI 解密失败: %v", err)
	}
	defer syscall.LocalFree(syscall.Handle(unsafe.Pointer(out.Data)))
	result := make([]byte, out.Size)
	copy(result, unsafe.Slice(out.Data, out.Size))
	return result, nil
}

// decryptChromiumValue 解 v10/v11 的 AES-256-GCM 值。
func decryptChromiumValue(key []byte, hostKey string, encrypted []byte) (string, error) {
	if len(encrypted) < 3+12+16 {
		return "", fmt.Errorf("加密数据过短")
	}
	prefix := string(encrypted[:3])
	if prefix == "v20" || prefix == "v21" || prefix == "v24" {
		// 新版 Chromium 的应用绑定加密，密钥只能由浏览器自身的高权限服务解开。
		return "", errAppBoundCookie
	}
	if prefix != "v10" && prefix != "v11" {
		// 老版本或未加密，直接当字符串用。
		return strings.TrimSpace(string(encrypted)), nil
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := encrypted[3:15]
	ciphertext := encrypted[15:]
	plain, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return "", err
	}
	// Chrome 130+ 在明文前拼了 32 字节的 host 摘要；不同版本算摘要的输入不完全一样，
	// 这里把常见写法都试一遍，都不匹配时按「前 32 字节不是可打印字符」兜底剥掉。
	if len(plain) > 32 {
		host := strings.ToLower(strings.TrimPrefix(hostKey, "."))
		candidates := [][]byte{
			hashHost(hostKey),
			hashHost(strings.ToLower(hostKey)),
			hashHost(host),
			hashHost("." + host),
		}
		stripped := false
		for _, want := range candidates {
			if equalBytes(plain[:32], want) {
				plain = plain[32:]
				stripped = true
				break
			}
		}
		if !stripped && !printableHead(plain[:32]) {
			plain = plain[32:]
		}
	}
	return string(plain), nil
}

func hashHost(host string) []byte {
	sum := sha256.Sum256([]byte(host))
	return sum[:]
}

// printableHead 判断前 32 字节是不是正常的可打印字符（Cookie 值基本都是 ASCII）。
func printableHead(head []byte) bool {
	for _, b := range head {
		if b < 0x20 || b > 0x7e {
			return false
		}
	}
	return true
}

func equalBytes(a, b []byte) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func firefoxProfiles() []string {
	appData := strings.TrimSpace(os.Getenv("APPDATA"))
	if appData == "" {
		return nil
	}
	root := filepath.Join(appData, "Mozilla", "Firefox", "Profiles")
	entries, err := os.ReadDir(root)
	if err != nil {
		return nil
	}
	out := make([]string, 0, len(entries))
	for _, entry := range entries {
		if entry.IsDir() {
			out = append(out, filepath.Join(root, entry.Name()))
		}
	}
	return out
}

// queryBrowserCookieRows 复制库文件后用系统 sqlite 只读查询。
func queryBrowserCookieRows(dbPath string) ([]rawBrowserCookie, error) {
	tempDir, err := os.MkdirTemp("", "music-dl-browser-cookies-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(tempDir)

	local := filepath.Join(tempDir, "cookies.sqlite")
	if err := copyCookieFile(dbPath, local); err != nil {
		return nil, err
	}
	for _, suffix := range []string{"-wal", "-shm"} {
		_ = copyCookieFile(dbPath+suffix, local+suffix)
	}
	return queryRawCookies(local)
}

func queryRawCookies(dbPath string) ([]rawBrowserCookie, error) {
	if err := winsqlite3DLL.Load(); err != nil {
		return nil, err
	}
	pathPtr, err := syscall.BytePtrFromString(dbPath)
	if err != nil {
		return nil, err
	}
	var db uintptr
	if rc, _, _ := sqlite3Open.Call(
		uintptr(unsafe.Pointer(pathPtr)),
		uintptr(unsafe.Pointer(&db)),
		uintptr(sqliteOpenReadOnly),
		0,
	); rc != sqliteOK {
		if db != 0 {
			sqlite3Shutdown.Call(db)
		}
		return nil, fmt.Errorf("打开 Cookie 库失败（sqlite code %d）", int32(rc))
	}
	defer sqlite3Shutdown.Call(db)

	// Chromium 用 host_key/value/encrypted_value/expires_utc；
	// Firefox 用 host/value/expiry，没有 encrypted_value 列，这里做兼容处理。
	queries := []string{
		`SELECT host_key, name, value, encrypted_value, expires_utc FROM cookies`,
		`SELECT host, name, value, '' AS encrypted_value, expiry FROM moz_cookies`,
	}
	var lastErr error
	for _, query := range queries {
		rows, err := runCookieQuery(db, query)
		if err == nil {
			return rows, nil
		}
		lastErr = err
	}
	return nil, lastErr
}

func runCookieQuery(db uintptr, query string) ([]rawBrowserCookie, error) {
	queryPtr, err := syscall.BytePtrFromString(query)
	if err != nil {
		return nil, err
	}
	var stmt uintptr
	if rc, _, _ := sqlite3Prepare.Call(
		db,
		uintptr(unsafe.Pointer(queryPtr)),
		uintptr(^uintptr(0)),
		uintptr(unsafe.Pointer(&stmt)),
		0,
	); rc != sqliteOK {
		if stmt != 0 {
			sqlite3Finalize.Call(stmt)
		}
		return nil, fmt.Errorf("准备查询失败（sqlite code %d）", int32(rc))
	}
	defer sqlite3Finalize.Call(stmt)

	rows := make([]rawBrowserCookie, 0, 64)
	for {
		rc, _, _ := sqlite3Step.Call(stmt)
		switch int32(rc) {
		case sqliteRow:
			hostPtr, _, _ := sqlite3ColumnText.Call(stmt, 0)
			hostSize, _, _ := sqlite3ColumnSize.Call(stmt, 0)
			namePtr, _, _ := sqlite3ColumnText.Call(stmt, 1)
			nameSize, _, _ := sqlite3ColumnSize.Call(stmt, 1)
			valuePtr, _, _ := sqlite3ColumnText.Call(stmt, 2)
			valueSize, _, _ := sqlite3ColumnSize.Call(stmt, 2)
			blobPtr, _, _ := sqlite3ColumnBlob.Call(stmt, 3)
			blobSize, _, _ := sqlite3ColumnSize.Call(stmt, 3)
			expires, _, _ := sqlite3ColumnI64.Call(stmt, 4)

			row := rawBrowserCookie{
				Host:    sqliteBytesToString(hostPtr, hostSize),
				Name:    sqliteBytesToString(namePtr, nameSize),
				Value:   sqliteBytesToString(valuePtr, valueSize),
				Expires: int64(expires),
			}
			if blobPtr != 0 && int32(blobSize) > 0 {
				row.Encrypted = sqliteBytesToSlice(blobPtr, blobSize)
			}
			rows = append(rows, row)
		case sqliteDone:
			return rows, nil
		default:
			return rows, fmt.Errorf("查询 Cookie 失败（sqlite code %d）", int32(rc))
		}
	}
}

func sqliteBytesToSlice(ptr, size uintptr) []byte {
	if ptr == 0 || int32(size) <= 0 {
		return nil
	}
	n := int(int32(size))
	buf := make([]byte, n)
	for i := 0; i < n; i++ {
		buf[i] = *(*byte)(unsafe.Pointer(ptr + uintptr(i)))
	}
	return buf
}
