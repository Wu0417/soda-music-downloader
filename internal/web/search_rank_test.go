package web

import (
	"testing"

	"github.com/guohuiyuan/music-lib/model"
)

func TestRankSongsByRelevancePutsExactTitleFirst(t *testing.T) {
	songs := []model.Song{
		{Name: "晴天 (翻唱版)", Artist: "某翻唱", Source: "a"},
		{Name: "雨过天晴", Artist: "别的歌手", Source: "b"},
		{Name: "晴天", Artist: "周杰伦", Source: "c"},
		{Name: "晴天", Artist: "周杰伦", Album: "叶惠美", Source: "d"},
		{Name: "晴天 周杰伦", Artist: "周杰伦", Source: "e"},
	}
	ranked := rankSongsByRelevance(songs, "晴天 周杰伦")
	if len(ranked) != len(songs) {
		t.Fatalf("ranked length = %d, want %d", len(ranked), len(songs))
	}
	if ranked[0].Source != "e" {
		t.Fatalf("top result source = %q, want exact multi-keyword hit \"e\"", ranked[0].Source)
	}
	// 明显不相关的「雨过天晴」不应排在精确命中之前。
	last := ranked[len(ranked)-1]
	if last.Name != "雨过天晴" {
		t.Fatalf("last result = %q, want unrelated song pushed to the end", last.Name)
	}
}

func TestRankSongsByRelevanceKeepsOrderWhenKeywordEmpty(t *testing.T) {
	songs := []model.Song{{Name: "A", Source: "a"}, {Name: "B", Source: "b"}}
	ranked := rankSongsByRelevance(songs, "   ")
	if ranked[0].Source != "a" || ranked[1].Source != "b" {
		t.Fatalf("empty keyword should keep original order, got %v", []string{ranked[0].Source, ranked[1].Source})
	}
}

func TestSearchMatchTextFoldsWidthAndTraditional(t *testing.T) {
	if got := searchMatchText("晴天 (Live)"); got != "晴天live" {
		t.Fatalf("searchMatchText = %q, want 晴天live", got)
	}
	if got := searchMatchText("周傑倫"); got != "周杰伦" {
		t.Fatalf("searchMatchText traditional = %q, want 周杰伦", got)
	}
}

func TestRankPlaylistsByRelevance(t *testing.T) {
	playlists := []model.Playlist{
		{Name: "华语流行合集", Source: "a"},
		{Name: "晴天", Creator: "周杰伦", Source: "b"},
	}
	ranked := rankPlaylistsByRelevance(playlists, "晴天")
	if ranked[0].Source != "b" {
		t.Fatalf("top playlist = %q, want b", ranked[0].Source)
	}
}