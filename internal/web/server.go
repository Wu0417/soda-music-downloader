package web

import (
	"context"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"io/fs"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/guohuiyuan/go-music-dl/core"
	"github.com/guohuiyuan/music-lib/model"
)

//go:embed templates/*
var templateFS embed.FS

// DefaultRoutePrefix is the web UI base path used when no base path is configured.
const DefaultRoutePrefix = "/music"

var RoutePrefix = DefaultRoutePrefix

type importCollectionMeta struct {
	Enabled     bool
	Name        string
	Description string
	Cover       string
	Creator     string
	TrackCount  int
	Source      string
	ExternalID  string
	Link        string
	ContentType string
	HoverText   string
}

func defaultSourcesForSearchType(searchType string) []string {
	switch searchType {
	case "playlist":
		return core.GetPlaylistSourceNames()
	case "album":
		return core.GetAlbumSourceNames()
	default:
		return core.GetDefaultSourceNames()
	}
}

func collectionLabelForSearchType(searchType string) string {
	if searchType == "album" {
		return "专辑"
	}
	return "歌单"
}

func collectionCreatorLabelForSearchType(searchType string) string {
	if searchType == "album" {
		return "歌手"
	}
	return "创建者"
}

func searchPlaceholderForType(searchType string) string {
	switch searchType {
	case "playlist":
		return "搜索歌单、创建者，或直接粘贴歌单链接"
	case "album":
		return "搜索专辑、歌手，或直接粘贴专辑链接"
	default:
		return "搜索歌曲、歌手，或直接粘贴分享链接"
	}
}

func corsMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		method := c.Request.Method
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "POST, GET, OPTIONS, PUT, DELETE, UPDATE")
		c.Header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization")
		c.Header("Access-Control-Expose-Headers", "Content-Length, Access-Control-Allow-Origin, Access-Control-Allow-Headers, Cache-Control, Content-Language, Content-Type")
		c.Header("Access-Control-Allow-Credentials", "true")
		if method == "OPTIONS" {
			c.AbortWithStatus(http.StatusNoContent)
		}
		c.Next()
	}
}

func setDownloadHeader(c *gin.Context, filename string) {
	filename = strings.ReplaceAll(strings.TrimSpace(filename), "\\", "/")
	if slash := strings.LastIndex(filename, "/"); slash >= 0 {
		filename = strings.TrimSpace(filename[slash+1:])
	}
	if filename == "" {
		filename = "download"
	}
	encoded := url.PathEscape(filename)
	fallback := asciiDownloadFilenameFallback(filename)
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=\"%s\"; filename*=UTF-8''%s", fallback, encoded))
}

func publicWebSettings() core.WebSettings {
	settings := core.GetWebSettings()
	settings.WebDAVPassword = ""
	// 签名服务 token 等同取流能力，不回显到页面（留空保存时保留旧值）。
	settings.SodaSignerToken = ""
	return settings
}

// webSettingsPayload 在公开设置上追加运行时状态（不落库）：本机签名器是否可用及局域网控制状态。
type webSettingsPayload struct {
	core.WebSettings
	SodaLocalSignerAvailable bool                                  `json:"sodaLocalSignerAvailable"`
	AudioQualityChoices      map[string][]model.AudioQualityOption `json:"audioQualityChoices"`
	AudioQualityOptions      map[string][]model.AudioQualityOption `json:"audioQualityOptions"`
	AudioQualityWarnings     map[string]string                     `json:"audioQualityWarnings,omitempty"`
	LanControl               LanControlInfo                        `json:"lanControl"`
	DesktopWindowHooks       bool                                  `json:"desktopWindowHooks"`
}

func publicWebSettingsPayload() webSettingsPayload {
	qualityChoices := core.GetAllAudioQualityChoices()
	qualityOptions, qualityWarnings := core.GetAllAudioQualityOptions()
	payload := webSettingsPayload{
		WebSettings:              publicWebSettings(),
		SodaLocalSignerAvailable: core.LocalSodaSignerAvailable(),
		AudioQualityChoices:      qualityChoices,
		AudioQualityOptions:      qualityOptions,
		AudioQualityWarnings:     qualityWarnings,
		LanControl:               CurrentLanControlInfo(),
		DesktopWindowHooks:       desktopWindowHooksReady(),
	}
	return payload
}

func asciiDownloadFilenameFallback(filename string) string {
	filename = strings.TrimSpace(filename)
	if filename == "" {
		return "download"
	}

	base := filename
	ext := ""
	if dot := strings.LastIndex(filename, "."); dot > 0 && dot < len(filename)-1 {
		candidateExt := filename[dot:]
		if candidateExt == asciiDownloadFilenamePart(candidateExt) {
			base = filename[:dot]
			ext = candidateExt
		}
	}

	fallback := strings.Trim(asciiDownloadFilenamePart(base), " .-_")
	if fallback == "" {
		fallback = "download"
	}
	return fallback + ext
}

