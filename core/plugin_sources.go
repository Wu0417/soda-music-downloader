package core

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/guohuiyuan/music-lib/model"
)

// 插件式音乐源：把「搜索」和「取播放地址」两件事交给外部进程完成，
// 放进 plugins/<id>/plugin.json 就能多一个平台，不用重新编译主程序。
//
// 协议：一次请求一个进程，stdin 写一行 JSON，stdout 读一行 JSON。
//	{"action":"search","keyword":"晴天"}      -> {"songs":[{"id","name","artist","album","duration","cover","ext","link"}]}
//	{"action":"url","song":{...}}             -> {"url":"https://...","ext":"mp3"}
// 出错时返回 {"error":"..."}。

type pluginManifest struct {
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	Command   []string `json:"command"`
	Enabled   *bool    `json:"enabled"`
	TimeoutMS int      `json:"timeout_ms"`
	Author    string   `json:"author"`
	Homepage  string   `json:"homepage"`
	// Platform 声明插件背后是哪个平台的通道（kuwo/netease/qq/kugou…）。
	// 插件协议只有歌曲搜索，歌单和专辑靠它借用平台客户端，界面上才不是空的。
	Platform string `json:"platform"`
}

type pluginEntry struct {
	ID       string
	Name     string
	Dir      string
	Command  []string
	Timeout  time.Duration
	Platform string
}

type pluginSong struct {
	ID       string            `json:"id"`
	Name     string            `json:"name"`
	Artist   string            `json:"artist"`
	Album    string            `json:"album"`
	AlbumID  string            `json:"album_id"`
	Duration int               `json:"duration"`
	Cover    string            `json:"cover"`
	Ext      string            `json:"ext"`
	Link     string            `json:"link"`
	Bitrate  int               `json:"bitrate"`
	Size     int64             `json:"size"`
	Extra    map[string]string `json:"extra"`
}

type pluginSearchResponse struct {
	Songs []pluginSong `json:"songs"`
	Error string       `json:"error"`
}

type pluginURLResponse struct {
	URL      string `json:"url"`
	Ext      string `json:"ext"`
	Size     int64  `json:"size"`
	Quality  string `json:"quality"`
	Platform string `json:"platform"`
	Error    string `json:"error"`
}

var (
	pluginCacheMu   sync.RWMutex
	pluginCacheList []pluginEntry
	pluginCacheAt   time.Time
)

const pluginCacheTTL = 10 * time.Second

// pluginDirs 返回可能存放插件的目录：程序所在目录旁的 plugins/，以及当前工作目录的 plugins/。
func pluginDirs() []string {
	dirs := make([]string, 0, 2)
	if exe, err := os.Executable(); err == nil {
		dirs = append(dirs, filepath.Join(filepath.Dir(exe), "plugins"))
	}
	if wd, err := os.Getwd(); err == nil {
		candidate := filepath.Join(wd, "plugins")
		duplicate := false
		for _, dir := range dirs {
			if strings.EqualFold(filepath.Clean(dir), filepath.Clean(candidate)) {
				duplicate = true
				break
			}
		}
		if !duplicate {
			dirs = append(dirs, candidate)
		}
	}
	return dirs
}

func loadPluginManifest(path string) (pluginEntry, bool) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return pluginEntry{}, false
	}
	var manifest pluginManifest
	if err := json.Unmarshal(raw, &manifest); err != nil {
		return pluginEntry{}, false
	}
	manifest.ID = strings.TrimSpace(manifest.ID)
	if manifest.ID == "" || len(manifest.Command) == 0 {
		return pluginEntry{}, false
	}
	if manifest.Enabled != nil && !*manifest.Enabled {
		return pluginEntry{}, false
	}
	dir := filepath.Dir(path)
	name := strings.TrimSpace(manifest.Name)
	if name == "" {
		name = manifest.ID
	}
	timeout := time.Duration(manifest.TimeoutMS) * time.Millisecond
	if timeout <= 0 {
		timeout = 8 * time.Second
	}
	return pluginEntry{
		ID:       manifest.ID,
		Name:     name,
		Dir:      dir,
		Command:  manifest.Command,
		Timeout:  timeout,
		Platform: strings.ToLower(strings.TrimSpace(manifest.Platform)),
	}, true
}

