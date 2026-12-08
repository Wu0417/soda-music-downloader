package core

import (
	"strings"
	"time"

	"github.com/guohuiyuan/music-lib/model"
)

// pluginPlatforms returns the upstream platforms declared by a plugin source.
// The manifest value is a comma separated list, e.g. "kuwo,netease,qq".
// Empty entries, self references and other plugin ids are dropped to avoid recursion.
func pluginPlatforms(source string) []string {
	entry, ok := findPlugin(source)
	if !ok {
		return nil
	}
	raw := strings.ToLower(strings.TrimSpace(entry.Platform))
	if raw == "" {
		return nil
	}
	self := strings.ToLower(strings.TrimSpace(source))
	seen := map[string]bool{}
	out := make([]string, 0, 4)
	for _, item := range strings.Split(raw, ",") {
		platform := strings.TrimSpace(item)
		if platform == "" || platform == self || seen[platform] {
			continue
		}
		if _, isPlugin := findPlugin(platform); isPlugin {
			continue
		}
		seen[platform] = true
		out = append(out, platform)
	}
	return out
}

// mergePluginPlatformSearch fans a keyword search out to every upstream platform
// in parallel and concatenates the results, so one plugin source can cover many
// platforms without paying each platform's latency one after another.
func mergePluginPlatformSearch(keyword string, platforms []string, get func(string) SearchPlaylistFunc) ([]model.Playlist, error) {
	type platResult struct {
		items []model.Playlist
		err   error
	}
	if len(platforms) == 0 {
		return nil, nil
	}
	ch := make(chan platResult, len(platforms))
	for _, platform := range platforms {
		go func(platform string) {
			fn := get(platform)
			if fn == nil {
				ch <- platResult{}
				return
			}
			items, err := fn(keyword)
			ch <- platResult{items: items, err: err}
		}(platform)
	}

	var out []model.Playlist
	var firstErr error
	pending := len(platforms)
	// 4 秒预算：慢平台不再拖住整页，已拿到的结果照常展示。
	deadline := time.After(4 * time.Second)
	for pending > 0 {
		select {
		case res := <-ch:
			pending--
			if res.err != nil {
				if firstErr == nil {
					firstErr = res.err
				}
				continue
			}
			out = append(out, res.items...)
		case <-deadline:
			pending = 0
		}
	}
	if len(out) == 0 && firstErr != nil {
		return nil, firstErr
	}
	return out, nil
}

// mergePluginPlatformDetail tries every upstream platform until one returns songs,
// because playlist and album ids are platform specific.
func mergePluginPlatformDetail(id string, platforms []string, get func(string) func(string) ([]model.Song, error)) ([]model.Song, error) {
	var firstErr error
	for _, platform := range platforms {
		fn := get(platform)
		if fn == nil {
			continue
		}
		songs, err := fn(id)
		if err == nil && len(songs) > 0 {
			return songs, nil
		}
		if err != nil && firstErr == nil {
			firstErr = err
		}
	}
	if firstErr != nil {
		return nil, firstErr
	}
	return nil, nil
}

// pluginMergedSearch merges the plugin's own (usually small) search backend
// with the native search of every upstream platform the plugin declares, so a
// single plugin source can list a full result set. Upstream songs keep their
// platform in Extra["lx_source"] and are re-labelled to the plugin id, so the
// plugin still resolves the download URL.
func pluginMergedSearch(p pluginEntry, keyword string) ([]model.Song, error) {
	type platResult struct {
		platform string
		songs    []model.Song
		err      error
	}

	cacheKey := mergedSearchCacheKey(p.ID, keyword)
	if cached, ok := loadMergedSearch(cacheKey); ok {
		return cached, nil
	}

	merged := make([]model.Song, 0, 128)
	seenID := map[string]bool{}
	appendSongs := func(songs []model.Song, platform string) {
		for _, song := range songs {
			id := strings.TrimSpace(song.ID)
			if id == "" {
				continue
			}
			key := id
			if platform != "" {
				key = platform + "\x00" + id
			}
			if seenID[key] {
				continue
			}
			seenID[key] = true
			if platform != "" {
				song.Source = p.ID
				if song.Extra == nil {
					song.Extra = map[string]string{}
				}
				song.Extra["lx_source"] = platform
			}
			merged = append(merged, song)
		}
	}

	platforms := pluginPlatforms(p.ID)
	ch := make(chan platResult, len(platforms)+1)
	go func() {
		songs, err := pluginSearch(p, keyword)
		ch <- platResult{platform: "", songs: songs, err: err}
	}()
	for _, platform := range platforms {
		go func(platform string) {
			fn := GetSearchFunc(platform)
			if fn == nil {
				ch <- platResult{platform: platform}
				return
			}
			items, err := fn(keyword)
			if err == nil && len(items) == 0 {
				time.Sleep(300 * time.Millisecond)
				items, err = fn(keyword)
			}
			ch <- platResult{platform: platform, songs: items, err: err}
		}(platform)
	}

		// 5 秒是「够慢平台跑完」和「不让整页干等」的折中：插件自身 timeout_ms 是 15s，
	// 但用户要的是快，慢平台的结果宁缺勿等；命中缓存时这一步整个跳过。
	deadline := time.After(5 * time.Second)
	pending := len(platforms) + 1
	var firstErr error
	for pending > 0 {
		select {
		case res := <-ch:
			pending--
			if res.platform == "" {
				if res.err != nil && firstErr == nil {
					firstErr = res.err
				}
				appendSongs(res.songs, "")
				continue
			}
			if res.err != nil {
				continue
			}
			appendSongs(res.songs, res.platform)
		case <-deadline:
			pending = 0
		}
	}
	if len(merged) == 0 && firstErr != nil {
		return nil, firstErr
	}
	// 同一平台内部（插件自身 + 上游）常有重复条目，先合并再进缓存，减少下游工作量。
	if len(merged) > 1 {
		merged = DedupeSongs(merged)
	}
	storeMergedSearch(cacheKey, merged)
	return merged, nil
}
