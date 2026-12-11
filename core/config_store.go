package core

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/guohuiyuan/music-lib/model"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const (
	ConfigDBFile                    = "data/settings.db"
	DefaultWebDownloadDir           = "data/downloads"
	DefaultDownloadFilenameTemplate = "{artist} - {name}"
	DefaultWebAuthUsername          = "admin"
	DefaultWebPageSize              = 50
	DefaultCLIPageSize              = 20
	DefaultWebConcurrency           = 3
	DefaultDownloadTipDuration      = 8
	DefaultShortcutPlayPause        = "Space"
	DefaultLyricFontFamily          = "system"
	DefaultLyricFontSize            = 24
	DefaultThemeMode                = "light"
	DefaultThemePack                = "default"
	DefaultAccentColor              = "#007AFF"
	DefaultLyricHighlightColor      = "#007AFF"
	DefaultUIScale                  = 100
	DefaultBlurBehavior             = "none"
	DefaultWindowOpacity            = 100
	DefaultLyricBarOffset           = 96
	DefaultLyricOffsetX             = 50
	DefaultLyricOpacity             = 88
	DefaultLyricBarAlign            = "center"
	DefaultAppBackgroundOpacity      = 55
	DefaultAudioQuality             = "high"
	DefaultUpdateRepoURL            = "https://github.com/Wu0417/soda-music-downloader"
	legacyUpstreamRepoURL           = "https://github.com/guohuiyuan/go-music-dl"
	DefaultGithubProxyURL           = "https://edgeone.gh-proxy.com"
	webSettingsKey                  = "web_settings"
	webAuthSettingsKey              = "web_auth_settings"
)

var ErrInvalidWebSettings = errors.New("invalid web settings")

type configKV struct {
	Key       string    `gorm:"primaryKey;size:128"`
	Value     string    `gorm:"type:text;not null"`
	UpdatedAt time.Time `gorm:"autoUpdateTime"`
}

type cookieEntry struct {
	Source    string    `gorm:"primaryKey;size:64"`
	Value     string    `gorm:"type:text;not null"`
	UpdatedAt time.Time `gorm:"autoUpdateTime"`
}

