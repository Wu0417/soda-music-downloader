package core

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/guohuiyuan/music-lib/model"
)

// QQ 音乐的 musicu 搜索接口在部分网络/风控场景下会返回 2001（拒绝服务）。
// 依赖库内部的请求特征容易被识别，这里用一套更"素"的请求参数作为兜底通道，
// 只在依赖库返回 2001 时启用，其余行为保持不变。

const (
	qqFallbackEndpoint = "https://u.y.qq.com/cgi-bin/musicu.fcg"
	qqFallbackUA       = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)

var qqFallbackClient = &http.Client{Timeout: 20 * time.Second}

type qqFallbackSong struct {
	ID       int64  `json:"id"`
	MID      string `json:"mid"`
	Name     string `json:"name"`
	Title    string `json:"title"`
	Interval int    `json:"interval"`
	Singer   []struct {
		Name string `json:"name"`
	} `json:"singer"`
	Album struct {
		MID  string `json:"mid"`
		Name string `json:"name"`
	} `json:"album"`
	File struct {
		Size128MP3 int64 `json:"size_128mp3"`
		Size320MP3 int64 `json:"size_320mp3"`
		SizeFlac   int64 `json:"size_flac"`
	} `json:"file"`
	Pay struct {
		PayPlay int `json:"pay_play"`
	} `json:"pay"`
}

type qqFallbackAlbum struct {
	AlbumID    int64  `json:"albumID"`
	AlbumMID   string `json:"albumMID"`
	AlbumName  string `json:"albumName"`
	SingerName string `json:"singerName"`
	PublicTime string `json:"publicTime"`
	SongCount  int    `json:"song_count"`
}

// 同一关键词短时间内重复搜索直接走缓存，减少触发 QQ 频控的概率。
var (
	qqSearchCacheMu sync.Mutex
	qqSearchCache   = map[string]qqSearchCacheEntry{}
)

type qqSearchCacheEntry struct {
	songs []model.Song
	at    time.Time
}

const qqSearchCacheTTL = 90 * time.Second

func qqCacheGet(keyword string) ([]model.Song, bool) {
	qqSearchCacheMu.Lock()
	defer qqSearchCacheMu.Unlock()
	entry, ok := qqSearchCache[keyword]
	if !ok || time.Since(entry.at) > qqSearchCacheTTL {
		return nil, false
	}
	return entry.songs, true
}

func qqCacheSet(keyword string, songs []model.Song) {
	qqSearchCacheMu.Lock()
	defer qqSearchCacheMu.Unlock()
	qqSearchCache[keyword] = qqSearchCacheEntry{songs: songs, at: time.Now()}
}
func qqMusicuBlocked(err error) bool {
	if err == nil {
		return false
	}
	msg := err.Error()
	return strings.Contains(msg, "2001") || strings.Contains(msg, "error code")
}

