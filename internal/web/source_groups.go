package web

import (
	"sort"

	"github.com/guohuiyuan/go-music-dl/core"
	"github.com/guohuiyuan/music-lib/model"
)

// 搜索结果按「单个源」分块输出。
// 多源搜索时同一首歌 / 同一个歌单会被多个源各自返回一份，平铺在一起看就是
// 一堆长得一样的卡片。现在按来源分组：每个源各占一块，块内再去重，
// 这样既不会漏掉某个源独有的条目，也不会把不同源的结果混在一起让人数不清。

type songSourceGroup struct {
	Source string
	Label  string
	Count  int
	Songs  []model.Song
}

type playlistSourceGroup struct {
	Source    string
	Label     string
	Count     int
	Playlists []model.Playlist
}

func sourceRankMap(order []string) map[string]int {
	rank := make(map[string]int, len(order))
	for i, s := range order {
		if _, ok := rank[s]; !ok {
			rank[s] = i
		}
	}
	return rank
}

func sourceLabel(source string) string {
	if source == "" {
		return ""
	}
	if desc := core.GetSourceDescription(source); desc != "" {
		return desc
	}
	return source
}

// orderSongsBySources 按搜索源选择顺序重排，保证同一个源的条目连续。
func orderSongsBySources(songs []model.Song, order []string) []model.Song {
	if len(songs) < 2 {
		return songs
	}
	rank := sourceRankMap(order)
	appear := make(map[string]int, len(rank))
	next := len(rank)
	rankOf := func(source string) int {
		if r, ok := rank[source]; ok {
			return r
		}
		if r, ok := appear[source]; ok {
			return r
		}
		appear[source] = next
		next++
		return appear[source]
	}
	out := make([]model.Song, len(songs))
	copy(out, songs)
	sort.SliceStable(out, func(i, j int) bool {
		return rankOf(out[i].Source) < rankOf(out[j].Source)
	})
	return out
}

func orderPlaylistsBySources(items []model.Playlist, order []string) []model.Playlist {
	if len(items) < 2 {
		return items
	}
	rank := sourceRankMap(order)
	appear := make(map[string]int, len(rank))
	next := len(rank)
	rankOf := func(source string) int {
		if r, ok := rank[source]; ok {
			return r
		}
		if r, ok := appear[source]; ok {
			return r
		}
		appear[source] = next
		next++
		return appear[source]
	}
	out := make([]model.Playlist, len(items))
	copy(out, items)
	sort.SliceStable(out, func(i, j int) bool {
		return rankOf(out[i].Source) < rankOf(out[j].Source)
	})
	return out
}

func groupSongsBySource(songs []model.Song) []songSourceGroup {
	if len(songs) == 0 {
		return nil
	}
	groups := make([]songSourceGroup, 0, 4)
	index := make(map[string]int, 4)
	for _, song := range songs {
		pos, ok := index[song.Source]
		if !ok {
			pos = len(groups)
			index[song.Source] = pos
			groups = append(groups, songSourceGroup{
				Source: song.Source,
				Label:  sourceLabel(song.Source),
			})
		}
		groups[pos].Songs = append(groups[pos].Songs, song)
		groups[pos].Count = len(groups[pos].Songs)
	}
	if len(groups) == 1 {
		// 只有一个源时不必再插分组标题，列表保持原样。
		groups[0].Source = ""
		groups[0].Label = ""
	}
	return groups
}

func groupPlaylistsBySource(items []model.Playlist) []playlistSourceGroup {
	if len(items) == 0 {
		return nil
	}
	groups := make([]playlistSourceGroup, 0, 4)
	index := make(map[string]int, 4)
	for _, item := range items {
		pos, ok := index[item.Source]
		if !ok {
			pos = len(groups)
			index[item.Source] = pos
			groups = append(groups, playlistSourceGroup{
				Source: item.Source,
				Label:  sourceLabel(item.Source),
			})
		}
		groups[pos].Playlists = append(groups[pos].Playlists, item)
		groups[pos].Count = len(groups[pos].Playlists)
	}
	if len(groups) == 1 {
		groups[0].Source = ""
		groups[0].Label = ""
	}
	return groups
}