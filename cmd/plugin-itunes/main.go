// Command plugin-itunes 是 iTunes / Apple Music 目录源的插件实现（30 秒试听，无需 Cookie）。
//
// 插件协议：stdin 读一行 JSON 请求，stdout 写一行 JSON 响应。
package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

var client = &http.Client{Timeout: 8 * time.Second}

type request struct {
	Action  string `json:"action"`
	Keyword string `json:"keyword"`
	Song    struct {
		ID    string            `json:"id"`
		Extra map[string]string `json:"extra"`
	} `json:"song"`
}

type outSong struct {
	ID       string            `json:"id"`
	Name     string            `json:"name"`
	Artist   string            `json:"artist"`
	Album    string            `json:"album"`
	Duration int               `json:"duration"`
	Cover    string            `json:"cover"`
	Ext      string            `json:"ext"`
	Link     string            `json:"link"`
	Extra    map[string]string `json:"extra,omitempty"`
}

type itunesResponse struct {
	ResultCount int `json:"resultCount"`
	Results     []struct {
		TrackID         int    `json:"trackId"`
		TrackName       string `json:"trackName"`
		ArtistName      string `json:"artistName"`
		CollectionName  string `json:"collectionName"`
		TrackTimeMillis int64  `json:"trackTimeMillis"`
		ArtworkURL100   string `json:"artworkUrl100"`
		PreviewURL      string `json:"previewUrl"`
		TrackViewURL    string `json:"trackViewUrl"`
	} `json:"results"`
}

func lookup(term, country string) ([]outSong, error) {
	query := url.Values{}
	query.Set("term", term)
	query.Set("media", "music")
	query.Set("entity", "song")
	query.Set("limit", "25")
	if country != "" {
		query.Set("country", country)
	}
	req, err := http.NewRequest(http.MethodGet, "https://itunes.apple.com/search?"+query.Encode(), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) SodaMusicDownloader")
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("iTunes 返回 %d", resp.StatusCode)
	}
	var payload itunesResponse
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return nil, err
	}
	songs := make([]outSong, 0, len(payload.Results))
	for _, item := range payload.Results {
		preview := strings.TrimSpace(item.PreviewURL)
		name := strings.TrimSpace(item.TrackName)
		if preview == "" || name == "" || item.TrackID == 0 {
			continue
		}
		songs = append(songs, outSong{
			ID:       fmt.Sprintf("%d", item.TrackID),
			Name:     name,
			Artist:   strings.TrimSpace(item.ArtistName),
			Album:    strings.TrimSpace(item.CollectionName),
			Duration: int(item.TrackTimeMillis / 1000),
			Cover:    strings.Replace(item.ArtworkURL100, "100x100", "600x600", 1),
			Ext:      "m4a",
			Link:     strings.TrimSpace(item.TrackViewURL),
			Extra:    map[string]string{"preview": preview},
		})
	}
	return songs, nil
}

func search(keyword string) ([]outSong, error) {
	// 中文歌在国内区常常搜不到，先试台区，再退回不带国家。
	for _, country := range []string{"TW", "HK", ""} {
		songs, err := lookup(keyword, country)
		if err == nil && len(songs) > 0 {
			return songs, nil
		}
		if err != nil && country == "" {
			return nil, err
		}
	}
	return nil, fmt.Errorf("iTunes 没有搜到结果")
}

func main() {
	var req request
	if err := json.NewDecoder(os.Stdin).Decode(&req); err != nil {
		json.NewEncoder(os.Stdout).Encode(map[string]string{"error": "请求解析失败: " + err.Error()})
		return
	}
	var result any
	switch req.Action {
	case "search":
		songs, err := search(strings.TrimSpace(req.Keyword))
		if err != nil {
			result = map[string]string{"error": err.Error()}
		} else {
			result = map[string]any{"songs": songs}
		}
	case "url":
		preview := strings.TrimSpace(req.Song.Extra["preview"])
		if preview == "" {
			result = map[string]string{"error": "这条结果没有试听地址"}
		} else {
			result = map[string]string{"url": preview, "ext": "m4a"}
		}
	default:
		result = map[string]string{"error": "不支持的动作 " + req.Action}
	}
	encoder := json.NewEncoder(os.Stdout)
	encoder.SetEscapeHTML(false)
	_ = encoder.Encode(result)
}
