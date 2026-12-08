package core

import (
	"sort"
	"strconv"
	"strings"
	"unicode"

	"github.com/guohuiyuan/music-lib/model"
)

// 去重策略说明：
//  1. 同一个「源视图」内部去重（Source 相同才比较），避免把不同源的条目吞掉，
//     这样每个源 tab 依然完整、每个源的平台覆盖也不变。
//  2. 判定「同一首」用 歌名(规范化) + 主歌手(规范化) + 版本标记 + 时长档位，
//     而不是只比歌名：同曲不同版本（Live/伴奏/Remix/加速…）都会被保留。
//  3. 时长差异超过 6 秒视为不同版本；任一方没时长时按同名同歌手合并。
//  4. 命中重复时保留「更能用」的那条：无损 > 码率更高 > 体积更大 > 非 VIP > 有封面。

// 会改变作品本身的版本标记：出现任一标记就不再和纯净版合并。
var versionMarkers = []string{
	"伴奏", "纯音乐", "instrumental", "inst.", "off vocal", "karaoke", "ktv",
	"live", "现场", "演唱会", "remix", "混音", "dj", "加速", "降速", "慢速",
	"slowed", "sped up", "0.8x", "1.2x", "1.5x", "8d", "铃声", "ringtone",
	"翻唱", "cover", "女声", "男声", "童声", "对唱", "合唱", "清唱", "acapella",
	"demo", "试听", "片段", "剪辑", "钢琴版", "吉他版", "dj版", "抖音",
}

func normalizeText(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	var b strings.Builder
	b.Grow(len(s))
	lastSpace := false
	for _, r := range s {
		switch {
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			b.WriteRune(r)
			lastSpace = false
		case unicode.IsSpace(r) || r == '-' || r == '_' || r == '·':
			if !lastSpace && b.Len() > 0 {
				b.WriteRune(' ')
				lastSpace = true
			}
		default:
			// 标点、括号、emoji 等一律丢弃，避免「(Live)」「【】」造成伪差异
		}
	}
	return strings.TrimSpace(b.String())
}

// versionTags 抽出版本标记集合（排序后拼接），用于区分同名的不同版本。
func versionTags(s string) string {
	low := strings.ToLower(s)
	var hit []string
	for _, m := range versionMarkers {
		if strings.Contains(low, m) {
			hit = append(hit, m)
		}
	}
	if len(hit) == 0 {
		return ""
	}
	sort.Strings(hit)
	return strings.Join(hit, ",")
}

// primaryArtist 取第一个歌手并规范化：多歌手用 、/&/feat 等分隔时只看第一位，
// 因为不同平台「A、B」与「A / B」写法不一致，比全量歌手更容易判定为同一首。
func primaryArtist(s string) string {
	if s == "" {
		return ""
	}
	cut := s
	for _, sep := range []string{"、", "/", "&", ";", "；", "feat.", "feat ", " ft.", " ft ", " with ", " x ", "×", "，", ","} {
		if idx := strings.Index(strings.ToLower(cut), sep); idx > 0 {
			cut = cut[:idx]
		}
	}
	return normalizeText(cut)
}

// durationBucket 把时长折算成 6 秒一档，避开各平台 1~3 秒的取整误差。
func durationBucket(d int) string {
	if d <= 0 {
		return "?"
	}
	return strconv.Itoa(d / 6)
}

func artistSet(s string) map[string]bool {
	set := make(map[string]bool, 4)
	for _, part := range strings.FieldsFunc(strings.ToLower(s), func(r rune) bool {
		switch r {
		case '、', '/', '&', ';', '；', '，', ',', '|', '+', '·':
			return true
		}
		return false
	}) {
		part = strings.ReplaceAll(part, "feat.", " ")
		part = strings.ReplaceAll(part, "feat", " ")
		part = strings.ReplaceAll(part, "ft.", " ")
		for _, piece := range strings.Split(part, " ") {
			if v := normalizeText(piece); v != "" {
				set[v] = true
			}
		}
	}
	if len(set) == 0 {
		if v := normalizeText(s); v != "" {
			set[v] = true
		}
	}
	return set
}

func artistsOverlap(a, b map[string]bool) bool {
	if len(a) == 0 || len(b) == 0 {
		return true
	}
	for name := range a {
		if b[name] {
			return true
		}
	}
	return false
}

