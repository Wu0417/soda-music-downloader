package web

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func TestGitHubRepoFromURLAndProxyURL(t *testing.T) {
	owner, repo, err := githubRepoFromURL("https://github.com/guohuiyuan/go-music-dl.git")
	if err != nil {
		t.Fatalf("githubRepoFromURL returned error: %v", err)
	}
	if owner != "guohuiyuan" || repo != "go-music-dl" {
		t.Fatalf("repo parse mismatch: owner=%q repo=%q", owner, repo)
	}

	got := proxiedGitHubURL("https://github.com/guohuiyuan/go-music-dl/releases", "https://gh-proxy.com/", true)
	want := "https://gh-proxy.com/https://github.com/guohuiyuan/go-music-dl/releases"
	if got != want {
		t.Fatalf("proxiedGitHubURL = %q, want %q", got, want)
	}
	if compareVersions("1.4.0", "1.3.1") <= 0 {
		t.Fatal("compareVersions should detect newer version")
	}
}

func TestUpdateCheckRouteUsesGitHubReleaseResponse(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/repos/guohuiyuan/go-music-dl/releases/latest" {
			t.Fatalf("unexpected path: %s", r.URL.Path)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"tag_name": "v9.9.9",
			"name": "v9.9.9",
			"html_url": "https://github.com/guohuiyuan/go-music-dl/releases/tag/v9.9.9",
			"body": "release notes",
			"assets": [
				{"name": "music-dl-windows-amd64.zip", "browser_download_url": "https://github.com/guohuiyuan/go-music-dl/releases/download/v9.9.9/music-dl-windows-amd64.zip", "size": 1024, "content_type": "application/zip"}
			]
		}`))
	}))
	defer server.Close()

	originalBase := githubAPIBaseURL
	githubAPIBaseURL = server.URL
	t.Cleanup(func() { githubAPIBaseURL = originalBase })

	gin.SetMode(gin.TestMode)
	router := gin.New()
	RegisterUpdateRoutes(router.Group(RoutePrefix))

	req := httptest.NewRequest(http.MethodGet, RoutePrefix+"/app_update/check?repo=https://github.com/guohuiyuan/go-music-dl", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200, body=%s", rec.Code, rec.Body.String())
	}
	body := rec.Body.String()
	for _, want := range []string{
		`"latest_version":"9.9.9"`,
		`"update_available":true`,
		`music-dl-windows-amd64.zip`,
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("update response missing %q: %s", want, body)
		}
	}
}

// TestFetchLatestGitHubReleaseRacesProxyAndOrigin 验证当代理 URL 非空时，
// 后端会并发竞速代理候选与原始 GitHub API，谁先成功用谁，整体延迟约等于更快那一侧。
func TestFetchLatestGitHubReleaseRacesProxyAndOrigin(t *testing.T) {
	var fastHits, slowHits atomic.Int32
	fastServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fastHits.Add(1)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"tag_name":"v2.0.0","name":"v2.0.0","html_url":"https://github.com/guohuiyuan/go-music-dl/releases/tag/v2.0.0"}`))
	}))
	defer fastServer.Close()

	slowServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		slowHits.Add(1)
		time.Sleep(1500 * time.Millisecond)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"tag_name":"v1.0.0","name":"v1.0.0","html_url":"https://github.com/guohuiyuan/go-music-dl/releases/tag/v1.0.0"}`))
	}))
	defer slowServer.Close()

	// 把原始 GitHub API 指向慢服务，代理候选指向快服务（proxiedGitHubURL 通过前缀拼接）。
	originalBase := githubAPIBaseURL
	githubAPIBaseURL = slowServer.URL
	t.Cleanup(func() { githubAPIBaseURL = originalBase })

	proxyURL := fastServer.URL + "/"

	startedAt := time.Now()
	release, err := fetchLatestGitHubRelease(context.Background(), "guohuiyuan", "go-music-dl", true, proxyURL)
	elapsed := time.Since(startedAt)
	if err != nil {
		t.Fatalf("fetchLatestGitHubRelease error: %v", err)
	}
	if release.TagName != "v2.0.0" {
		t.Fatalf("expected fast (proxy) candidate to win, got tag %q", release.TagName)
	}
	if elapsed >= 1500*time.Millisecond {
		t.Fatalf("race should return as soon as fast candidate succeeds, elapsed=%s", elapsed)
	}
	if fastHits.Load() == 0 {
		t.Fatal("proxy candidate should have been requested")
	}
}

// TestFetchLatestGitHubReleaseFallsBackWhenProxyFails 验证代理失败时仍然可以拿到原始 API 的结果。
func TestFetchLatestGitHubReleaseFallsBackWhenProxyFails(t *testing.T) {
	originServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"tag_name":"v3.0.0","name":"v3.0.0","html_url":"https://github.com/guohuiyuan/go-music-dl/releases/tag/v3.0.0"}`))
	}))
	defer originServer.Close()

	brokenServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusBadGateway)
	}))
	defer brokenServer.Close()

	originalBase := githubAPIBaseURL
	githubAPIBaseURL = originServer.URL
	t.Cleanup(func() { githubAPIBaseURL = originalBase })

	release, err := fetchLatestGitHubRelease(context.Background(), "guohuiyuan", "go-music-dl", true, brokenServer.URL+"/")
	if err != nil {
		t.Fatalf("fetchLatestGitHubRelease error: %v", err)
	}
	if release.TagName != "v3.0.0" {
		t.Fatalf("expected origin to win when proxy fails, got tag %q", release.TagName)
	}
}

