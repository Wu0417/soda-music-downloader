package core

import (
	"testing"
	"time"
)

func TestSodaCookieHasLogin(t *testing.T) {
	if !sodaCookieHasLogin("foo=1; sessionid=abc; bar=2") {
		t.Fatal("应当识别出 sessionid 登录态")
	}
	if sodaCookieHasLogin("ttwid=x; odin_tt=y") {
		t.Fatal("没有登录态字段时不应判定为已登录")
	}
}

func TestPickBestSodaCookie(t *testing.T) {
	now := time.Now()
	candidates := []SodaCookieCandidate{
		{Source: "client", Cookie: "sessionid=c; tt=1", ExpiresAt: now.Add(48 * time.Hour), Reachable: true, Latency: 300 * time.Millisecond},
		{Source: "web", Cookie: "sessionid=w; tt=1", ExpiresAt: now.Add(2 * time.Hour), Reachable: true, Latency: 90 * time.Millisecond},
		{Source: "other", Cookie: "sessionid=o", Reachable: false, Latency: 10 * time.Millisecond},
	}

	best, ok := PickBestSodaCookie(candidates)
	if !ok {
		t.Fatal("应当选出候选")
	}
	if best.Source != "web" {
		t.Fatalf("应当选延迟最低的 web 候选，实际 %s", best.Source)
	}
}

func TestPickBestSodaCookieSkipsExpired(t *testing.T) {
	past := time.Now().Add(-time.Hour)
	best, ok := PickBestSodaCookie([]SodaCookieCandidate{
		{Source: "client", Cookie: "sessionid=a", ExpiresAt: past, Reachable: true},
	})
	if ok {
		t.Fatalf("已过期的 Cookie 不应被选中：%+v", best)
	}
}

func TestPickBestSodaCookiePrefersLogin(t *testing.T) {
	best, ok := PickBestSodaCookie([]SodaCookieCandidate{
		{Source: "web", Cookie: "ttwid=only", Reachable: true, Latency: 20 * time.Millisecond},
		{Source: "client", Cookie: "sessionid=x", Reachable: true, Latency: 200 * time.Millisecond},
	})
	if !ok || best.Source != "client" {
		t.Fatalf("应优先带登录态的 Cookie，实际 %+v", best)
	}
}