type WebSettings struct {
	EmbedDownload   bool `json:"embedDownload"`
	DownloadToLocal bool `json:"downloadToLocal"`
	// WebDAVDirectOnly 为新增开关（默认 false）：仅在已配置 WebDAV 时生效，
	// 开启后音频不落本地磁盘、只直传云端。老用户数据库中不存在该字段，
	// 反序列化后为 false，与旧行为（本地保存 + 同步上传）完全兼容。
	WebDAVDirectOnly         bool              `json:"webdavDirectOnly"`
	DownloadLyricsToLocal    bool              `json:"downloadLyricsToLocal"`
	DownloadDir              string            `json:"downloadDir"`
	DownloadFilenameTemplate string            `json:"downloadFilenameTemplate"`
	DownloadTipDuration      int               `json:"downloadTipDuration"`
	DefaultAudioQuality      string            `json:"defaultAudioQuality"`
	AudioQualityDefaults     map[string]string `json:"audioQualityDefaults,omitempty"`
	WebDAVEnabled            bool              `json:"webdavEnabled"`
	WebDAVURL                string            `json:"webdavUrl"`
	WebDAVUsername           string            `json:"webdavUsername"`
	WebDAVPassword           string            `json:"webdavPassword"`
	WebDAVDir                string            `json:"webdavDir"`
	DisableFloatingLyrics    bool              `json:"disableFloatingLyrics"`
	BluetoothLyric           bool              `json:"bluetoothLyric"`
	WebPageSize              int               `json:"webPageSize"`
	CliPageSize              int               `json:"cliPageSize"`
	DownloadConcurrency      int               `json:"downloadConcurrency"`
	AutoCheckUpdate          bool              `json:"autoCheckUpdate"`
	AutoSwitchInvalidSources bool              `json:"autoSwitchInvalidSources"`
	AutoCacheOnPlay          bool              `json:"autoCacheOnPlay"`
	FilterVersionKeywords    bool              `json:"filterVersionKeywords"`
	VersionFilterKeywords    string            `json:"versionFilterKeywords"`
	FilterShortTracks        bool              `json:"filterShortTracks"`
	NormalizeChineseVariants bool              `json:"normalizeChineseVariants"`
	UpdateRepoURL            string            `json:"updateRepoUrl"`
	GithubProxyEnabled       bool              `json:"githubProxyEnabled"`
	GithubProxyURL           string            `json:"githubProxyUrl"`
	SodaSignerURL            string            `json:"sodaSignerUrl"`
	SodaSignerToken          string            `json:"sodaSignerToken"`
	SodaClientDir            string            `json:"sodaClientDir"`
	VgChangeCover            bool              `json:"vgChangeCover"`
	VgChangeAudio            bool              `json:"vgChangeAudio"`
	VgChangeLyric            bool              `json:"vgChangeLyric"`
	VgExportVideo            bool              `json:"vgExportVideo"`
	ShortcutPlayPause        string            `json:"shortcutPlayPause"`
	ShortcutPrevious         string            `json:"shortcutPrevious"`
	ShortcutNext             string            `json:"shortcutNext"`
	ShortcutSeekBack         string            `json:"shortcutSeekBack"`
	ShortcutSeekForward      string            `json:"shortcutSeekForward"`
	LyricFontFamily          string            `json:"lyricFontFamily"`
	LyricFontSize            int               `json:"lyricFontSize"`
	ThemeMode                string            `json:"themeMode"`
	ThemePack                string            `json:"themePack"`
	AccentColor              string            `json:"accentColor"`
	LyricHighlightColor      string            `json:"lyricHighlightColor"`
	CloseToTray              bool              `json:"closeToTray"`
	AutoStart                bool              `json:"autoStart"`
	StartMinimized           bool              `json:"startMinimized"`
	LanControlEnabled        bool              `json:"lanControlEnabled"`
	NormalizePlaybackVolume  bool              `json:"normalizePlaybackVolume"`
	UIScale                  int               `json:"uiScale"`
	ShowToolbarLabels        bool              `json:"showToolbarLabels"`
	BlurBehavior             string            `json:"blurBehavior"`
	WindowOpacity            int               `json:"windowOpacity"`
	LyricBarOffset           int               `json:"lyricBarOffset"`
	LyricBarAlign            string            `json:"lyricBarAlign"`
	LyricOffsetX             int               `json:"lyricOffsetX"`
	LyricOpacity             int               `json:"lyricOpacity"`
	// 自定义背景：BackgroundImage 只存落盘后的文件名（backgrounds/ 目录），
	// BackgroundOpacity 是背景图不透明度百分比。
	BackgroundImage         string `json:"backgroundImage"`
	BackgroundOpacity       int    `json:"backgroundOpacity"`
	BackgroundFollowDesktop bool   `json:"backgroundFollowDesktop"`
}

type WebAuthSettings struct {
	Username      string `json:"username"`
	PasswordHash  string `json:"passwordHash"`
	SessionSecret string `json:"sessionSecret"`
}

var (
	configDB      *gorm.DB
	configInit    sync.Once
	configInitErr error

	// 设置项缓存：GetWebSettings 有 50 多处调用，其中包含「每首歌存盘一次」的热路径。
	// 之前每次都查库 + JSON 反序列化 + 字段规范化，批量下载时等于在主流程上串行插了几千次数据库往返。
	webSettingsCache     atomic.Pointer[WebSettings]
	webSettingsCacheAt   atomic.Int64
	webSettingsCachePath atomic.Pointer[string]
)

// webSettingsCacheTTL 决定缓存最长存活时间；超时后重新读库，
// 保证另一个进程（桌面版 / CLI 同时运行）改了设置也能在 2 秒内被看见。
const webSettingsCacheTTL = 2 * time.Second

func configDBPath() string {
	if path := strings.TrimSpace(os.Getenv("MUSIC_DL_CONFIG_DB")); path != "" {
		return path
	}
	return ConfigDBFile
}

// ConfigDBPath returns the canonical SQLite file used by the app.
func ConfigDBPath() string {
	return configDBPath()
}

// CloseConfigDB closes the shared settings database connection. Tests and
// graceful shutdown use this to release the SQLite file handle.
func CloseConfigDB() error {
	if configDB == nil {
		return nil
	}
	sqlDB, err := configDB.DB()
	if err != nil {
		return err
	}
	closeErr := sqlDB.Close()
	invalidateWebSettingsCache()
	configDB = nil
	configInitErr = nil
	configInit = sync.Once{}
	return closeErr
}