// ScanPlugins 扫描插件目录，返回按 id 排序的插件列表。结果缓存 10 秒，
// 用户新增插件后最多等 10 秒（或重启）就能在界面里看到。
func ScanPlugins() []pluginEntry {
	pluginCacheMu.RLock()
	if time.Since(pluginCacheAt) < pluginCacheTTL {
		list := pluginCacheList
		pluginCacheMu.RUnlock()
		return list
	}
	pluginCacheMu.RUnlock()

	pluginCacheMu.Lock()
	defer pluginCacheMu.Unlock()
	if time.Since(pluginCacheAt) < pluginCacheTTL {
		return pluginCacheList
	}

	seen := make(map[string]bool)
	list := make([]pluginEntry, 0, 4)
	for _, dir := range pluginDirs() {
		// 发布包里 node.exe 只带一份，这里按需补齐到各插件目录，
		// 用户解压后直接双击主程序即可，不依赖任何启动脚本。
		ensurePluginRuntimes(dir)
		entries, err := os.ReadDir(dir)
		if err != nil {
			continue
		}
		for _, item := range entries {
			if !item.IsDir() {
				continue
			}
			entry, ok := loadPluginManifest(filepath.Join(dir, item.Name(), "plugin.json"))
			if !ok || seen[entry.ID] {
				continue
			}
			seen[entry.ID] = true
			list = append(list, entry)
		}
	}
	sort.SliceStable(list, func(i, j int) bool { return list[i].ID < list[j].ID })
	pluginCacheList = list
	pluginCacheAt = time.Now()
	return list
}

// InvalidatePluginCache 让下一次扫描立刻重新读盘，插件增删后马上生效。
func InvalidatePluginCache() {
	pluginCacheMu.Lock()
	pluginCacheAt = time.Time{}
	pluginCacheMu.Unlock()
}

func findPlugin(source string) (pluginEntry, bool) {
	for _, entry := range ScanPlugins() {
		if entry.ID == source {
			return entry, true
		}
	}
	return pluginEntry{}, false
}