func asciiDownloadFilenamePart(value string) string {
	var b strings.Builder
	for _, r := range value {
		switch {
		case r >= 'a' && r <= 'z':
			b.WriteRune(r)
		case r >= 'A' && r <= 'Z':
			b.WriteRune(r)
		case r >= '0' && r <= '9':
			b.WriteRune(r)
		case r == '.', r == '-', r == '_', r == ' ':
			b.WriteRune(r)
		}
	}
	return strings.TrimSpace(b.String())
}

func playlistExtraValue(playlist model.Playlist, key string) string {
	if playlist.Extra == nil {
		return ""
	}
	return strings.TrimSpace(playlist.Extra[key])
}

func importCollectionHoverText(contentType string) string {
	if contentType == collectionContentAlbum {
		return "导入到本地歌单列表，保存为外部导入专辑；仅保存元数据，不保存具体歌曲明细。"
	}
	return "导入到本地歌单列表，保存为外部导入歌单；仅保存元数据，不保存具体歌曲明细。"
}

func playlistDetailURL(root string, searchType string, playlist model.Playlist) string {
	if strings.TrimSpace(playlist.Source) == "local" {
		return fmt.Sprintf("%s/collection?id=%s", root, url.QueryEscape(playlist.ID))
	}
	if playlistExtraValue(playlist, "external_only") == "true" && strings.TrimSpace(playlist.Link) != "" {
		return playlist.Link
	}

	route := "playlist"
	contentType := collectionContentPlaylist
	if searchType == collectionContentAlbum {
		route = "album"
		contentType = collectionContentAlbum
	}

	values := url.Values{}
	values.Set("id", playlist.ID)
	values.Set("source", playlist.Source)
	if name := strings.TrimSpace(playlist.Name); name != "" {
		values.Set("name", name)
	}
	if description := strings.TrimSpace(playlist.Description); description != "" {
		values.Set("description", description)
	}
	if cover := strings.TrimSpace(playlist.Cover); cover != "" {
		values.Set("cover", cover)
	}
	if creator := strings.TrimSpace(playlist.Creator); creator != "" {
		values.Set("creator", creator)
	}
	if playlist.TrackCount > 0 {
		values.Set("track_count", strconv.Itoa(playlist.TrackCount))
	}
	link := strings.TrimSpace(playlist.Link)
	if link == "" {
		link = core.GetOriginalLink(playlist.Source, playlist.ID, contentType)
	}
	if link != "" {
		values.Set("link", link)
	}

	return fmt.Sprintf("%s/%s?%s", root, route, values.Encode())
}

func isDetailPagePath(requestPath string) bool {
	requestPath = strings.TrimRight(strings.TrimSpace(requestPath), "/")
	return strings.HasSuffix(requestPath, "/playlist") ||
		strings.HasSuffix(requestPath, "/album") ||
		strings.HasSuffix(requestPath, "/collection")
}

type cookieCaptureHint struct {
	LoginURL string
	Domain   string
	Hint     string
}