func legacyCookieFilePath() string {
	if path := strings.TrimSpace(os.Getenv("MUSIC_DL_COOKIE_FILE")); path != "" {
		return path
	}
	return CookieFile
}

func ensureConfigDB() error {
	configInit.Do(func() {
		dbPath := filepath.Clean(ConfigDBPath())
		if err := os.MkdirAll(filepath.Dir(dbPath), 0755); err != nil {
			configInitErr = err
			return
		}

		db, err := gorm.Open(sqlite.Open(SQLiteDSN(dbPath)), &gorm.Config{})
		if err != nil {
			configInitErr = err
			return
		}

		if err := db.AutoMigrate(&configKV{}, &cookieEntry{}, &DownloadRecord{}); err != nil {
			configInitErr = err
			return
		}

		configDB = db
		configInitErr = migrateLegacyCookies()
	})

	return configInitErr
}

func migrateLegacyCookies() error {
	legacyPath := filepath.Clean(legacyCookieFilePath())
	data, err := os.ReadFile(legacyPath)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}

	var legacy map[string]string
	if err := json.Unmarshal(data, &legacy); err != nil || len(legacy) == 0 {
		return nil
	}

	var count int64
	if err := configDB.Model(&cookieEntry{}).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	entries := make([]cookieEntry, 0, len(legacy))
	for source, value := range legacy {
		source = strings.TrimSpace(source)
		value = strings.TrimSpace(value)
		if source == "" || value == "" {
			continue
		}
		entries = append(entries, cookieEntry{Source: source, Value: value})
	}
	if len(entries) == 0 {
		return nil
	}

	return configDB.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "source"}},
		DoUpdates: clause.AssignmentColumns([]string{"value", "updated_at"}),
	}).Create(&entries).Error
}

func defaultWebSettings() WebSettings {
	return normalizeWebSettings(WebSettings{
		EmbedDownload:            true,
		DownloadToLocal:          false,
		WebDAVDirectOnly:         false,
		DownloadLyricsToLocal:    false,
		DownloadDir:              DefaultWebDownloadDir,
		DownloadFilenameTemplate: DefaultDownloadFilenameTemplate,
		DefaultAudioQuality:      DefaultAudioQuality,
		AudioQualityDefaults:     defaultAudioQualityDefaults(),
		DisableFloatingLyrics:    false,
		BluetoothLyric:           false,
		WebPageSize:              DefaultWebPageSize,
		CliPageSize:              DefaultCLIPageSize,
		DownloadConcurrency:      DefaultWebConcurrency,
		DownloadTipDuration:      DefaultDownloadTipDuration,
		AutoCheckUpdate:          true,
		AutoSwitchInvalidSources: true,
		AutoCacheOnPlay:          false,
		FilterVersionKeywords:    false,
		VersionFilterKeywords:    "Live, Remix, Demo",
		FilterShortTracks:        false,
		NormalizeChineseVariants: true,
		UpdateRepoURL:            DefaultUpdateRepoURL,
		GithubProxyEnabled:       false,
		GithubProxyURL:           DefaultGithubProxyURL,
		ShortcutPlayPause:        DefaultShortcutPlayPause,
		LyricFontFamily:          DefaultLyricFontFamily,
		LyricFontSize:            DefaultLyricFontSize,
		ThemeMode:                DefaultThemeMode,
		ThemePack:                DefaultThemePack,
		AccentColor:              DefaultAccentColor,
		LyricHighlightColor:      DefaultLyricHighlightColor,
		CloseToTray:              true,
		AutoStart:                false,
		StartMinimized:           false,
		LanControlEnabled:        false,
		NormalizePlaybackVolume:  false,
		UIScale:                  DefaultUIScale,
		ShowToolbarLabels:        false,
		BlurBehavior:             DefaultBlurBehavior,
		WindowOpacity:            DefaultWindowOpacity,
		LyricBarOffset:           DefaultLyricBarOffset,
		LyricOffsetX:             DefaultLyricOffsetX,
		LyricOpacity:             DefaultLyricOpacity,
		LyricBarAlign:            DefaultLyricBarAlign,
		BackgroundOpacity:        DefaultAppBackgroundOpacity,
		// 默认不配远程签名服务：soda 包会优先用本机官方客户端的 bdms.node 签名。
		SodaSignerURL:   "",
		SodaSignerToken: "",
	})
}

