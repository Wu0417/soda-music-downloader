package core

import (
	"testing"
	"time"
)

func TestCookieHeaderHasLogin(t *testing.T) {
	if !cookieHeaderHasLogin("foo=1; SESSDATA=abc", nil) {
		t.Fatal("应当识别出 SESSDATA")
	}
	if !cookieHeaderHasLogin("qm_keyst=x", []string{"qm_keyst"}) {
		t.Fatal("应当识别出平台自定义登录字段")
	}
	if cookieHeaderHasLogin("ttwid=x; lang=zh", nil) {
		t.Fatal("没有登录字段不应判定为已登录")
	}
}

func TestPickBestCookieCandidatePrefersLoginThenLatency(t *testing.T) {
	now := time.Now()
	best, ok := pickBestCookieCandidate([]cookieCandidate{
		{Origin: "web", Cookie: "ttwid=only", Reachable: true, Latency: 20 * time.Millisecond},
		{Origin: "browser", Cookie: "SESSDATA=x", Reachable: true, Latency: 300 * time.Millisecond, HasLogin: true},
		{Origin: "client", Cookie: "SESSDATA=y", Reachable: true, Latency: 120 * time.Millisecond, HasLogin: true},
	}, now)
	if !ok {
		t.Fatal("应当选出候选")
	}
	if best.Origin != "client" {
		t.Fatalf("应优先登录态里延迟最低的，实际 %s", best.Origin)
	}
}

func TestPickBestCookieCandidateSkipsExpired(t *testing.T) {
	if _, ok := pickBestCookieCandidate([]cookieCandidate{
		{Origin: "web", Cookie: "SESSDATA=x", ExpiresAt: time.Now().Add(-time.Minute)},
	}, time.Now()); ok {
		t.Fatal("过期 Cookie 不应被选中")
	}
}

func TestHostMatches(t *testing.T) {
	domains := []string{"y.qq.com", "qq.com"}
	cases := map[string]bool{
		".y.qq.com":    true,
		"u.y.qq.com":   true,
		"qq.com":       true,
		"music.qq.com": true,
		"notqq.com":    false,
		"qishui.com":   false,
	}
	for host, want := range cases {
		if got := hostMatches(host, domains); got != want {
			t.Fatalf("hostMatches(%q)=%v，期望 %v", host, got, want)
		}
	}
}