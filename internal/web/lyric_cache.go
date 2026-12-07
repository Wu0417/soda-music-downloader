package web

import (
	"strings"
	"sync"
	"time"
)

// 歌词缓存：同一首歌的「逐字」和「整行」两种取法共用一次上游请求。
const (
	lyricCacheTTL     = 10 * time.Minute
	lyricCacheMaxSize = 300
)

type lyricCacheEntry struct {
	lrc   string
	at    time.Time
	empty bool
}

var lyricCache = struct {
	sync.Mutex
	entries map[string]lyricCacheEntry
}{
	entries: make(map[string]lyricCacheEntry),
}

func lyricCacheKey(source, id, name, artist string) string {
	return strings.Join([]string{
		strings.TrimSpace(strings.ToLower(source)),
		strings.TrimSpace(id),
		strings.TrimSpace(strings.ToLower(name)),
		strings.TrimSpace(strings.ToLower(artist)),
	}, "\x00")
}

func getCachedLyric(key string) (string, bool) {
	lyricCache.Lock()
	defer lyricCache.Unlock()
	entry, ok := lyricCache.entries[key]
	if !ok {
		return "", false
	}
	if time.Since(entry.at) > lyricCacheTTL {
		delete(lyricCache.entries, key)
		return "", false
	}
	return entry.lrc, true
}

func putCachedLyric(key, lrc string) {
	if strings.TrimSpace(lrc) == "" {
		return
	}
	lyricCache.Lock()
	defer lyricCache.Unlock()
	if len(lyricCache.entries) >= lyricCacheMaxSize {
		now := time.Now()
		for existingKey, entry := range lyricCache.entries {
			if now.Sub(entry.at) > lyricCacheTTL {
				delete(lyricCache.entries, existingKey)
			}
		}
		// 仍然超量时清掉一批，避免缓存无限增长。
		if len(lyricCache.entries) >= lyricCacheMaxSize {
			dropped := 0
			for existingKey := range lyricCache.entries {
				delete(lyricCache.entries, existingKey)
				dropped++
				if dropped >= lyricCacheMaxSize/2 {
					break
				}
			}
		}
	}
	lyricCache.entries[key] = lyricCacheEntry{lrc: lrc, at: time.Now()}
}