func defaultWebAuthSettings() WebAuthSettings {
	return WebAuthSettings{
		Username: DefaultWebAuthUsername,
	}
}

func normalizeWebSettings(settings WebSettings) WebSettings {
	settings.DownloadDir = strings.TrimSpace(settings.DownloadDir)
	if settings.DownloadDir == "" {
		settings.DownloadDir = DefaultWebDownloadDir
	}
	settings.DownloadFilenameTemplate = strings.TrimSpace(settings.DownloadFilenameTemplate)
	if settings.DownloadFilenameTemplate == "" {
		settings.DownloadFilenameTemplate = DefaultDownloadFilenameTemplate
	}
	settings.DefaultAudioQuality = normalizeDefaultAudioQuality(settings.DefaultAudioQuality)
	settings.AudioQualityDefaults = normalizeAudioQualityDefaults(settings.AudioQualityDefaults)
	settings.WebDAVURL = strings.TrimSpace(settings.WebDAVURL)
	settings.WebDAVUsername = strings.TrimSpace(settings.WebDAVUsername)
	settings.WebDAVDir = strings.Trim(strings.TrimSpace(settings.WebDAVDir), "/")
	if settings.WebDAVDir == "" {
		settings.WebDAVDir = DefaultWebDAVDir
	}
	if settings.WebPageSize <= 0 {
		settings.WebPageSize = DefaultWebPageSize
	}
	if settings.CliPageSize <= 0 {
		settings.CliPageSize = DefaultCLIPageSize
	}
	if settings.DownloadConcurrency <= 0 {
		settings.DownloadConcurrency = DefaultWebConcurrency
	}
	if settings.DownloadConcurrency > 5 {
		settings.DownloadConcurrency = 5
	}
	if settings.DownloadConcurrency < 1 {
		settings.DownloadConcurrency = 1
	}
	if settings.DownloadTipDuration <= 0 {
		settings.DownloadTipDuration = DefaultDownloadTipDuration
	}
	if settings.DownloadTipDuration > 60 {
		settings.DownloadTipDuration = 60
	}
	settings.VersionFilterKeywords = strings.TrimSpace(settings.VersionFilterKeywords)
	if settings.VersionFilterKeywords == "" {
		settings.VersionFilterKeywords = "Live, Remix, Demo"
	}
	if len([]rune(settings.VersionFilterKeywords)) > 240 {
		settings.VersionFilterKeywords = string([]rune(settings.VersionFilterKeywords)[:240])
	}
	settings.UpdateRepoURL = strings.TrimSpace(settings.UpdateRepoURL)
	// 历史配置里可能存着上游地址，统一纠正为本仓库，保证版本检测认的是自己的发布页。
	if settings.UpdateRepoURL == "" || settings.UpdateRepoURL == legacyUpstreamRepoURL {
		settings.UpdateRepoURL = DefaultUpdateRepoURL
	}
	settings.GithubProxyURL = strings.TrimSpace(settings.GithubProxyURL)
	if settings.GithubProxyURL == "" {
		settings.GithubProxyURL = DefaultGithubProxyURL
	}
	settings.SodaSignerURL = strings.TrimSpace(settings.SodaSignerURL)
	settings.SodaSignerToken = strings.TrimSpace(settings.SodaSignerToken)
	settings.SodaClientDir = normalizeSodaClientDir(settings.SodaClientDir)
	settings.ShortcutPlayPause = normalizeShortcutBinding(settings.ShortcutPlayPause)
	settings.ShortcutPrevious = normalizeShortcutBinding(settings.ShortcutPrevious)
	settings.ShortcutNext = normalizeShortcutBinding(settings.ShortcutNext)
	settings.ShortcutSeekBack = normalizeShortcutBinding(settings.ShortcutSeekBack)
	settings.ShortcutSeekForward = normalizeShortcutBinding(settings.ShortcutSeekForward)
	settings.LyricFontFamily = normalizeLyricFontFamily(settings.LyricFontFamily)
	if settings.LyricFontSize <= 0 {
		settings.LyricFontSize = DefaultLyricFontSize
	}
	if settings.LyricFontSize < 14 {
		settings.LyricFontSize = 14
	}
	if settings.LyricFontSize > 48 {
		settings.LyricFontSize = 48
	}
	settings.ThemeMode = normalizeThemeMode(settings.ThemeMode)
	settings.ThemePack = normalizeThemePack(settings.ThemePack)
	settings.AccentColor = normalizeAccentColor(settings.AccentColor, DefaultAccentColor)
	settings.LyricHighlightColor = normalizeWebColor(settings.LyricHighlightColor, DefaultLyricHighlightColor)
	settings.UIScale = normalizeUIScale(settings.UIScale)
	settings.BlurBehavior = normalizeBlurBehavior(settings.BlurBehavior)
	settings.WindowOpacity = normalizeWindowOpacity(settings.WindowOpacity)
	settings.LyricBarOffset = normalizeLyricBarOffset(settings.LyricBarOffset)
	// 1-100：歌词在播放器内的水平位置，50 为居中；0 视为未设置。
	if settings.LyricOffsetX < 1 {
		settings.LyricOffsetX = DefaultLyricOffsetX
	}
	if settings.LyricOffsetX > 100 {
		settings.LyricOffsetX = 100
	}
	if settings.LyricOpacity < 30 {
		settings.LyricOpacity = DefaultLyricOpacity
	}
	if settings.LyricOpacity > 100 {
		settings.LyricOpacity = 100
	}
	settings.LyricBarAlign = normalizeLyricBarAlign(settings.LyricBarAlign)
	settings.BackgroundImage = normalizeBackgroundImageName(settings.BackgroundImage)
	if settings.BackgroundOpacity <= 0 {
		settings.BackgroundOpacity = DefaultAppBackgroundOpacity
	}
	if settings.BackgroundOpacity < 10 {
		settings.BackgroundOpacity = 10
	}
	if settings.BackgroundOpacity > 100 {
		settings.BackgroundOpacity = 100
	}
	// 有背景图时，背景透明度同时决定窗口 alpha（越低越透出桌面），
	// 启动时按同一公式还原，保证重启后透视程度不变。
	if settings.BackgroundImage != "" {
		alpha := 45 + settings.BackgroundOpacity*55/100
		if alpha < 45 {
			alpha = 45
		}
		if alpha > 100 {
			alpha = 100
		}
		settings.WindowOpacity = alpha
	}
	settings.DownloadDir = normalizeWebDownloadDir(settings.DownloadDir)
	return settings
}

