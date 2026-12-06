package core

import (
	"strings"
	"testing"
	"time"
)

func sodaMicros(t time.Time) int64 {
	return (t.Unix()+sodaCookieEpochOffsetSeconds)*1_000_000 + int64(t.Nanosecond())/1000
}

func TestBuildSodaClientCookieFiltersAndJoins(t *testing.T) {
	now := time.Date(2026, 12, 6, 12, 0, 0, 0, time.UTC)
	rows := []sodaClientCookieRow{
		{Name: "sessionid", Value: "abc123", Expires: sodaMicros(now.Add(48 * time.Hour))},
		{Name: "ttwid", Value: "tt", Expires: sodaMicros(now.Add(300 * time.Hour))},
		{Name: "expired", Value: "gone", Expires: sodaMicros(now.Add(-time.Hour))},
		{Name: "empty", Value: "   "},
		{Name: "  ", Value: "nameless"},
		{Name: "session_cookie", Value: "keep"},
	}

	result := buildSodaClientCookie(`C:\x\Cookies`, rows, now)

	if result.Count != 3 {
		t.Fatalf("count = %d, want 3", result.Count)
	}
	want := "session_cookie=keep; sessionid=abc123; ttwid=tt"
	if result.Cookie != want {
		t.Fatalf("cookie = %q, want %q", result.Cookie, want)
	}
	if strings.Contains(result.Cookie, "gone") {
		t.Fatal("expired cookie should be dropped")
	}
	if !result.ExpiresAt.Equal(now.Add(48 * time.Hour).UTC()) {
		t.Fatalf("expires = %s, want earliest live expiry", result.ExpiresAt)
	}
}

func TestBuildSodaClientCookieAllExpired(t *testing.T) {
	now := time.Now()
	rows := []sodaClientCookieRow{{Name: "a", Value: "b", Expires: sodaMicros(now.Add(-time.Minute))}}
	result := buildSodaClientCookie("p", rows, now)
	if result.Count != 0 || result.Cookie != "" {
		t.Fatalf("expected empty result, got %+v", result)
	}
}