// Command plugin-audius 是 Audius 音乐源的插件实现（完整曲目，无需 Cookie）。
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

const appName = "SodaMusicDownloader"

var client = &http.Client{Timeout: 7 * time.Second}

type request struct {
	Action  string `json:"action"`
	Keyword string `json:"keyword"`
	Song    struct {
		ID     string            `json:"id"`
		Name   string            `json:"name"`
		Artist string            `json:"artist"`
		Ext    string            `json:"ext"`
		Link   string            `json:"link"`
		Extra  map[string]string `json:"extra"`
	} `json:"song"`
}

type outSong struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Artist   string `json:"artist"`
	Album    string `json:"album"`
	Duration int    `json:"duration"`
	Cover    string `json:"cover"`
	Ext      string `json:"ext"`
	Link     string `json:"link"`
	Bitrate  int    `json:"bitrate"`
}

func getJSON(target string, out any) error {
	req, err := http.NewRequest(http.MethodGet, target, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) SodaMusicDownloader")
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("Audius 返回 %d", resp.StatusCode)
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

func discoveryHost() (string, error) {
	var payload struct {
		Data []string `json:"data"`
	}
	if err := getJSON("https://api.audius.co", &payload); err != nil {
		return "", err
	}
	if len(payload.Data) == 0 {
		return "", fmt.Errorf("Audius 发现节点为空")
	}
	return payload.Data[0], nil
}

func search(keyword string) ([]outSong, error) {
	host, err := discoveryHost()
	if err != nil {
		return nil, err
	}
	query := url.Values{}
	query.Set("query", keyword)
	query.Set("app_name", appName)
	query.Set("limit", "20")

	var payload struct {
		Data []struct {
			ID        string `json:"id"`
			Title     string `json:"title"`
			Duration  int    `json:"duration"`
			Permalink string `json:"permalink"`
			User      struct {
				Name string `json:"name"`
			} `json:"user"`
			Artwork struct {
				Small string `json:"150x150"`
				Large string `json:"480x480"`
			} `json:"artwork"`
		} `json:"data"`
	}
	if err := getJSON(host+"/v1/tracks/search?"+query.Encode(), &payload); err != nil {
		return nil, err
	}

	songs := make([]outSong, 0, len(payload.Data))
	for _, track := range payload.Data {
		name := strings.TrimSpace(track.Title)
		if track.ID == "" || name == "" {
			continue
		}
		cover := strings.TrimSpace(track.Artwork.Large)
		if cover == "" {
			cover = strings.TrimSpace(track.Artwork.Small)
		}
		artist := strings.TrimSpace(track.User.Name)
		if artist == "" {
			artist = "Audius"
		}
		songs = append(songs, outSong{
			ID:       track.ID,
			Name:     name,
			Artist:   artist,
			Duration: track.Duration,
			Cover:    cover,
			Ext:      "mp3",
			Link:     "https://audius.co" + track.Permalink,
			Bitrate:  320,
		})
	}
	return songs, nil
}

func songURL(id string) (map[string]any, error) {
	if strings.TrimSpace(id) == "" {
		return nil, fmt.Errorf("缺少歌曲 id")
	}
	host, err := discoveryHost()
	if err != nil {
		return nil, err
	}
	return map[string]any{
		"url": host + "/v1/tracks/" + url.PathEscape(id) + "/stream?app_name=" + appName,
		"ext": "mp3",
	}, nil
}

func main() {
	var req request
	decoder := json.NewDecoder(os.Stdin)
	if err := decoder.Decode(&req); err != nil {
		json.NewEncoder(os.Stdout).Encode(map[string]string{"error": "请求解析失败: " + err.Error()})
		return
	}
	var result any
	var err error
	switch req.Action {
	case "search":
		var songs []outSong
		songs, err = search(strings.TrimSpace(req.Keyword))
		result = map[string]any{"songs": songs}
	case "url":
		result, err = songURL(req.Song.ID)
	default:
		err = fmt.Errorf("不支持的动作 %s", req.Action)
	}
	if err != nil {
		result = map[string]string{"error": err.Error()}
	}
	encoder := json.NewEncoder(os.Stdout)
	encoder.SetEscapeHTML(false)
	_ = encoder.Encode(result)
}