// qqMusicuFallbackSearch 直接请求 musicu 搜索接口，返回原始 body 节点。
func qqMusicuFallbackSearchOnce(keyword string, searchType int) (json.RawMessage, error) {
	payload := map[string]interface{}{
		"comm": map[string]interface{}{
			"ct":  "19",
			"cv":  "1859",
			"uin": "0",
		},
		"req_1": map[string]interface{}{
			"module": "music.search.SearchCgiService",
			"method": "DoSearchForQQMusicDesktop",
			"param": map[string]interface{}{
				"grp":          1,
				"num_per_page": 20,
				"page_num":     1,
				"query":        keyword,
				"search_type":  searchType,
			},
		},
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	params := url.Values{}
	params.Set("data", string(raw))
	req, err := http.NewRequest("GET", qqFallbackEndpoint+"?"+params.Encode(), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", qqFallbackUA)
	req.Header.Set("Referer", "https://y.qq.com/")
	req.Header.Set("Accept", "application/json, text/plain, */*")

	resp, err := qqFallbackClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("qq fallback search http status %d", resp.StatusCode)
	}
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var envelope struct {
		Code int             `json:"code"`
		Req1 json.RawMessage `json:"req_1"`
	}
	if err := json.Unmarshal(body, &envelope); err != nil {
		return nil, err
	}
	if envelope.Code != 0 {
		return nil, fmt.Errorf("qq fallback search error code: %d", envelope.Code)
	}
	var module struct {
		Code int             `json:"code"`
		Data json.RawMessage `json:"data"`
	}
	if err := json.Unmarshal(envelope.Req1, &module); err != nil {
		return nil, err
	}
	if module.Code != 0 {
		return nil, fmt.Errorf("qq fallback search API error code: %d", module.Code)
	}
	if len(module.Data) == 0 {
		return nil, errors.New("qq fallback search empty data")
	}
	return module.Data, nil
}

// qqMusicuFallbackSearch 在频控（2001）时退避重试，最多 3 次。
func qqMusicuFallbackSearch(keyword string, searchType int) (json.RawMessage, error) {
	var lastErr error
	for attempt := 0; attempt < 4; attempt++ {
		if attempt > 0 {
			time.Sleep(time.Duration(attempt) * 800 * time.Millisecond)
		}
		data, err := qqMusicuFallbackSearchOnce(keyword, searchType)
		if err == nil {
			return data, nil
		}
		lastErr = err
		if !strings.Contains(err.Error(), "2001") {
			break
		}
	}
	return nil, lastErr
}

// searchQQFallback 是 QQ 歌曲搜索的兜底实现。
func searchQQFallback(keyword string) ([]model.Song, error) {
	if cached, ok := qqCacheGet(keyword); ok {
		return cached, nil
	}
	data, err := qqMusicuFallbackSearch(keyword, 0)
	if err != nil {
		debugQQFallback("request-failed", keyword, err, 0)
		return nil, err
	}
	var resp struct {
		Body struct {
			Song struct {
				List []qqFallbackSong `json:"list"`
			} `json:"song"`
		} `json:"body"`
	}
	if err := json.Unmarshal(data, &resp); err != nil {
		return nil, err
	}

	songs := make([]model.Song, 0, len(resp.Body.Song.List))
	for _, item := range resp.Body.Song.List {
		mid := strings.TrimSpace(item.MID)
		if mid == "" {
			continue
		}
		name := strings.TrimSpace(item.Name)
		if name == "" {
			name = strings.TrimSpace(item.Title)
		}
		if name == "" {
			continue
		}
		artists := make([]string, 0, len(item.Singer))
		for _, singer := range item.Singer {
			if value := strings.TrimSpace(singer.Name); value != "" {
				artists = append(artists, value)
			}
		}

		size := item.File.Size128MP3
		bitrate := 128
		if item.File.SizeFlac > 0 {
			size = item.File.SizeFlac
			bitrate = 800
			if item.Interval > 0 {
				bitrate = int(size * 8 / 1000 / int64(item.Interval))
			}
		} else if item.File.Size320MP3 > 0 {
			size = item.File.Size320MP3
			bitrate = 320
		}

		albumMID := strings.TrimSpace(item.Album.MID)
		cover := ""
		if albumMID != "" {
			cover = fmt.Sprintf("https://y.gtimg.cn/music/photo_new/T002R300x300M000%s.jpg", albumMID)
		}

		extra := map[string]string{
			"songmid": mid,
			"song_id": strconv.FormatInt(item.ID, 10),
		}
		if albumMID != "" {
			extra["album_mid"] = albumMID
		}

		songs = append(songs, model.Song{
			Source:   "qq",
			ID:       mid,
			Name:     name,
			Artist:   strings.Join(artists, "、"),
			Album:    strings.TrimSpace(item.Album.Name),
			AlbumID:  albumMID,
			Duration: item.Interval,
			Size:     size,
			Bitrate:  bitrate,
			Cover:    cover,
			Link:     fmt.Sprintf("https://y.qq.com/n/ryqq/songDetail/%s", mid),
			IsVIP:    item.Pay.PayPlay == 1,
			Extra:    extra,
		})
	}
	if len(songs) > 0 {
		qqCacheSet(keyword, songs)
	}
	debugQQFallback("ok", keyword, nil, len(songs))
	return songs, nil
}

// debugQQFallback 在设置 MUSIC_DL_DEBUG 时把兜底结果写到日志，便于排查线上问题。
func debugQQFallback(stage, keyword string, err error, count int) {
	if os.Getenv("MUSIC_DL_DEBUG") == "" {
		return
	}
	line := fmt.Sprintf("%s\t%s\tstage=%s\terr=%v\tn=%d\n", time.Now().Format("15:04:05.000"), keyword, stage, err, count)
	f, openErr := os.OpenFile(filepath.Join(os.TempDir(), "music-dl-qq-fallback.log"), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if openErr != nil {
		return
	}
	defer f.Close()
	_, _ = f.WriteString(line)
}

// searchQQAlbumFallback 是 QQ 专辑搜索的兜底实现。
func searchQQAlbumFallback(keyword string) ([]model.Playlist, error) {
	data, err := qqMusicuFallbackSearch(keyword, 2)
	if err != nil {
		return nil, err
	}
	var resp struct {
		Body struct {
			Album struct {
				List []qqFallbackAlbum `json:"list"`
			} `json:"album"`
		} `json:"body"`
	}
	if err := json.Unmarshal(data, &resp); err != nil {
		return nil, err
	}

	albums := make([]model.Playlist, 0, len(resp.Body.Album.List))
	for _, item := range resp.Body.Album.List {
		mid := strings.TrimSpace(item.AlbumMID)
		name := strings.TrimSpace(item.AlbumName)
		if mid == "" || name == "" {
			continue
		}
		albums = append(albums, model.Playlist{
			Source:     "qq",
			ID:         mid,
			Name:       name,
			Cover:      fmt.Sprintf("https://y.gtimg.cn/music/photo_new/T002R300x300M000%s.jpg", mid),
			TrackCount: item.SongCount,
			Creator:    strings.TrimSpace(item.SingerName),
			Link:       fmt.Sprintf("https://y.qq.com/n/ryqq/albumDetail/%s", mid),
			Extra: map[string]string{
				"type":         "album",
				"album_id":     strconv.FormatInt(item.AlbumID, 10),
				"album_mid":    mid,
				"publish_time": strings.TrimSpace(item.PublicTime),
			},
		})
	}
	return albums, nil
}
