package core

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func TestSaveAppBackgroundAndSanitize(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("MUSIC_DL_CONFIG_DB", filepath.Join(dir, "config.db"))

	if got := normalizeBackgroundImageName("../../etc/passwd"); got != "" {
		t.Fatalf("path traversal not blocked: %q", got)
	}
	if got := normalizeBackgroundImageName("background-0123456789ab.png"); got != "background-0123456789ab.png" {
		t.Fatalf("valid name rejected: %q", got)
	}

	name, err := SaveAppBackground(bytes.NewReader([]byte("fake-image-bytes")), ".png")
	if err != nil {
		t.Fatalf("save background: %v", err)
	}
	path := AppBackgroundPath(name)
	if path == "" {
		t.Fatalf("saved name not accepted: %q", name)
	}
	if _, err := os.Stat(path); err != nil {
		t.Fatalf("background file missing: %v", err)
	}

	second, err := SaveAppBackground(bytes.NewReader([]byte("another-image")), ".jpg")
	if err != nil {
		t.Fatalf("save second background: %v", err)
	}
	if _, err := os.Stat(AppBackgroundPath(name)); !os.IsNotExist(err) {
		t.Fatalf("old background should be removed, err=%v", err)
	}

	if err := ClearAppBackground(); err != nil {
		t.Fatalf("clear background: %v", err)
	}
	if _, err := os.Stat(AppBackgroundPath(second)); !os.IsNotExist(err) {
		t.Fatalf("background should be cleared, err=%v", err)
	}
}