func cookieCaptureHints() map[string]cookieCaptureHint {
	return map[string]cookieCaptureHint{
		"netease": {
			LoginURL: "https://music.163.com",
			Domain:   "music.163.com",
			Hint:     "登录后打开任意歌曲或歌单页面，筛选同域请求。",
		},
		"qq": {
			LoginURL: "https://y.qq.com",
			Domain:   "u.y.qq.com",
			Hint:     "登录并播放一首歌后筛选该域请求；也可使用右侧 QQ / 微信扫码登录。",
		},
		"kugou": {
			LoginURL: "https://www.kugou.com",
			Domain:   "www.kugou.com",
			Hint:     "登录后打开任意歌单或播放页，筛选 /api/ 请求。",
		},
		"kuwo": {
			LoginURL: "https://www.kuwo.cn",
			Domain:   "www.kuwo.cn",
			Hint:     "登录并播放一首歌，筛选同域请求。",
		},
		"migu": {
			LoginURL: "https://music.migu.cn",
			Domain:   "music.migu.cn",
			Hint:     "登录并播放一首歌，筛选同域的音乐接口请求。",
		},
		"fivesing": {
			LoginURL: "https://5sing.kugou.com",
			Domain:   "5sing.kugou.com",
			Hint:     "登录后打开歌曲或歌单页面，筛选同域请求。",
		},
		"jamendo": {
			LoginURL: "https://www.jamendo.com",
			Domain:   "www.jamendo.com",
			Hint:     "普通试听通常不需要 Cookie；需要账号态时登录后筛选同域请求。",
		},
		"joox": {
			LoginURL: "https://www.joox.com",
			Domain:   "www.joox.com",
			Hint:     "登录并播放一首歌，筛选同域请求。",
		},
		"qianqian": {
			LoginURL: "https://music.taihe.com",
			Domain:   "music.taihe.com",
			Hint:     "登录并播放一首歌，筛选同域请求。",
		},
		"soda": {
			LoginURL: "https://www.qishui.com",
			Domain:   "api.qishui.com",
			Hint:     "登录并播放一首歌，筛选 api.qishui.com/luna/ 请求；扫码登录成功后也会自动保存 Cookie。",
		},
		"bilibili": {
			LoginURL: "https://www.bilibili.com",
			Domain:   "api.bilibili.com",
			Hint:     "登录并播放任意视频或音频，筛选该域请求；Cookie 中通常包含 SESSDATA。",
		},
		"spotify": {
			LoginURL: "https://open.spotify.com",
			Domain:   "api.spotify.com",
			Hint:     `No credentials are required for song, album, and playlist search, public link parsing, charts, or lyrics. Searches use Spotify's anonymous Web Player when no credentials are configured. Optional official JSON: {"client_id":"...","client_secret":"...","refresh_token":"...","market":"US"}; personal playlists still require OAuth. Full tracks remain DRM protected and only public previews can be played or downloaded.`,
		},
		"apple": {
			LoginURL: "https://music.apple.com",
			Domain:   "amp-api.music.apple.com",
			Hint:     "登录后播放一首歌并刷新页面，筛选该域请求；Cookie 中至少应包含 media-user-token。",
		},
	}
}

const shortPreviewFilterSeconds = 60

func splitVersionFilterKeywords(raw string) []string {
	seen := make(map[string]struct{})
	keywords := make([]string, 0)
	for _, value := range strings.FieldsFunc(raw, func(r rune) bool {
		switch r {
		case ',', '，', ';', '；', '\n', '\r':
			return true
		default:
			return false
		}
	}) {
		value = strings.ToLower(strings.TrimSpace(value))
		if value == "" {
			continue
		}
		if _, exists := seen[value]; exists {
			continue
		}
		seen[value] = struct{}{}
		keywords = append(keywords, value)
	}
	return keywords
}

func filterSongsForDisplay(songs []model.Song, settings core.WebSettings) []model.Song {
	if len(songs) == 0 {
		return songs
	}
	keywords := splitVersionFilterKeywords(settings.VersionFilterKeywords)
	if !settings.FilterVersionKeywords && !settings.FilterShortTracks {
		return songs
	}

	filtered := make([]model.Song, 0, len(songs))
	for _, song := range songs {
		if settings.FilterShortTracks && songIsPreview(song) {
			continue
		}
		if settings.FilterVersionKeywords && len(keywords) > 0 {
			name := strings.ToLower(song.Name)
			blocked := false
			for _, keyword := range keywords {
				if strings.Contains(name, keyword) {
					blocked = true
					break
				}
			}
			if blocked {
				continue
			}
		}
		filtered = append(filtered, song)
	}
	return filtered
}

// songIsPreview reports whether a song is only available as a preview. Some
// providers expose the full track duration while limiting playback to a
// VIP-gated sample, so duration alone is not sufficient.
func songIsPreview(song model.Song) bool {
	if song.Duration > 0 && song.Duration <= shortPreviewFilterSeconds {
		return true
	}
	return songHasTrueExtra(song, "preview_only") ||
		songHasTrueExtra(song, "only_vip_playable")
}

func songHasTrueExtra(song model.Song, key string) bool {
	value, ok := song.Extra[key]
	if !ok {
		return false
	}
	enabled, err := strconv.ParseBool(strings.TrimSpace(value))
	return err == nil && enabled
}

func isSearchPageRequest(c *gin.Context) bool {
	if c == nil || c.Request == nil || c.Request.URL == nil {
		return false
	}
	path := strings.TrimRight(c.Request.URL.Path, "/")
	prefix := strings.TrimRight(RoutePrefix, "/")
	return path == prefix+"/search"
}