// call 跑一次插件进程：写一行请求，读一行响应。
func (p pluginEntry) call(payload any, out any) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), p.Timeout)
	defer cancel()

	command := p.Command
	if len(command) == 0 {
		return fmt.Errorf("插件 %s 没有配置 command", p.ID)
	}
	// 相对路径按插件目录解析：plugin.json 里写 plugin.exe 就行，不用关心工作目录。
	program := command[0]
	if !filepath.IsAbs(program) && !strings.ContainsAny(program, `/\`) {
		candidate := filepath.Join(p.Dir, program)
		if _, statErr := os.Stat(candidate); statErr == nil {
			program = candidate
		}
	}
	cmd := exec.CommandContext(ctx, program, command[1:]...)
	cmd.Dir = p.Dir
	cmd.Env = pluginCookieEnv(p.ID)
	cmd.Stdin = bytes.NewReader(append(body, '\n'))
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	hidePluginWindow(cmd)

	if err := cmd.Run(); err != nil {
		if ctx.Err() == context.DeadlineExceeded {
			return fmt.Errorf("插件 %s 超时（%s）", p.ID, p.Timeout)
		}
		message := strings.TrimSpace(stderr.String())
		if message == "" {
			message = err.Error()
		}
		return fmt.Errorf("插件 %s 执行失败：%s", p.ID, clipPluginText(message))
	}
	line := strings.TrimSpace(stdout.String())
	if line == "" {
		return fmt.Errorf("插件 %s 没有输出", p.ID)
	}
	// 容错：取最后一行非空输出，插件打日志也不会把协议冲掉。
	if index := strings.LastIndex(line, "\n"); index >= 0 {
		line = strings.TrimSpace(line[index+1:])
	}
	if err := json.Unmarshal([]byte(line), out); err != nil {
		return fmt.Errorf("插件 %s 返回的不是合法 JSON：%s", p.ID, clipPluginText(line))
	}
	return nil
}

// pluginCookieEnv 把配置里的 Cookie 一起交给插件进程。
// 插件（尤其是落雪音源的适配垫片）拿到后按域名自己带上，登录态才能生效。
func pluginCookieEnv(id string) []string {
	env := append(os.Environ(), "SODA_PLUGIN_ID="+id)
	cookies := CM.GetAll()
	if len(cookies) == 0 {
		return env
	}
	clean := make(map[string]string, len(cookies))
	for source, cookie := range cookies {
		if value := strings.TrimSpace(cookie); value != "" {
			clean[source] = value
		}
	}
	if len(clean) == 0 {
		return env
	}
	if data, err := json.Marshal(clean); err == nil {
		env = append(env, "SODA_COOKIES="+string(data))
	}
	return env
}

func clipPluginText(text string) string {
	runes := []rune(text)
	if len(runes) > 200 {
		return string(runes[:200]) + "…"
	}
	return text
}

func pluginSearch(p pluginEntry, keyword string) ([]model.Song, error) {
	var resp pluginSearchResponse
	if err := p.call(map[string]any{"action": "search", "keyword": keyword}, &resp); err != nil {
		return nil, err
	}
	if resp.Error != "" {
		return nil, fmt.Errorf("%s", resp.Error)
	}
	songs := make([]model.Song, 0, len(resp.Songs))
	for _, item := range resp.Songs {
		if strings.TrimSpace(item.ID) == "" || strings.TrimSpace(item.Name) == "" {
			continue
		}
		songs = append(songs, model.Song{
			ID:       item.ID,
			Name:     item.Name,
			Artist:   item.Artist,
			Album:    item.Album,
			AlbumID:  item.AlbumID,
			Duration: item.Duration,
			Cover:    item.Cover,
			Ext:      item.Ext,
			Link:     item.Link,
			Bitrate:  item.Bitrate,
			Size:     item.Size,
			Source:   p.ID,
			Extra:    item.Extra,
		})
	}
	return songs, nil
}

func pluginDownloadURL(p pluginEntry, song *model.Song) (string, error) {
	if song == nil {
		return "", fmt.Errorf("插件 %s 缺少歌曲信息", p.ID)
	}
	payload := pluginSong{
		ID:       song.ID,
		Name:     song.Name,
		Artist:   song.Artist,
		Album:    song.Album,
		AlbumID:  song.AlbumID,
		Duration: song.Duration,
		Cover:    song.Cover,
		Ext:      song.Ext,
		Link:     song.Link,
		Bitrate:  song.Bitrate,
		Size:     song.Size,
		Extra:    song.Extra,
	}
	request := map[string]any{"action": "url", "song": payload}
	// 用户点名要哪一档音质，就把它一路传到音源脚本；脚本内部再逐档降级兜底。
	if song.Extra != nil {
		if quality := strings.TrimSpace(song.Extra["quality"]); quality != "" {
			request["quality"] = quality
		}
	}
	var resp pluginURLResponse
	if err := p.call(request, &resp); err != nil {
		return "", err
	}
	if resp.Error != "" {
		return "", fmt.Errorf("%s", resp.Error)
	}
	if strings.TrimSpace(resp.URL) == "" {
		return "", fmt.Errorf("插件 %s 没有返回播放地址", p.ID)
	}
	if resp.Ext != "" && song.Ext == "" {
		song.Ext = resp.Ext
	}
	if resp.Size > 0 && song.Size == 0 {
		song.Size = resp.Size
	}
	if resp.Quality != "" {
		if song.Extra == nil {
			song.Extra = map[string]string{}
		}
		// 记下真实取到的档位，界面上可以告诉用户「这次下到的是哪一档」。
		song.Extra["quality_actual"] = strings.TrimSpace(resp.Quality)
	}
	return strings.TrimSpace(resp.URL), nil
}

// PluginSourceNames 返回已启用插件的 id 列表。
func PluginSourceNames() []string {
	entries := ScanPlugins()
	names := make([]string, 0, len(entries))
	for _, entry := range entries {
		names = append(names, entry.ID)
	}
	return names
}

// PluginSourceDescription 返回插件显示名，不存在时返回空。
func PluginSourceDescription(source string) string {
	if entry, ok := findPlugin(source); ok {
		return entry.Name
	}
	return ""
}

// PluginSourceInfo 给界面用：id、名称、目录、超时。
type PluginSourceInfo struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Dir     string `json:"dir"`
	Timeout int    `json:"timeout_ms"`
}

func ListPluginSources() []PluginSourceInfo {
	entries := ScanPlugins()
	infos := make([]PluginSourceInfo, 0, len(entries))
	for _, entry := range entries {
		infos = append(infos, PluginSourceInfo{
			ID:      entry.ID,
			Name:    entry.Name,
			Dir:     entry.Dir,
			Timeout: int(entry.Timeout / time.Millisecond),
		})
	}
	return infos
}
