package core

import (
	"strings"
	"testing"

	"github.com/guohuiyuan/music-lib/model"
)

func TestUnmUnwrapPackageURL(t *testing.T) {
	raw := "https://music.163.com/package/aHR0cDovL2JkLWVyLmt1d28uY24vcmVzb3VyY2UvMS5tcDM/186016.mp3"
	got := unmUnwrapPackageURL(raw)
	if got != "http://bd-er.kuwo.cn/resource/1.mp3" {
		t.Fatalf("unexpected unwrapped url: %q", got)
	}
	plain := "http://m10c.music.126.net/a.mp3?x=1"
	if unmUnwrapPackageURL(plain) != plain {
		t.Fatalf("plain url should be returned as-is")
	}
}

func TestUnmResolveNeteaseVIPSong(t *testing.T) {
	if !UnmAvailable() {
		t.Skip("UNM service not running")
	}
	direct, err := UnmResolveURL("186016", 320000)
	if err != nil {
		t.Fatalf("resolve via UNM failed: %v", err)
	}
	if !strings.HasPrefix(direct, "http") {
		t.Fatalf("unexpected url: %q", direct)
	}
	t.Logf("UNM direct url: %s", direct)
}

func TestNeteaseDownloadFuncFallsBackToUnm(t *testing.T) {
	if !UnmAvailable() {
		t.Skip("UNM service not running")
	}
	resolve := GetDownloadFuncWithQuality("netease", "")
	if resolve == nil {
		t.Fatal("netease resolver is nil")
	}
	song := &model.Song{Source: "netease", ID: "186016", Name: "晴天", Artist: "周杰伦"}
	value, err := resolve(song)
	if err != nil {
		t.Fatalf("netease resolve failed: %v", err)
	}
	if strings.TrimSpace(value) == "" {
		t.Fatal("netease resolve returned empty url")
	}
	t.Logf("netease resolver url: %s", value)
}