func renderIndex(c *gin.Context, songs []model.Song, playlists []model.Playlist, q string, selected []string, errMsg string, searchType string, playlistLink string, colID string, colName string, isLocalColPage bool, collectionKind string, importCollection *importCollectionMeta) {
	explicitSourceSelection, _ := c.Get("SelectedSourcesExplicit")
	selectedSourcesExplicit := explicitSourceSelection == true
	if !selectedSourcesExplicit && len(selected) > 0 && !isSearchPageRequest(c) {
		selectedSourcesExplicit = true
	}
	useSelectedSources := len(selected) > 0 || selectedSourcesExplicit
	if len(selected) == 0 && !useSelectedSources && searchType != "local_music" && colID == "" && !isLocalColPage {
		selected = defaultSourcesForSearchType(searchType)
		useSelectedSources = true
	}
	allSrc := core.GetAllSourceNames()
	desc := make(map[string]string)
	for _, s := range allSrc {
		desc[s] = core.GetSourceDescription(s)
	}

	playlistSupported := make(map[string]bool)
	for _, s := range core.GetPlaylistSourceNames() {
		playlistSupported[s] = true
	}
	// 本地音乐支持歌单搜索（搜本地自建/导入歌单），但不进 GetPlaylistSourceNames
	// 以免成为默认勾选项——这里仅开启复选框在歌单模式下可用。
	playlistSupported["local"] = true
	albumSupported := make(map[string]bool)
	for _, s := range core.GetAlbumSourceNames() {
		albumSupported[s] = true
	}
	playlistCategorySupported := make(map[string]bool)
	for _, s := range core.GetPlaylistCategorySourceNames() {
		playlistCategorySupported[s] = true
	}
	topListSupported := make(map[string]bool)
	for _, s := range core.GetTopListSourceNames() {
		topListSupported[s] = true
	}
	qrLoginSupported := make(map[string]bool)
	for _, s := range core.GetQRLoginSourceNames() {
		qrLoginSupported[s] = true
	}
	userPlaylistSupported := make(map[string]bool)
	for _, s := range core.GetUserPlaylistSourceNames() {
		userPlaylistSupported[s] = true
	}

	playlistCategorySources, _ := c.Get("PlaylistCategorySources")
	playlistCategoryCurrent, _ := c.Get("PlaylistCategoryCurrent")
	playlistSourceTabs, _ := c.Get("PlaylistSourceTabs")
	topListSources, _ := c.Get("TopListSources")
	topListCurrent, _ := c.Get("TopListCurrent")

	settings := core.GetWebSettings()
	// 不再按试听/版本关键词删歌：只在详情页之前做的过滤会把整页清空，导致搜索结果看起来“很少”。
	// 试听与版本信息保留在原列表里，由前端自行标注。
	defaultPageSize := settings.WebPageSize
	if defaultPageSize <= 0 {
		defaultPageSize = core.DefaultWebPageSize
	}
	pageSize := defaultPageSize
	if raw := strings.TrimSpace(c.Query("page_size")); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			pageSize = n
		}
	}
	if pageSize > 500 {
		pageSize = 500
	}

	page := 1
	if raw := strings.TrimSpace(c.Query("page")); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			page = n
		}
	}

	// 多源搜索：先按搜索源的选择顺序把同源条目排到一起，再分页；
	// 这样每一块都是一整个源的完整结果，不会几个源掺在一起看着重复。
	songs = orderSongsBySources(songs, selected)
	playlists = orderPlaylistsBySources(playlists, selected)

	totalCount := 0
	if len(songs) > 0 {
		totalCount = len(songs)
	} else if len(playlists) > 0 {
		totalCount = len(playlists)
	}

	// 把本次搜索的完整结果随页面下发，播放全部时直接用，避免再次搜索拿到不一致的歌单。
	allSongsJSON := ""
	if len(songs) > 0 {
		if raw, err := json.Marshal(songs); err == nil {
			allSongsJSON = string(raw)
		}
	}

	// 多源搜索：每页条数不足以装下所有源时，分页会把排在后面的源整块切掉
	// （例如 4 个源共 532 条，500 条上限刚好切掉第 4 个源）。
	// 这里在多源场景直接一页放完，保证每个源都能看到自己的完整结果。
	if len(selected) > 1 && totalCount > 0 && totalCount <= 1500 && page <= 1 {
		pageSize = totalCount
	}

	totalPages := 1
	pageStart := 0
	pageEnd := totalCount
	if totalCount > 0 {
		totalPages = (totalCount + pageSize - 1) / pageSize
		if page > totalPages {
			page = totalPages
		}
		pageStart = (page - 1) * pageSize
		if pageStart < 0 {
			pageStart = 0
		}
		pageEnd = pageStart + pageSize
		if pageEnd > totalCount {
			pageEnd = totalCount
		}

		if len(songs) > 0 {
			songs = songs[pageStart:pageEnd]
		}
		if len(playlists) > 0 {
			playlists = playlists[pageStart:pageEnd]
		}
	}

	songGroups := groupSongsBySource(songs)
	playlistGroups := groupPlaylistsBySource(playlists)

	pageStartDisplay := 0
	if totalCount > 0 {
		pageStartDisplay = pageStart + 1
	}
	c.HTML(200, "index.html", gin.H{
		"Result":                  songs,
		"SongGroups":              songGroups,
		"PlaylistGroups":          playlistGroups,
		"SongsJSON":               template.JS(allSongsJSON),
		"Playlists":               playlists,
		"Page":                    page,
		"PageSize":                pageSize,
		"TotalCount":              totalCount,
		"TotalPages":              totalPages,
		"PageStart":               pageStartDisplay,
		"PageEnd":                 pageEnd,
		"Keyword":                 q,
		"AllSources":              allSrc,
		"CookieSources":           cookieSourceNames(allSrc),
		"PluginSources":           core.PluginSourceNames(),
		"DefaultSources":          defaultSourcesForSearchType(searchType),
		"SongDefaultSources":      core.GetDefaultSourceNames(),
		"PlaylistDefaultSources":  core.GetPlaylistSourceNames(),
		"AlbumDefaultSources":     core.GetAlbumSourceNames(),
		"SourceDescriptions":      desc,
		"CookieCaptureHints":      cookieCaptureHints(),
		"Selected":                selected,
		"SelectedSourcesExplicit": selectedSourcesExplicit,
		"UseSelectedSources":      useSelectedSources,
		"Error":                   errMsg,
		"SearchType":              searchType,
		"ShowDetailBack":          isDetailPagePath(c.Request.URL.Path),
		"PlaylistSupported":       playlistSupported,
		"AlbumSupported":          albumSupported,
		"CategorySupported":       playlistCategorySupported,
		"TopListSupported":        topListSupported,
		"QRLoginSupported":        qrLoginSupported,
		"SearchPlaceholder":       searchPlaceholderForType(searchType),
		"CollectionLabel":         collectionLabelForSearchType(searchType),
		"CollectionCreator":       collectionCreatorLabelForSearchType(searchType),
		"Root":                    RoutePrefix,
		"PlaylistLink":            playlistLink,
		"ColID":                   colID,
		"ColName":                 colName,
		"CollectionKind":          collectionKind,
		"CollectionContentType":   c.GetString("CollectionContentType"),
		"ImportCollection":        importCollection,
		"CanRemoveSongs":          colID != "" && collectionKind == collectionKindManual,
		"IsLocalColPage":          isLocalColPage,
		"PlaylistCategorySources": playlistCategorySources,
		"PlaylistCategoryCurrent": playlistCategoryCurrent,
		"PlaylistSourceTabs":      playlistSourceTabs,
		"TopListSources":          topListSources,
		"TopListCurrent":          topListCurrent,
		"UserPlaylistSupported":   userPlaylistSupported,
	})
}

