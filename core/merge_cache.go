package core

import (
	"strings"
	"sync"
	"time"

	"github.com/guohuiyuan/music-lib/model"
)

// 插件合并搜索的短期缓存：歌曲 / 歌单 / 专辑 三个 tab 用同一个关键词时，
// 后两个 tab 直接命中这份结果，不再把同一批平台接口重新打一遍。
const (
	mergedSearchCacheTTL = 90 * time.Second
	mergedSearchCacheCap = 96
)

type mergedSearchEntry struct {
	songs   []model.Song
	expires time.Time
}

var (
	mergedSearchMu    sync.RWMutex
	mergedSearchCache = make(map[string]mergedSearchEntry)
)

func mergedSearchCacheKey(pluginID, keyword string) string {
	return pluginID + "\x00" + strings.ToLower(strings.TrimSpace(keyword))
}

func loadMergedSearch(key string) ([]model.Song, bool) {
	mergedSearchMu.RLock()
	entry, ok := mergedSearchCache[key]
	mergedSearchMu.RUnlock()
	if !ok || time.Now().After(entry.expires) {
		if ok {
			mergedSearchMu.Lock()
			delete(mergedSearchCache, key)
			mergedSearchMu.Unlock()
		}
		return nil, false
	}
	// 返回副本：调用方会改写元素的 Source，共享底层数组会串数据。
	out := make([]model.Song, len(entry.songs))
	copy(out, entry.songs)
	return out, true
}

func storeMergedSearch(key string, songs []model.Song) {
	now := time.Now()
	mergedSearchMu.Lock()
	defer mergedSearchMu.Unlock()
	if len(mergedSearchCache) >= mergedSearchCacheCap {
		for k, v := range mergedSearchCache {
			if now.After(v.expires) {
				delete(mergedSearchCache, k)
			}
		}
		if len(mergedSearchCache) >= mergedSearchCacheCap {
			// 还是满的：清掉最早写入的一批，保证内存有界。
			dropped := 0
			for k := range mergedSearchCache {
				delete(mergedSearchCache, k)
				dropped++
				if dropped >= mergedSearchCacheCap/2 {
					break
				}
			}
		}
	}
	stored := make([]model.Song, len(songs))
	copy(stored, songs)
	mergedSearchCache[key] = mergedSearchEntry{songs: stored, expires: now.Add(mergedSearchCacheTTL)}
}

// InvalidateMergedSearchCache 在 Cookie 变化后清空缓存，避免一直用旧身份的结果。
func InvalidateMergedSearchCache() {
	mergedSearchMu.Lock()
	mergedSearchCache = make(map[string]mergedSearchEntry)
	mergedSearchMu.Unlock()
}