// durationCompatible：任一方没时长就按同名同歌手合并；都有时长时容忍 6 秒误差。
func durationCompatible(a, b int) bool {
	if a <= 0 || b <= 0 {
		return true
	}
	d := a - b
	if d < 0 {
		d = -d
	}
	return d <= 6
}

// songGroupKey 只放「一定不同就不是同一首」的字段（源、歌名、版本标记），
// 歌手与时长留到候选比较里做模糊判断：不同平台写法差异很大，
// 放进 key 会让同一首歌因为歌手顺序不同而漏合并。
func songGroupKey(song model.Song) string {
	name := normalizeText(song.Name)
	if name == "" {
		name = normalizeText(song.Link)
	}
	// 版本标记只看歌名：专辑名里常有「合唱篇」「Live 精选」这类词，
	// 混进来会让同一首歌因为所在专辑不同而漏合并。
	// 带 Source：搜索结果已按源分块展示，去重只在一个源内部做，
	// 避免把某个源独有的条目合并掉，也不会让各源的数量对不上。
	return song.Source + "\x00" + name + "\x00" + versionTags(song.Name)
}

func losslessExt(ext string) bool {
	switch strings.ToLower(strings.TrimSpace(strings.TrimPrefix(ext, "."))) {
	case "flac", "wav", "ape", "alac", "dsf":
		return true
	}
	return false
}

// betterSong 判断 a 是否比 b 更值得保留。
func betterSong(a, b model.Song) bool {
	al, bl := losslessExt(a.Ext), losslessExt(b.Ext)
	if al != bl {
		return al
	}
	if a.Bitrate != b.Bitrate {
		return a.Bitrate > b.Bitrate
	}
	if a.Size != b.Size {
		return a.Size > b.Size
	}
	if a.Duration != b.Duration {
		return a.Duration > b.Duration
	}
	if a.IsVIP != b.IsVIP {
		return !a.IsVIP
	}
	if (a.Cover != "") != (b.Cover != "") {
		return a.Cover != ""
	}
	// 同等条件下优先保留插件自身的结果（能直接取到直链）。
	return strings.TrimSpace(a.Extra["lx_source"]) == ""
}

// DedupeSongs 在同一源视图内合并重复曲目，保留质量更好的那条。
func DedupeSongs(songs []model.Song) []model.Song {
	if len(songs) < 2 {
		return songs
	}
	groups := make(map[string][]int, len(songs))
	out := make([]model.Song, 0, len(songs))
	for _, song := range songs {
		key := songGroupKey(song)
		artists := artistSet(song.Artist)
		merged := false
		for _, pos := range groups[key] {
			if !artistsOverlap(artists, artistSet(out[pos].Artist)) {
				continue
			}
			// 时长只用来挑「更像正式版」的那条，不再作为保留条件：
			// 同名同歌手的条目对用户就是同一首，各平台时长差十几秒很常见，
			// 不同场次的 Live 也宁可合并成一条，避免列表里出现一模一样的两行。
			if betterSong(song, out[pos]) {
				out[pos] = song
			}
			merged = true
			break
		}
		if merged {
			continue
		}
		groups[key] = append(groups[key], len(out))
		out = append(out, song)
	}
	return out
}

// DedupePlaylists 合并同一源视图内的重复歌单/专辑（同源 + 同名 + 同创建者）。
func DedupePlaylists(items []model.Playlist) []model.Playlist {
	if len(items) < 2 {
		return items
	}
	index := make(map[string]int, len(items))
	out := make([]model.Playlist, 0, len(items))
	for _, item := range items {
		name := normalizeText(item.Name)
		creator := normalizeText(item.Creator)
		key := item.Source + "\x00" + name + "\x00" + creator
		if name == "" {
			key = "raw\x00" + item.Source + "\x00" + item.ID
		}
		if pos, ok := index[key]; ok {
			if betterPlaylist(item, out[pos]) {
				out[pos] = item
			}
			continue
		}
		index[key] = len(out)
		out = append(out, item)
	}
	return out
}

func betterPlaylist(a, b model.Playlist) bool {
	if a.TrackCount != b.TrackCount {
		return a.TrackCount > b.TrackCount
	}
	if (a.Cover != "") != (b.Cover != "") {
		return a.Cover != ""
	}
	return a.PlayCount > b.PlayCount
}