func NormalizeBasePath(p string) string {
	p = strings.TrimSpace(p)
	p = strings.TrimRight(p, "/")
	if p == "" {
		return DefaultRoutePrefix
	}
	if !strings.HasPrefix(p, "/") {
		p = "/" + p
	}
	return p
}

type StartOptions struct {
	ShouldOpenBrowser bool
	DisableAuth       bool
	DesktopMode       bool
	ListenHost        string
	BasePath          string
}

func Start(port string, shouldOpenBrowser bool, basePath string) {
	StartWithOptions(port, StartOptions{ShouldOpenBrowser: shouldOpenBrowser, BasePath: basePath})
}

func StartDesktop(port string) {
	StartWithOptions(port, StartOptions{
		DisableAuth: true,
		DesktopMode: true,
		ListenHost:  "127.0.0.1",
	})
}

func StartWithOptions(port string, opts StartOptions) {
	RoutePrefix = NormalizeBasePath(opts.BasePath)
	localDownloadAuthBypass.Store(opts.DisableAuth)
	core.CM.Load()
	// 启动时自动择优：全平台各取「网页端 / 本机浏览器 / 本机客户端」的 Cookie，
	// 实测延迟后装上能登录且最快的那份。失败不打扰用户，保持原配置。
	go core.AutoSelectAllCookiesOnStart()
	if !opts.DisableAuth {
		settings, err := core.GetWebAuthSettings()
		if err != nil {
			fmt.Fprintf(os.Stderr, "Failed to read web auth settings: %v\n", err)
		} else if token, tokenErr := prepareSetupToken(settings); tokenErr == nil && token != "" {
			fmt.Printf("Web setup token: %s\nOpen %s/setup and keep this startup terminal private until setup is complete.\n", token, RoutePrefix)
		}
	}
	InitDB()
	defer CloseDB()
	// Local music is indexed on demand. Scanning the configured download
	// directory at startup is expensive on Android, especially when the user
	// points it at a large shared-storage directory.

	gin.SetMode(gin.ReleaseMode)
	var r *gin.Engine
	if opts.DesktopMode {
		// 桌面版：只记录失败与慢请求，正常请求不写日志，减少磁盘与终端噪声。
		r = gin.New()
		r.Use(recoveryLogger(), desktopRequestLogger())
	} else {
		r = gin.Default()
	}
	r.Use(corsMiddleware(), gzipMiddleware())
	if opts.DesktopMode {
		r.Use(desktopLANGuardMiddleware())
	}

	tmpl := template.Must(template.New("").Funcs(template.FuncMap{
		"artistTokens":       splitArtistTokens,
		"albumID":            songAlbumID,
		"playlistDetailURL":  playlistDetailURL,
		"playlistExtraValue": playlistExtraValue,
		"tojson": func(v interface{}) string {
			if v == nil {
				return ""
			}
			b, err := json.Marshal(v)
			if err != nil {
				return ""
			}
			return string(b)
		},
	}).ParseFS(templateFS,
		"templates/pages/*.html",
		"templates/partials/*.html",
	))
	r.SetHTMLTemplate(tmpl)

	r.GET("/", func(c *gin.Context) {
		c.Redirect(http.StatusMovedPermanently, RoutePrefix)
	})

	videoDir := "data/video_output"
	_ = os.MkdirAll(videoDir, 0755)

	api := r.Group(RoutePrefix)

	RegisterAIRoutes(api)
	RegisterRemoteControlRoutes(api)

	api.GET("/healthz", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"app":    "go-music-dl",
			"status": "ok",
		})
	})

	// Static assets embedded at build time.
	// 静态资源走预压缩 + ETag：刷新页面只回 304，不再重复压缩几百 KB。
	api.GET("/icon.png", serveCachedStatic("templates/static/images/icon.png", "image/png", staticAssetCacheControl))
	api.GET("/style.css", serveCachedStatic("templates/static/css/style.css", "text/css; charset=utf-8", staticAssetCacheControl))
	api.GET("/ios.css", serveCachedStatic("templates/static/css/ios.css", "text/css; charset=utf-8", staticAssetCacheControl))
	api.GET("/videogen.css", serveCachedStatic("templates/static/css/videogen.css", "text/css; charset=utf-8", staticAssetCacheControl))
	api.GET("/themes/nord.css", serveCachedStatic("templates/static/css/themes/nord.css", "text/css; charset=utf-8", staticAssetCacheControl))
	api.GET("/themes/catppuccin-mocha.css", serveCachedStatic("templates/static/css/themes/catppuccin-mocha.css", "text/css; charset=utf-8", staticAssetCacheControl))
	api.GET("/videogen.js", serveCachedStatic("templates/static/js/videogen.js", "text/javascript; charset=utf-8", staticAssetCacheControl))
	api.GET("/app.js", serveCachedStatic("templates/static/js/app.js", "text/javascript; charset=utf-8", staticAssetCacheControl))
	api.GET("/source-selection.js", serveCachedStatic("templates/static/js/source-selection.js", "text/javascript; charset=utf-8", staticAssetCacheControl))
	vendorAssets, err := embeddedVendorFS()
	if err != nil {
		panic(fmt.Sprintf("load embedded vendor assets: %v", err))
	}
	api.StaticFS("/vendor", http.FS(vendorAssets))
	configAPI := bindAuthMiddleware(api, opts)
	api.Static("/videos", videoDir)

	api.GET("/render", func(c *gin.Context) {
		c.HTML(200, "render.html", gin.H{
			"Root": RoutePrefix,
		})
	})

	// 本机服务（网易云 UNM 解锁 / 多平台源服务）状态；不再随程序启动自动拉起，只能手动启动。
	configAPI.GET("/svc_status", func(c *gin.Context) {
		key := strings.TrimSpace(c.Query("key"))
		if key == "" {
			c.JSON(http.StatusOK, gin.H{"services": core.LocalServiceList()})
			return
		}
		info, ok := core.LocalServiceStatus(key)
		if !ok {
			c.JSON(http.StatusNotFound, gin.H{"error": "unknown service"})
			return
		}
		c.JSON(http.StatusOK, info)
	})
	configAPI.POST("/svc_start", func(c *gin.Context) {
		key := strings.TrimSpace(c.Query("key"))
		available := core.LocalServiceStart(key)
		info, _ := core.LocalServiceStatus(key)
		c.JSON(http.StatusOK, gin.H{"key": key, "available": available, "service": info})
	})
	configAPI.POST("/svc_stop", func(c *gin.Context) {
		key := strings.TrimSpace(c.Query("key"))
		stopped := core.LocalServiceStop(key)
		info, _ := core.LocalServiceStatus(key)
		c.JSON(http.StatusOK, gin.H{"key": key, "stopped": stopped, "service": info})
	})
	configAPI.POST("/unm_stop", func(c *gin.Context) {
		stopped := core.LocalServiceStop("unm")
		c.JSON(http.StatusOK, gin.H{"stopped": stopped, "available": core.UnmAvailable()})
	})
	configAPI.POST("/unm_start", func(c *gin.Context) {
		available := core.EnsureUnmServer()
		c.JSON(http.StatusOK, gin.H{
			"available": available,
			"name":      "网易云·UNM 解锁",
		})
	})
	configAPI.GET("/unm_status", func(c *gin.Context) {
		available := core.UnmAvailable()
		c.JSON(http.StatusOK, gin.H{
			"available": available,
			"name":      "网易云·UNM 解锁",
			"detail":    "网易云无版权/会员曲目由本机 Node 代理兜底取流",
		})
	})

	configAPI.HEAD("/cookies", func(c *gin.Context) { c.Status(http.StatusNoContent) })
	configAPI.GET("/cookies", func(c *gin.Context) { c.JSON(200, core.CM.GetAll()) })
	configAPI.POST("/cookies", func(c *gin.Context) {
		var req map[string]string
		if err := c.ShouldBindJSON(&req); err == nil {
			core.CM.SetAll(req)
			core.CM.Save()
			c.JSON(200, gin.H{"status": "ok"})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid cookies payload"})
	})

	// 从本机已安装的汽水音乐客户端读取登录 Cookie 并写入配置（cookie 表 soda 键）。
	configAPI.POST("/cookies/soda/from-client", func(c *gin.Context) {
		result, updated, err := core.SyncSodaCookieFromClient(true)
		if err != nil {
			status := http.StatusInternalServerError
			if errors.Is(err, core.ErrSodaClientCookieNotFound) || errors.Is(err, core.ErrSodaClientCookieUnsupported) {
				status = http.StatusBadRequest
			}
			c.JSON(status, gin.H{"error": err.Error()})
			return
		}
		payload := gin.H{
			"status":  "ok",
			"updated": updated,
			"count":   result.Count,
			"cookie":  result.Cookie,
		}
		if !result.ExpiresAt.IsZero() {
			payload["expires"] = result.ExpiresAt.Local().Format("2006-01-02")
		}
		c.JSON(200, payload)
	})

	// 自动择优：网页端与客户端各取一份 Cookie，探测延迟后写入最快可用的那份。
	configAPI.POST("/cookies/soda/auto", func(c *gin.Context) {
		result, changed, err := core.AutoSelectSodaCookie(true)
		if err != nil {
			status := http.StatusInternalServerError
			if errors.Is(err, core.ErrSodaClientCookieNotFound) || errors.Is(err, core.ErrSodaClientCookieUnsupported) {
				status = http.StatusBadRequest
			}
			c.JSON(status, gin.H{"error": err.Error()})
			return
		}
		payload := gin.H{
			"status":     "ok",
			"updated":    changed,
			"source":     result.Source,
			"label":      result.Label,
			"count":      result.Count,
			"cookie":     result.Cookie,
			"latency_ms": result.Latency.Milliseconds(),
		}
		if !result.ExpiresAt.IsZero() {
			payload["expires"] = result.ExpiresAt.Local().Format("2006-01-02")
		}
		c.JSON(200, payload)
	})
	// 全平台自动择优：网页端 / 本机浏览器 / 本机客户端三处 Cookie 各取一份，
	// 实测延迟后写入能登录且最快的那份。
	configAPI.POST("/cookies/auto", func(c *gin.Context) {
		statuses := core.AutoSelectAllCookies()
		updated := make([]string, 0, len(statuses))
		for _, s := range statuses {
			if s.Changed {
				updated = append(updated, s.Source)
			}
		}
		c.JSON(200, gin.H{
			"status":  "ok",
			"updated": updated,
			"results": statuses,
		})
	})
	api.GET("/settings", func(c *gin.Context) {
		c.JSON(200, publicWebSettingsPayload())
	})
	configAPI.POST("/settings", func(c *gin.Context) {
		var req core.WebSettings
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid settings payload"})
			return
		}
		previousLAN := core.GetWebSettings().LanControlEnabled
		if err := core.SaveWebSettings(req); err != nil {
			status := http.StatusInternalServerError
			if errors.Is(err, core.ErrInvalidWebSettings) {
				status = http.StatusBadRequest
			}
			c.JSON(status, gin.H{"error": err.Error()})
			return
		}
		saved := core.GetWebSettings()
		notifyDesktopSettingsObserver(saved)
		payload := publicWebSettingsPayload()
		if opts.DesktopMode && saved.LanControlEnabled != previousLAN {
			payload.LanControl.Listening = saved.LanControlEnabled
			nextLAN := saved.LanControlEnabled
			go func() {
				time.Sleep(120 * time.Millisecond)
				requestDesktopLANRebind(nextLAN)
			}()
		}
		c.JSON(200, payload)
	})

	configAPI.POST("/open_download_dir", openDownloadDirectoryHandler)
	configAPI.POST("/pick_download_dir", pickDownloadDirectoryHandler)

	RegisterMusicRoutes(api, configAPI)
	RegisterQRLoginRoutes(configAPI)
	RegisterCollectionRoutes(api)
	RegisterLocalMusicRoutes(api)
	RegisterVideogenRoutes(api, videoDir)
	RegisterUpdateRoutes(api)
	RegisterAppBackgroundRoutes(api, configAPI)
	// 后台每隔 6 小时查一次仓库最新发布，结果缓存给前端秒读。
	registerReleaseWatchRoutes(api)
	StartReleaseWatcher()
	// 启动后预热音质探测，避免首次打开系统设置时同步等待网络。
	go core.GetAllAudioQualityOptions()
	// Cookie 体检、启动自检与诊断包导出。
	RegisterMaintenanceRoutes(configAPI)
	// 懒人模式：Cookie 择优 + 体检 + 可用搜索源排序一次完成。
	registerLazyModeRoutes(configAPI)

	queue, err := core.OpenDownloadQueue()
	if err != nil {
		fmt.Fprintf(os.Stderr, "Initialize download queue: %v\n", err)
		return
	}
	RegisterDownloadQueueRoutes(api, queue)
	// 任务栏进度条与「下载完成」系统通知；网页版没有钩子时会自动跳过。
	StartDownloadQueueMonitor(queue)

	queueContext, stopQueue := context.WithCancel(context.Background())
	defer stopQueue()
	if opts.DesktopMode {
		if err := queue.Start(queueContext, processQueuedDownload); err != nil {
			fmt.Fprintf(os.Stderr, "Start download queue: %v\n", err)
			return
		}
		serveDesktopWithLANControl(r, port)
		return
	}

	listenAddr := opts.ListenHost + ":" + port
	listener, err := net.Listen("tcp", listenAddr)
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "address already in use") {
			fmt.Fprintf(os.Stderr, "Failed to start web server: port %s is already in use. Please use --port to specify another port, e.g. music-dl web --port 8081\n", port)
			return
		}
		fmt.Fprintf(os.Stderr, "Failed to start web server on %s: %v\n", listenAddr, err)
		return
	}

	if err := queue.Start(queueContext, processQueuedDownload); err != nil {
		_ = listener.Close()
		fmt.Fprintf(os.Stderr, "Start download queue: %v\n", err)
		return
	}

	urlHost := opts.ListenHost
	if urlHost == "" || urlHost == "0.0.0.0" || urlHost == "::" {
		urlHost = "localhost"
	}
	urlStr := "http://" + urlHost + ":" + port + RoutePrefix
	fmt.Printf("Web started at %s\n", urlStr)
	if opts.ShouldOpenBrowser {
		go func() { time.Sleep(500 * time.Millisecond); core.OpenBrowser(urlStr) }()
	}
	if err := http.Serve(listener, r); err != nil && !errors.Is(err, http.ErrServerClosed) {
		fmt.Fprintf(os.Stderr, "Web server stopped with error: %v\n", err)
	}
}

func embeddedVendorFS() (fs.FS, error) {
	return fs.Sub(templateFS, "templates/static/vendor")
}

func bindAuthMiddleware(api *gin.RouterGroup, opts StartOptions) *gin.RouterGroup {
	bindAuthRoutes(api)
	if opts.DisableAuth {
		return api
	}
	configAPI := api.Group("")
	configAPI.Use(authRequired(core.GetWebAuthSettings))
	return configAPI
}

// cookieSourceNames 返回需要填写 Cookie 的源：LX 音源插件靠剪贴板里的账号 Cookie
// 自行取流，界面上不再给它们留 Cookie 输入框。
func cookieSourceNames(all []string) []string {
	out := make([]string, 0, len(all))
	for _, name := range all {
		if core.IsPluginSource(name) {
			continue
		}
		out = append(out, name)
	}
	return out
}