func normalizeLyricFontFamily(value string) string {
	value = strings.ToLower(strings.TrimSpace(value))
	switch value {
	case "sans", "serif", "yahei", "pingfang", "source-han", "lxgw":
		return value
	default:
		return DefaultLyricFontFamily
	}
}

// normalizeThemePack 只接受已随包发布的主题包，未知值回落到默认配色。
func normalizeThemePack(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "nord", "catppuccin-mocha":
		return strings.ToLower(strings.TrimSpace(value))
	default:
		return DefaultThemePack
	}
}

func normalizeThemeMode(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "light", "dark", "system":
		return strings.ToLower(strings.TrimSpace(value))
	default:
		return DefaultThemeMode
	}
}

// normalizeUIScale keeps the zoom factor inside a small, readable set.
func normalizeUIScale(value int) int {
	switch value {
	case 90, 100, 110, 125, 150:
		return value
	default:
		return DefaultUIScale
	}
}

// normalizeBlurBehavior maps the blur action to none / pause.
func normalizeBlurBehavior(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "pause":
		return strings.ToLower(strings.TrimSpace(value))
	default:
		return DefaultBlurBehavior
	}
}

func normalizeWindowOpacity(value int) int {
	if value <= 0 {
		return DefaultWindowOpacity
	}
	if value < 60 {
		return 60
	}
	if value > 100 {
		return 100
	}
	return value
}

// normalizeLyricBarOffset 保证悬浮歌词与播放器之间的高度在可用范围内。
func normalizeLyricBarOffset(value int) int {
	if value <= 0 {
		return DefaultLyricBarOffset
	}
	if value > 200 {
		return 200
	}
	return value
}

