package web

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func withPickDownloadDirectory(t *testing.T, picker func(string) (string, error)) {
	t.Helper()
	original := pickDownloadDirectory
	pickDownloadDirectory = picker
	t.Cleanup(func() { pickDownloadDirectory = original })
}

func withPickDownloadDirInitial(t *testing.T, dir string) {
	t.Helper()
	original := pickDownloadDirInit
	pickDownloadDirInit = func() string { return dir }
	t.Cleanup(func() { pickDownloadDirInit = original })
}

func newPickDownloadDirRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.POST(RoutePrefix+"/pick_download_dir", pickDownloadDirectoryHandler)
	return router
}

func newPickDownloadDirRequest(remoteAddr string) *http.Request {
	request := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:8083"+RoutePrefix+"/pick_download_dir", strings.NewReader("{}"))
	request.RemoteAddr = remoteAddr
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("X-Requested-With", "XMLHttpRequest")
	request.Header.Set("Origin", "http://127.0.0.1:8083")
	return request
}

func TestPickDownloadDirectoryReturnsSelectedPath(t *testing.T) {
	withPickDownloadDirInitial(t, `D:\Music`)
	gotInitial := ""
	withPickDownloadDirectory(t, func(initial string) (string, error) {
		gotInitial = initial
		return `E:\下载\音乐`, nil
	})

	response := httptest.NewRecorder()
	newPickDownloadDirRouter().ServeHTTP(response, newPickDownloadDirRequest("127.0.0.1:53142"))

	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, body=%s", response.Code, response.Body.String())
	}
	if gotInitial != `D:\Music` {
		t.Fatalf("initial dir = %q, want D:\\Music", gotInitial)
	}
	var payload struct {
		Status string `json:"status"`
		Path   string `json:"path"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode body: %v", err)
	}
	if payload.Status != "ok" || payload.Path != `E:\下载\音乐` {
		t.Fatalf("unexpected payload: %+v", payload)
	}
}

func TestPickDownloadDirectoryCancelled(t *testing.T) {
	withPickDownloadDirectory(t, func(string) (string, error) {
		return "", errPickDirectoryCancelled
	})

	response := httptest.NewRecorder()
	newPickDownloadDirRouter().ServeHTTP(response, newPickDownloadDirRequest("127.0.0.1:53142"))

	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, body=%s", response.Code, response.Body.String())
	}
	if !strings.Contains(response.Body.String(), `"cancelled"`) {
		t.Fatalf("body = %s", response.Body.String())
	}
}

func TestPickDownloadDirectoryUnsupportedFallsBack(t *testing.T) {
	withPickDownloadDirectory(t, func(string) (string, error) {
		return "", errPickDirectoryUnsupported
	})

	response := httptest.NewRecorder()
	newPickDownloadDirRouter().ServeHTTP(response, newPickDownloadDirRequest("127.0.0.1:53142"))

	if response.Code != http.StatusNotImplemented {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusNotImplemented)
	}
}

func TestPickDownloadDirectoryRejectsRemoteClients(t *testing.T) {
	called := false
	withPickDownloadDirectory(t, func(string) (string, error) {
		called = true
		return `D:\Music`, nil
	})

	response := httptest.NewRecorder()
	newPickDownloadDirRouter().ServeHTTP(response, newPickDownloadDirRequest("192.168.1.20:53142"))

	if response.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusForbidden)
	}
	if called {
		t.Fatal("native picker must not run for remote clients")
	}
}

func TestPickDownloadDirectoryReportsPickerFailure(t *testing.T) {
	withPickDownloadDirectory(t, func(string) (string, error) {
		return "", errors.New("boom")
	})

	response := httptest.NewRecorder()
	newPickDownloadDirRouter().ServeHTTP(response, newPickDownloadDirRequest("127.0.0.1:53142"))

	if response.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusInternalServerError)
	}
}

func TestPickDownloadDirectoryRejectsConcurrentPick(t *testing.T) {
	release := make(chan struct{})
	started := make(chan struct{}, 1)
	withPickDownloadDirectory(t, func(string) (string, error) {
		started <- struct{}{}
		<-release
		return `D:\Music`, nil
	})

	router := newPickDownloadDirRouter()
	firstDone := make(chan *httptest.ResponseRecorder, 1)
	go func() {
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, newPickDownloadDirRequest("127.0.0.1:53142"))
		firstDone <- recorder
	}()
	<-started

	second := httptest.NewRecorder()
	router.ServeHTTP(second, newPickDownloadDirRequest("127.0.0.1:53142"))
	if second.Code != http.StatusOK || !strings.Contains(second.Body.String(), `"busy"`) {
		t.Fatalf("second call status=%d body=%s, want busy", second.Code, second.Body.String())
	}

	close(release)
	first := <-firstDone
	if first.Code != http.StatusOK || !strings.Contains(first.Body.String(), `"ok"`) {
		t.Fatalf("first call status=%d body=%s", first.Code, first.Body.String())
	}
}