func TestUpdateDownloadCandidatesPreferProxyThenOriginThenMirrors(t *testing.T) {
	asset := "https://github.com/Wu0417/soda-music-downloader/releases/download/v1.2.6/Soda.Music.Downloader.exe"

	withProxy := updateDownloadCandidates(asset, true, "https://proxy.example.com/")
	if len(withProxy) != 2+len(updateDownloadMirrors) {
		t.Fatalf("candidates with proxy = %d, want %d", len(withProxy), 2+len(updateDownloadMirrors))
	}
	if withProxy[0] != "https://proxy.example.com/"+asset {
		t.Fatalf("first candidate = %q, want proxied asset", withProxy[0])
	}
	if withProxy[1] != asset {
		t.Fatalf("second candidate = %q, want origin asset", withProxy[1])
	}
	if withProxy[2] != "https://ghfast.top/"+asset {
		t.Fatalf("third candidate = %q, want ghfast mirror", withProxy[2])
	}

	// 代理关闭时不应出现代理候选，但直连与镜像仍要保留，保证国内可用。
	withoutProxy := updateDownloadCandidates(asset, false, "https://gh-proxy.com/")
	if len(withoutProxy) != 1+len(updateDownloadMirrors) {
		t.Fatalf("candidates without proxy = %d, want %d", len(withoutProxy), 1+len(updateDownloadMirrors))
	}
	if withoutProxy[0] != asset {
		t.Fatalf("origin should be first without proxy, got %q", withoutProxy[0])
	}

	// 空地址不产生候选，避免无意义的重试。
	if got := updateDownloadCandidates("   ", true, "https://proxy.example.com/"); got != nil {
		t.Fatalf("empty asset should yield nil candidates, got %v", got)
	}
}

const (
	rankFastURL = "https://fast.example/Soda.Music.Downloader.exe"
	rankSlowURL = "https://slow.example/Soda.Music.Downloader.exe"
	rankDeadURL = "https://dead.example/Soda.Music.Downloader.exe"
)

// TestRankUpdateCandidatesPrefersFastest 用可注入的探针结果校验排序规则：
// 能测出带宽的按带宽降序，测不出带宽（speed<=0）的被剔除。
func TestRankUpdateCandidatesPrefersFastest(t *testing.T) {
	original := updateProbeFn
	t.Cleanup(func() { updateProbeFn = original })

	speeds := map[string]int64{
		rankFastURL: 8 << 20,
		rankSlowURL: 1 << 20,
		rankDeadURL: 0,
	}
	updateProbeFn = func(target string) updateCandidate {
		return updateCandidate{url: target, speed: speeds[target]}
	}

	ranked := rankUpdateCandidates([]string{rankSlowURL, rankDeadURL, rankFastURL})
	if len(ranked) != 2 {
		t.Fatalf("ranked = %d, want 2 (dead candidate dropped)", len(ranked))
	}
	if ranked[0].url != rankFastURL {
		t.Fatalf("fastest = %q, want %q", ranked[0].url, rankFastURL)
	}
	if ranked[1].url != rankSlowURL {
		t.Fatalf("second = %q, want %q", ranked[1].url, rankSlowURL)
	}
	for _, slower := range ranked[1:] {
		if slower.speed >= ranked[0].speed {
			t.Fatalf("speed order wrong: %d >= %d", slower.speed, ranked[0].speed)
		}
	}
}

// TestRankUpdateCandidatesFallsBackWhenAllProbesFail 全线路测不出速度时保留原顺序，交给下载阶段重试。
func TestRankUpdateCandidatesFallsBackWhenAllProbesFail(t *testing.T) {
	original := updateProbeFn
	t.Cleanup(func() { updateProbeFn = original })
	updateProbeFn = func(target string) updateCandidate { return updateCandidate{url: target} }

	candidates := []string{rankSlowURL, rankFastURL}
	ranked := rankUpdateCandidates(candidates)
	if len(ranked) != len(candidates) {
		t.Fatalf("ranked = %d, want %d", len(ranked), len(candidates))
	}
	for index, candidate := range candidates {
		if ranked[index].url != candidate {
			t.Fatalf("fallback order[%d] = %q, want %q", index, ranked[index].url, candidate)
		}
	}
}

// TestProbeUpdateCandidateMeasuresBandwidth 只验证真实探测能从本体服务量出正带宽，不与其它线路比快慢。
func TestProbeUpdateCandidateMeasuresBandwidth(t *testing.T) {
	payload := bytes.Repeat([]byte("x"), 192<<10)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/octet-stream")
		_, _ = w.Write(payload)
	}))
	defer server.Close()

	probed := probeUpdateCandidate(server.URL)
	if probed.speed <= 0 {
		t.Fatalf("probe speed = %d, want > 0", probed.speed)
	}
}