// normalizeLyricBarAlign 只接受 center / left / right。
func normalizeLyricBarAlign(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "left", "right":
		return strings.ToLower(strings.TrimSpace(value))
	default:
		return DefaultLyricBarAlign
	}
}

// normalizeAccentColor 在合法色值基础上排除过亮/过暗的主色：
// 主色会用作选中态底色并配白字，接近白色时会出现白底白字看不清。
func normalizeAccentColor(value, fallback string) string {
	normalized := normalizeWebColor(value, fallback)
	r, g, b, ok := parseHexColor(normalized)
	if !ok {
		return fallback
	}
	toLinear := func(v float64) float64 {
		if v <= 0.03928 {
			return v / 12.92
		}
		return math.Pow((v+0.055)/1.055, 2.4)
	}
	lum := 0.2126*toLinear(r) + 0.7152*toLinear(g) + 0.0722*toLinear(b)
	if lum > 0.72 || lum < 0.015 {
		return fallback
	}
	return normalized
}

func parseHexColor(value string) (float64, float64, float64, bool) {
	if len(value) != 7 || value[0] != '#' {
		return 0, 0, 0, false
	}
	var out [3]float64
	for i := 0; i < 3; i++ {
		var v int
		if _, err := fmt.Sscanf(value[1+i*2:3+i*2], "%02x", &v); err != nil {
			return 0, 0, 0, false
		}
		out[i] = float64(v) / 255
	}
	return out[0], out[1], out[2], true
}

func normalizeWebColor(value, fallback string) string {
	value = strings.ToLower(strings.TrimSpace(value))
	if len(value) == 7 && value[0] == '#' {
		valid := true
		for _, char := range value[1:] {
			if (char < '0' || char > '9') && (char < 'a' || char > 'f') {
				valid = false
				break
			}
		}
		if valid {
			return value
		}
	}
	return fallback
}

func normalizeShortcutBinding(binding string) string {
	binding = strings.TrimSpace(binding)
	if binding == "" {
		return ""
	}

	modifiers := map[string]bool{}
	key := ""
	for _, part := range strings.Split(binding, "+") {
		part = strings.TrimSpace(part)
		if part == "" {
			return ""
		}

		switch strings.ToLower(part) {
		case "ctrl", "control":
			modifiers["Ctrl"] = true
		case "alt", "option":
			modifiers["Alt"] = true
		case "shift":
			modifiers["Shift"] = true
		case "meta", "cmd", "command", "win", "super":
			modifiers["Meta"] = true
		default:
			if key != "" {
				return ""
			}
			key = normalizeShortcutKey(part)
			if key == "" {
				return ""
			}
		}
	}
	if key == "" {
		return ""
	}

	parts := make([]string, 0, 5)
	for _, modifier := range []string{"Ctrl", "Alt", "Shift", "Meta"} {
		if modifiers[modifier] {
			parts = append(parts, modifier)
		}
	}
	parts = append(parts, key)
	return strings.Join(parts, "+")
}

func normalizeShortcutKey(key string) string {
	key = strings.TrimSpace(key)
	if key == "" {
		return ""
	}

	switch strings.ToLower(key) {
	case "space", "spacebar":
		return "Space"
	case "esc", "escape":
		return "Escape"
	case "enter", "return":
		return "Enter"
	case "tab":
		return "Tab"
	case "backspace":
		return "Backspace"
	case "delete", "del":
		return "Delete"
	case "insert", "ins":
		return "Insert"
	case "home":
		return "Home"
	case "end":
		return "End"
	case "pageup", "pgup":
		return "PageUp"
	case "pagedown", "pgdn":
		return "PageDown"
	case "arrowleft", "left":
		return "ArrowLeft"
	case "arrowright", "right":
		return "ArrowRight"
	case "arrowup", "up":
		return "ArrowUp"
	case "arrowdown", "down":
		return "ArrowDown"
	case "mediaplaypause":
		return "MediaPlayPause"
	case "mediatracknext":
		return "MediaTrackNext"
	case "mediatrackprevious":
		return "MediaTrackPrevious"
	case "mediastop":
		return "MediaStop"
	}

	if len(key) == 4 && strings.EqualFold(key[:3], "key") {
		r := key[3]
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') {
			return strings.ToUpper(key[3:])
		}
	}
	if len(key) == 6 && strings.EqualFold(key[:5], "digit") {
		r := key[5]
		if r >= '0' && r <= '9' {
			return key[5:]
		}
	}
	if len(key) == 1 {
		return strings.ToUpper(key)
	}
	if len(key) <= 32 {
		return key
	}
	return ""
}

