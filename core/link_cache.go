package core

import (
	"errors"
	"strings"
	"sync"
	"time"

	"github.com/guohuiyuan/music-lib/model"
)

// 直链缓存：同一首歌在同一次会话里被「换源校验 / 预取 / 下载 / 播放」多次请求直链，
// 之前每次都重新调用源方的取链接接口（一次 300ms~1.5s）。缓存后只有第一次付全价。
//
// 源方直链大多带时效签名，所以 TTL 取保守的 8 分钟，且任何一次下载/播放失败都会立即剔除。

const (
	linkCacheTTL  = 8 * time.Minute
	linkCacheMax  = 2048
	linkResolveTTL = 20 * time.Second
)

type linkCacheEntry struct {
	url    string
	expire time.Time
}

type linkResolveCall struct {
	done chan struct{}
	url  string
	err  error
}

var (
	linkCacheMu sync.RWMutex
	linkCache   = make(map[string]linkCacheEntry)

	linkInflightMu sync.Mutex
	linkInflight   = make(map[string]*linkResolveCall)
)

func linkCacheKey(source, id string) string {
	return strings.ToLower(strings.TrimSpace(source)) + "|" + strings.TrimSpace(id)
}

// CachedDownloadURL 返回仍未过期的直链。
func CachedDownloadURL(source, id string) (string, bool) {
	if strings.TrimSpace(source) == "" || strings.TrimSpace(id) == "" {
		return "", false
	}
	key := linkCacheKey(source, id)
	linkCacheMu.RLock()
	entry, ok := linkCache[key]
	linkCacheMu.RUnlock()
	if !ok {
		return "", false
	}
	if time.Now().After(entry.expire) {
		linkCacheMu.Lock()
		delete(linkCache, key)
		linkCacheMu.Unlock()
		return "", false
	}
	return entry.url, true
}

// RememberDownloadURL 缓存一条已解析的直链。
func RememberDownloadURL(source, id, url string) {
	url = strings.TrimSpace(url)
	if url == "" || strings.TrimSpace(id) == "" {
		return
	}
	key := linkCacheKey(source, id)
	linkCacheMu.Lock()
	if len(linkCache) >= linkCacheMax {
		now := time.Now()
		for k, v := range linkCache {
			if now.After(v.expire) {
				delete(linkCache, k)
			}
		}
		// 仍然超限就整体清空，宁可少命中也不要无限增长。
		if len(linkCache) >= linkCacheMax {
			linkCache = make(map[string]linkCacheEntry)
		}
	}
	linkCache[key] = linkCacheEntry{url: url, expire: time.Now().Add(linkCacheTTL)}
	linkCacheMu.Unlock()
}

// ForgetDownloadURL 在直链被源方判定失效后剔除，下一次会重新解析。
func ForgetDownloadURL(source, id string) {
	key := linkCacheKey(source, id)
	linkCacheMu.Lock()
	delete(linkCache, key)
	linkCacheMu.Unlock()
}

// ResolveDownloadURL 取歌曲直链：先查缓存，未命中再调用源方接口；
// 同一首歌并发请求时只发起一次解析，其余等待同一个结果。
func ResolveDownloadURL(song *model.Song) (string, error) {
	if song == nil {
		return "", errors.New("song is nil")
	}
	id := strings.TrimSpace(song.ID)
	source := strings.TrimSpace(song.Source)
	if id == "" || source == "" {
		return "", errors.New("missing song id or source")
	}
	if url, ok := CachedDownloadURL(source, id); ok {
		return url, nil
	}

	key := linkCacheKey(source, id)
	linkInflightMu.Lock()
	if call, ok := linkInflight[key]; ok {
		linkInflightMu.Unlock()
		select {
		case <-call.done:
			return call.url, call.err
		case <-time.After(linkResolveTTL + 5*time.Second):
			return "", errors.New("download url resolve timeout")
		}
	}
	call := &linkResolveCall{done: make(chan struct{})}
	linkInflight[key] = call
	linkInflightMu.Unlock()

	defer func() {
		linkInflightMu.Lock()
		delete(linkInflight, key)
		linkInflightMu.Unlock()
		close(call.done)
	}()

	fn := GetDownloadFunc(source)
	if fn == nil {
		call.err = errors.New("unsupported source: " + source)
		return "", call.err
	}

	type resolveResult struct {
		url string
		err error
	}
	resultCh := make(chan resolveResult, 1)
	go func() {
		url, err := fn(&model.Song{ID: id, Source: source})
		resultCh <- resolveResult{url: url, err: err}
	}()

	select {
	case res := <-resultCh:
		if res.err != nil {
			call.err = res.err
			return "", res.err
		}
		if strings.TrimSpace(res.url) == "" {
			call.err = errors.New("empty download url")
			return "", call.err
		}
		call.url = res.url
		RememberDownloadURL(source, id, res.url)
		return res.url, nil
	case <-time.After(linkResolveTTL):
		call.err = errors.New("download url resolve timeout")
		return "", call.err
	}
}

// PrefetchDownloadURLs 在任务入队后先把直链解析好并写进缓存，
// 真正开始下载时就不必再等源方接口。
func PrefetchDownloadURLs(songs []model.Song) {
	const parallel = 8
	sem := make(chan struct{}, parallel)
	var wg sync.WaitGroup
	for i := range songs {
		song := songs[i]
		source := strings.TrimSpace(song.Source)
		if source == "" || source == "soda" || source == "migu" || source == "local" || source == "local-file" {
			continue
		}
		if GetDownloadFunc(source) == nil {
			continue
		}
		if _, ok := CachedDownloadURL(source, song.ID); ok {
			continue
		}
		wg.Add(1)
		go func() {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			_, _ = ResolveDownloadURL(&song)
		}()
	}
	wg.Wait()
}
// resolveDownloadURLUncached 跳过缓存直接向源方要一次直链，用于缓存直链被拒后的兜底。
func resolveDownloadURLUncached(song *model.Song) (string, error) {
	if song == nil {
		return "", errors.New("song is nil")
	}
	if _, ok := CachedDownloadURL(song.Source, song.ID); ok {
		ForgetDownloadURL(song.Source, song.ID)
	}
	fn := GetDownloadFunc(song.Source)
	if fn == nil {
		return "", errors.New("unsupported source: " + song.Source)
	}
	type resolveResult struct {
		url string
		err error
	}
	ch := make(chan resolveResult, 1)
	go func() {
		url, err := fn(&model.Song{ID: song.ID, Source: song.Source})
		ch <- resolveResult{url: url, err: err}
	}()
	select {
	case res := <-ch:
		if res.err != nil {
			return "", res.err
		}
		if strings.TrimSpace(res.url) == "" {
			return "", errors.New("empty download url")
		}
		RememberDownloadURL(song.Source, song.ID, res.url)
		return res.url, nil
	case <-time.After(linkResolveTTL):
		return "", errors.New("download url resolve timeout")
	}
}