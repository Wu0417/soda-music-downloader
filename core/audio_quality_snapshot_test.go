package core

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/guohuiyuan/music-lib/model"
)

func TestAudioQualitySnapshotDiskRoundTrip(t *testing.T) {
	dir := t.TempDir()
	dbPath := filepath.Join(dir, "settings.db")
	t.Setenv("MUSIC_DL_CONFIG_DB", dbPath)

	data := &audioQualitySnapshotData{
		options: map[string][]model.AudioQualityOption{
			"netease": {{Value: "lossless", Label: "无损"}},
		},
		warnings: map[string]string{"qq": "probe failed"},
		at:       time.Now(),
		partial:  true,
	}
	saveAudioQualitySnapshotToDisk(data)

	loaded := loadAudioQualitySnapshotFromDisk()
	if loaded == nil {
		t.Fatal("expected snapshot loaded from disk")
	}
	if got := loaded.options["netease"]; len(got) != 1 || got[0].Value != "lossless" {
		t.Fatalf("unexpected options: %+v", got)
	}
	if loaded.warnings["qq"] != "probe failed" {
		t.Fatalf("unexpected warnings: %+v", loaded.warnings)
	}
	if !loaded.partial {
		t.Fatal("partial flag not preserved")
	}
}

func TestAudioQualitySnapshotDiskExpired(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("MUSIC_DL_CONFIG_DB", filepath.Join(dir, "settings.db"))

	old := &audioQualitySnapshotData{
		options: map[string][]model.AudioQualityOption{"netease": {{Value: "high"}}},
		at:      time.Now().Add(-audioQualitySnapshotDiskTTL - time.Minute),
	}
	saveAudioQualitySnapshotToDisk(old)

	if loaded := loadAudioQualitySnapshotFromDisk(); loaded != nil {
		t.Fatal("expired snapshot should be ignored")
	}
}

func TestClearAudioQualityCachesRemovesDiskSnapshot(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("MUSIC_DL_CONFIG_DB", filepath.Join(dir, "settings.db"))

	saveAudioQualitySnapshotToDisk(&audioQualitySnapshotData{
		options: map[string][]model.AudioQualityOption{"netease": {{Value: "high"}}},
		at:      time.Now(),
	})
	path := audioQualitySnapshotDiskPath()
	if _, err := os.Stat(path); err != nil {
		t.Fatalf("snapshot file missing: %v", err)
	}

	ClearAudioQualityCaches()
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Fatalf("snapshot file should be removed, stat err = %v", err)
	}
}