func validateWebSettings(settings WebSettings) error {
	shortcuts := []struct {
		name  string
		value string
	}{
		{"play/pause", settings.ShortcutPlayPause},
		{"previous track", settings.ShortcutPrevious},
		{"next track", settings.ShortcutNext},
		{"seek back", settings.ShortcutSeekBack},
		{"seek forward", settings.ShortcutSeekForward},
	}

	seen := map[string]string{}
	for _, shortcut := range shortcuts {
		if shortcut.value == "" {
			continue
		}
		parts := strings.Split(shortcut.value, "+")
		key := parts[len(parts)-1]
		if key == "PageUp" || key == "PageDown" {
			return fmt.Errorf("%w: %s is reserved for list pagination", ErrInvalidWebSettings, key)
		}
		if previous, exists := seen[shortcut.value]; exists {
			return fmt.Errorf("%w: shortcut %q is used by both %s and %s", ErrInvalidWebSettings, shortcut.value, previous, shortcut.name)
		}
		seen[shortcut.value] = shortcut.name
	}
	return nil
}

func normalizeDefaultAudioQuality(value string) string {
	if strings.TrimSpace(value) == "" {
		return DefaultAudioQuality
	}
	quality, ok := model.NormalizeAudioQuality(value)
	if !ok {
		return DefaultAudioQuality
	}
	if quality == model.AudioQualityAuto {
		return string(model.AudioQualityAuto)
	}
	return string(quality)
}

func defaultAudioQualityDefaults() map[string]string {
	return map[string]string{
		"qq":       DefaultAudioQuality,
		"netease":  DefaultAudioQuality,
		"kugou":    DefaultAudioQuality,
		"kuwo":     DefaultAudioQuality,
		"migu":     DefaultAudioQuality,
		"soda":     DefaultAudioQuality,
		"qianqian": DefaultAudioQuality,
		"apple":    string(model.AudioQualityPreview),
		"spotify":  string(model.AudioQualityPreview),
		"fivesing": DefaultAudioQuality,
		"jamendo":  DefaultAudioQuality,
		"joox":     DefaultAudioQuality,
		"bilibili": DefaultAudioQuality,
	}
}

func normalizeAudioQualityDefaults(values map[string]string) map[string]string {
	result := defaultAudioQualityDefaults()
	for source, value := range values {
		source = strings.ToLower(strings.TrimSpace(source))
		if source == "" {
			continue
		}
		quality, ok := model.NormalizeAudioQuality(value)
		if !ok {
			continue
		}
		result[source] = string(quality)
	}
	return result
}

// AudioQualityDefaultForSource returns the configured default for one source.
// It keeps the older single-value setting as a fallback for migrated configs.
func AudioQualityDefaultForSource(source string) string {
	source = strings.ToLower(strings.TrimSpace(source))
	settings := GetWebSettings()
	if quality, ok := settings.AudioQualityDefaults[source]; ok {
		if normalized, valid := model.NormalizeAudioQuality(quality); valid {
			return string(normalized)
		}
	}
	return normalizeDefaultAudioQuality(settings.DefaultAudioQuality)
}

func normalizeWebAuthSettings(settings WebAuthSettings) WebAuthSettings {
	settings.Username = strings.TrimSpace(settings.Username)
	if settings.Username == "" {
		settings.Username = DefaultWebAuthUsername
	}
	settings.PasswordHash = strings.TrimSpace(settings.PasswordHash)
	settings.SessionSecret = strings.TrimSpace(settings.SessionSecret)
	return settings
}

func normalizeWebDownloadDir(dir string) string {
	cleaned := filepath.Clean(dir)
	if filepath.IsAbs(cleaned) || strings.HasPrefix(cleaned, `\\`) {
		return cleaned
	}
	return filepath.ToSlash(cleaned)
}

func normalizeSodaClientDir(dir string) string {
	dir = strings.TrimSpace(dir)
	if len(dir) >= 2 {
		first, last := dir[0], dir[len(dir)-1]
		if (first == '"' && last == '"') || (first == '\'' && last == '\'') {
			dir = strings.TrimSpace(dir[1 : len(dir)-1])
		}
	}
	if dir == "" {
		return ""
	}
	return filepath.Clean(dir)
}

