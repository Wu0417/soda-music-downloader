// Command plugin-lxkuwo 是酷我直链源插件：搜索走搜索接口，播放/下载走直链接口，
// 不需要任何 Cookie。取流思路与 lx-music-source / Meting 的 kuwo 实现一致。
//
// 插件协议：stdin 读一行 JSON 请求，stdout 写一行 JSON 响应。
package main

import (
	"encoding/json"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var client = &http.Client{Timeout: 10 * time.Second}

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

var (
	reRID      = regexp.MustCompile(`'MUSICRID':'(MUSIC_\d+)'`)
	reName     = regexp.MustCompile(`'SONGNAME':'([^']*)'`)
	reArtist   = regexp.MustCompile(`'ARTIST':'([^']*)'`)
	reAlbum    = regexp.MustCompile(`'ALBUM':'([^']*)'`)
	reDuration = regexp.MustCompile(`'DURATION':'(\d+)'`)
	rePic      = regexp.MustCompile(`'web_albumpic_short':'([^']*)'`)
)

// decodeEscapes 还原接口里的 \uXXXX / \\ 转义，酷我偶尔会返回转义后的文本。
func decodeEscapes(value string) string {
	if !strings.Contains(value, "\\") {
		return value
	}
	var builder strings.Builder
	for i := 0; i < len(value); i++ {
		if value[i] != '\\' || i+1 >= len(value) {
			builder.WriteByte(value[i])
			continue
		}
		next := value[i+1]
		switch next {
		case 'u':
			if i+5 < len(value) {
				if code, err := strconv.ParseInt(value[i+2:i+6], 16, 32); err == nil {
					builder.WriteRune(rune(code))
					i += 5
					continue
				}
			}
			builder.WriteByte(value[i])
		case '\\', '\'':
			builder.WriteByte(next)
			i++
		default:
			builder.WriteByte(value[i])
		}
	}
	return builder.String()
}

func cleanText(value string) string {
	// 偶尔是双重转义（\\u0026），多解两层即可还原。
	for i := 0; i < 3; i++ {
		next := decodeEscapes(value)
		if next == value {
			break
		}
		value = next
	}
	value = html.UnescapeString(strings.ReplaceAll(value, "&nbsp;", " "))
	return strings.TrimSpace(value)
}

func search(keyword string) ([]outSong, error) {
	query := url.Values{}
	query.Set("all", keyword)
	query.Set("ft", "music")
	query.Set("itemset", "web_2013")
	query.Set("client", "kt")
	query.Set("pn", "0")
	query.Set("rn", "30")
	query.Set("rformat", "json")
	query.Set("encoding", "utf8")
	req, err := http.NewRequest(http.MethodGet, "http://search.kuwo.cn/r.s?"+query.Encode(), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) SodaMusicDownloader")
	req.Header.Set("Referer", "http://www.kuwo.cn/")
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("酷我搜索返回 %d", resp.StatusCode)
	}
	// 酷我返回的是单引号伪 JSON，按条目切块后取字段，比整段替换引号更稳。
	chunks := strings.Split(string(body), "'MUSICRID':")
	songs := make([]outSong, 0, 30)
	for _, chunk := range chunks[1:] {
		segment := "'MUSICRID':" + chunk
		if end := strings.Index(segment[12:], "'MUSICRID':"); end > 0 {
			segment = segment[:end+12]
		}
		rid := reRID.FindStringSubmatch(segment)
		name := reName.FindStringSubmatch(segment)
		if len(rid) == 0 || len(name) == 0 {
			continue
		}
		song := outSong{
			ID:   rid[1],
			Name: cleanText(name[1]),
			Ext:  "mp3",
			Link: "http://www.kuwo.cn/play_detail/" + strings.TrimPrefix(rid[1], "MUSIC_"),
		}
		if m := reArtist.FindStringSubmatch(segment); len(m) > 0 {
			song.Artist = cleanText(m[1])
		}
		if m := reAlbum.FindStringSubmatch(segment); len(m) > 0 {
			song.Album = cleanText(m[1])
		}
		if m := reDuration.FindStringSubmatch(segment); len(m) > 0 {
			fmt.Sscanf(m[1], "%d", &song.Duration)
		}
		if m := rePic.FindStringSubmatch(segment); len(m) > 0 && strings.TrimSpace(m[1]) != "" {
			song.Cover = "https://img4.kuwo.cn/star/albumcover/" + strings.TrimSpace(m[1])
		}
		if song.Name == "" {
			continue
		}
		songs = append(songs, song)
	}
	if len(songs) == 0 {
		return nil, fmt.Errorf("酷我没有搜到结果")
	}
	return songs, nil
}

// directURL 取直链：convert_url3 返回 JSON，失败再退回纯文本接口。
func directURL(rid string) (string, error) {
	if !strings.HasPrefix(rid, "MUSIC_") {
		rid = "MUSIC_" + rid
	}
	base := "http://antiserver.kuwo.cn/anti.s?format=mp3&response=url&rid=" + url.QueryEscape(rid)
	tryJSON := base + "&type=convert_url3"
	req, _ := http.NewRequest(http.MethodGet, tryJSON, nil)
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) SodaMusicDownloader")
	if resp, err := client.Do(req); err == nil {
		var payload struct {
			Code int    `json:"code"`
			URL  string `json:"url"`
		}
		decodeErr := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&payload)
		resp.Body.Close()
		if decodeErr == nil && payload.URL != "" {
			return payload.URL, nil
		}
	}
	req2, _ := http.NewRequest(http.MethodGet, base+"&type=convert_url", nil)
	req2.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) SodaMusicDownloader")
	resp, err := client.Do(req2)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4096))
	if err != nil {
		return "", err
	}
	link := strings.TrimSpace(string(body))
	if strings.HasPrefix(link, "http") {
		return link, nil
	}
	return "", fmt.Errorf("酷我没有返回可播放地址")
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
		link, err := directURL(strings.TrimSpace(req.Song.ID))
		if err != nil {
			result = map[string]string{"error": err.Error()}
		} else {
			result = map[string]any{"url": link, "ext": "mp3"}
		}
	default:
		result = map[string]string{"error": "不支持的动作 " + req.Action}
	}
	encoder := json.NewEncoder(os.Stdout)
	encoder.SetEscapeHTML(false)
	_ = encoder.Encode(result)
}
