package web

import (
	"sort"
	"strings"
	"unicode"

	"github.com/guohuiyuan/music-lib/model"

	"github.com/guohuiyuan/go-music-dl/core"
)

// 搜索相关性排序：各平台返回的顺序只代表平台自己的算法，混到一起后
// 常常出现「搜歌名，第一页却是一堆同名翻唱/杂项」。这里统一按关键词
// 命中程度重新排一遍，歌名精确命中的一定在最前面。

// searchMatchText 归一化正文：全半角、繁简、大小写统一，并去掉空白和标点，
// 只留字母、数字和汉字，便于做子串比对。
func searchMatchText(value string) string {
	value = strings.ToLower(core.NormalizeMatchText(value))
	var builder strings.Builder
	builder.Grow(len(value))
	for _, r := range value {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			builder.WriteRune(r)
		}
	}
	return builder.String()
}

// searchQueryTokens 把关键词按常见分隔符拆成若干片段，用于「歌名 + 歌手」这类多段查询。
func searchQueryTokens(keyword string) []string {
	replaced := strings.Map(func(r rune) rune {
		switch r {
		case ' ', '\t', '\n', '\r', '-', '–', '—', '/', '\\', '|', '_', '·', '.', ',', '，', '、', ';', '；', ':', '：', '+', '&':
			return ' '
		default:
			return r
		}
	}, keyword)
	parts := strings.Fields(replaced)
	tokens := make([]string, 0, len(parts))
	seen := make(map[string]struct{}, len(parts))
	for _, part := range parts {
		key := searchMatchText(part)
		if key == "" {
			continue
		}
		if _, exists := seen[key]; exists {
			continue
		}
		seen[key] = struct{}{}
		tokens = append(tokens, key)
	}
	if len(tokens) == 0 {
		if key := searchMatchText(keyword); key != "" {
			tokens = append(tokens, key)
		}
	}
	return tokens
}

// searchRelevanceScore 给一条结果打分：歌名命中权重最高，其次是歌手、专辑，
// 多关键词全部命中再加成，完全无关的条目会被压到最后。
func searchRelevanceScore(name, artist, album, key string, tokens []string) int {
	nameKey := searchMatchText(name)
	artistKey := searchMatchText(artist)
	albumKey := searchMatchText(album)
	all := nameKey + artistKey + albumKey

	score := 0
	if key != "" {
		switch {
		case nameKey == key:
			score += 1000
		case strings.HasPrefix(nameKey, key):
			score += 650
		case strings.Contains(nameKey, key):
			score += 480
		case artistKey == key:
			score += 360
		case strings.Contains(artistKey, key):
			score += 260
		case strings.Contains(all, key):
			score += 160
		}
	}

	matched := 0
	for _, token := range tokens {
		hit := false
		if strings.Contains(all, token) {
			hit = true
			matched++
		}
		if strings.Contains(nameKey, token) {
			score += 60
			hit = true
		}
		if strings.Contains(artistKey, token) {
			score += 40
			hit = true
		}
		if strings.Contains(albumKey, token) {
			score += 15
			hit = true
		}
		if !hit {
			score -= 15
		}
	}
	if len(tokens) > 1 && matched == len(tokens) {
		score += 240
	}
	// 已经完全对不上的条目，排到有命中的结果后面，但不丢，翻页还能看到。
	if key != "" && matched == 0 && !strings.Contains(all, key) {
		score -= 400
	}
	return score
}

// searchNoiseWords 常见干扰版本标识：伴奏 / 翻唱 / DJ 之类，用户搜歌名时通常不是想要的。
var searchNoiseWords = []string{
	"伴奏", "翻唱", "cover", "抖音", "remix", "dj", "beat", "纯音乐", "钢琴", "吉他",
	"和声", "铃声", "ktv", "片段", "加速", "慢速", "8d", "女声", "男声", "童声",
	"降调", "升调", "试听", "instrumental", "karaoke", "spedup", "slowed",
}

// noisePenalty 标题里带干扰版本字样时扣分；关键词本身就在搜这个词时不扣。
func noisePenalty(nameKey, queryKey string) int {
	penalty := 0
	for _, word := range searchNoiseWords {
		if !strings.Contains(nameKey, word) {
			continue
		}
		if strings.Contains(queryKey, word) {
			continue
		}
		penalty -= 200
	}
	return penalty
}

// rankSongsByRelevance 稳定排序：先按关键词命中程度，再按「多个平台都收录」的共识度，
// 最后保持平台交错后的原始顺序，避免打乱来源多样性。
func rankSongsByRelevance(songs []model.Song, keyword string) []model.Song {
	key := searchMatchText(keyword)
	tokens := searchQueryTokens(keyword)
	if key == "" || len(songs) < 2 {
		return songs
	}
	// 跨平台共识：同一首歌被越多平台收录，越可能是用户真正想找的那首。
	consensus := make(map[string]map[string]struct{}, len(songs))
	for i := range songs {
		group := searchMatchText(songs[i].Name) + "\x1f" + searchMatchText(songs[i].Artist)
		if consensus[group] == nil {
			consensus[group] = make(map[string]struct{}, 4)
		}
		consensus[group][songs[i].Source] = struct{}{}
	}
	type scored struct {
		index int
		score int
	}
	scores := make([]scored, len(songs))
	for i := range songs {
		nameKey := searchMatchText(songs[i].Name)
		group := nameKey + "\x1f" + searchMatchText(songs[i].Artist)
		crossSources := len(consensus[group])
		bonus := 0
		if crossSources > 1 {
			bonus = 90 * (crossSources - 1)
			if bonus > 270 {
				bonus = 270
			}
		}
		scores[i] = scored{
			index: i,
			score: searchRelevanceScore(songs[i].Name, songs[i].Artist, songs[i].Album, key, tokens) + bonus + noisePenalty(nameKey, key),
		}
	}
	sort.SliceStable(scores, func(a, b int) bool { return scores[a].score > scores[b].score })
	ranked := make([]model.Song, len(songs))
	for i, item := range scores {
		ranked[i] = songs[item.index]
	}
	return ranked
}

// rankPlaylistsByRelevance 歌单 / 专辑搜索结果同样按名称命中程度排序。
func rankPlaylistsByRelevance(playlists []model.Playlist, keyword string) []model.Playlist {
	key := searchMatchText(keyword)
	tokens := searchQueryTokens(keyword)
	if key == "" || len(playlists) < 2 {
		return playlists
	}
	type scored struct {
		index int
		score int
	}
	scores := make([]scored, len(playlists))
	for i := range playlists {
		scores[i] = scored{index: i, score: searchRelevanceScore(playlists[i].Name, playlists[i].Creator, "", key, tokens)}
	}
	sort.SliceStable(scores, func(a, b int) bool { return scores[a].score > scores[b].score })
	ranked := make([]model.Playlist, len(playlists))
	for i, item := range scores {
		ranked[i] = playlists[item.index]
	}
	return ranked
}