func GetWebSettings() WebSettings {
	if settings, ok := cachedWebSettings(); ok {
		return settings
	}
	settings := loadWebSettings()
	storeWebSettingsCache(settings)
	return settings
}

func cachedWebSettings() (WebSettings, bool) {
	cached := webSettingsCache.Load()
	if cached == nil {
		return WebSettings{}, false
	}
	// 缓存必须与当前数据库文件同源：切换配置库（测试 / 便携模式）时不能串用旧值。
	if path := webSettingsCachePath.Load(); path == nil || *path != filepath.Clean(configDBPath()) {
		return WebSettings{}, false
	}
	stamp := webSettingsCacheAt.Load()
	if stamp == 0 || time.Since(time.Unix(0, stamp)) > webSettingsCacheTTL {
		return WebSettings{}, false
	}
	return *cached, true
}

func storeWebSettingsCache(settings WebSettings) {
	cached := settings
	path := filepath.Clean(configDBPath())
	webSettingsCache.Store(&cached)
	webSettingsCachePath.Store(&path)
	webSettingsCacheAt.Store(time.Now().UnixNano())
}

func invalidateWebSettingsCache() {
	webSettingsCache.Store(nil)
	webSettingsCachePath.Store(nil)
	webSettingsCacheAt.Store(0)
}

func loadWebSettings() WebSettings {
	settings := defaultWebSettings()
	if err := ensureConfigDB(); err != nil {
		return settings
	}

	var row configKV
	if err := configDB.Where("key = ?", webSettingsKey).Limit(1).Find(&row).Error; err != nil {
		return settings
	}
	if row.Key == "" {
		return settings
	}

	if err := json.Unmarshal([]byte(row.Value), &settings); err != nil {
		return defaultWebSettings()
	}
	return normalizeWebSettings(settings)
}

func SaveWebSettings(settings WebSettings) error {
	if err := ensureConfigDB(); err != nil {
		return err
	}

	if strings.TrimSpace(settings.WebDAVPassword) == "" {
		settings.WebDAVPassword = GetWebSettings().WebDAVPassword
	}
	if strings.TrimSpace(settings.SodaSignerToken) == "" {
		settings.SodaSignerToken = GetWebSettings().SodaSignerToken
	}
	settings = normalizeWebSettings(settings)
	if err := validateWebSettings(settings); err != nil {
		return err
	}
	data, err := json.Marshal(settings)
	if err != nil {
		return err
	}

	err = configDB.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "key"}},
		DoUpdates: clause.AssignmentColumns([]string{"value", "updated_at"}),
	}).Create(&configKV{
		Key:   webSettingsKey,
		Value: string(data),
	}).Error
	if err != nil {
		// 写入失败时清掉缓存，避免继续返回「看起来已保存」的旧值。
		invalidateWebSettingsCache()
		return err
	}
	// 写入成功立刻刷新，紧接着的读取不会拿到旧设置。
	storeWebSettingsCache(settings)
	return nil
}

func GetWebAuthSettings() (WebAuthSettings, error) {
	settings := defaultWebAuthSettings()
	if err := ensureConfigDB(); err != nil {
		return settings, err
	}

	var row configKV
	if err := configDB.Where("key = ?", webAuthSettingsKey).Limit(1).Find(&row).Error; err != nil {
		return settings, err
	}
	if row.Key == "" {
		return settings, nil
	}

	if err := json.Unmarshal([]byte(row.Value), &settings); err != nil {
		return defaultWebAuthSettings(), err
	}
	return normalizeWebAuthSettings(settings), nil
}

func SaveWebAuthSettings(settings WebAuthSettings) error {
	if err := ensureConfigDB(); err != nil {
		return err
	}

	settings = normalizeWebAuthSettings(settings)
	data, err := json.Marshal(settings)
	if err != nil {
		return err
	}

	return configDB.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "key"}},
		DoUpdates: clause.AssignmentColumns([]string{"value", "updated_at"}),
	}).Create(&configKV{
		Key:   webAuthSettingsKey,
		Value: string(data),
	}).Error
}
