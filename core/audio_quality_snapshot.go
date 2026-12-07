package core

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/guohuiyuan/music-lib/model"
)

const (
	// 快照有效期：命中期内设置页读写不再触发任何网络探测。
	audioQualitySnapshotTTL = 3 * time.Minute
	// 探测不完整时缩短有效期，让掉线的源尽快重试。
	audioQualitySnapshotRetryTTL = 30 * time.Second
	// 单次整体预算：超时的源先返回占位，避免设置页被个別平台拖住。
	audioQualitySnapshotBudget = 2500 * time.Millisecond
	audioQualitySnapshotWait   = 6 * time.Second
	// 旧值最多容忍 30 分钟，超过就阻塞刷新一次。
	audioQualitySnapshotStaleTTL = 30 * time.Minute
	// 磁盘快照只用于「冷启动时先给一份可用结果」，最多容忍 24 小时。
	audioQualitySnapshotDiskTTL = 24 * time.Hour
)

type audioQualitySnapshotData struct {
	options  map[string][]model.AudioQualityOption
	warnings map[string]string
	at       time.Time
	partial  bool
}

var audioQualitySnapshot = struct {
	sync.Mutex
	data     *audioQualitySnapshotData
	inflight chan struct{}
}{}

// GetAllAudioQualityOptions 返回各平台可用的音质清单。
// 结果带快照缓存与整体超时预算，设置页不会再被单个平台的慢请求拖到数秒。
func GetAllAudioQualityOptions() (map[string][]model.AudioQualityOption, map[string]string) {
	for {
		audioQualitySnapshot.Lock()
		data := audioQualitySnapshot.data
		if data != nil {
			ttl := audioQualitySnapshotTTL
			if data.partial {
				ttl = audioQualitySnapshotRetryTTL
			}
			age := time.Since(data.at)
			if age < ttl {
				options := cloneAudioQualityOptions(data.options)
				warnings := cloneAudioQualityWarnings(data.warnings)
				audioQualitySnapshot.Unlock()
				return options, warnings
			}
			// 旧值还在容忍范围内时直接返回并后台刷新：设置页不为网络等待。
			if age < audioQualitySnapshotStaleTTL {
				options := cloneAudioQualityOptions(data.options)
				warnings := cloneAudioQualityWarnings(data.warnings)
				if audioQualitySnapshot.inflight == nil {
					done := make(chan struct{})
					audioQualitySnapshot.inflight = done
					go refreshAudioQualitySnapshot(done)
				}
				audioQualitySnapshot.Unlock()
				return options, warnings
			}
		}
		// 冷启动：内存里没有快照时先读上次进程写下的磁盘快照，
		// 立刻返回可用结果，探测放到后台进行。
		if data == nil {
			if loaded := loadAudioQualitySnapshotFromDisk(); loaded != nil {
				audioQualitySnapshot.data = loaded
				if audioQualitySnapshot.inflight == nil {
					done := make(chan struct{})
					audioQualitySnapshot.inflight = done
					go refreshAudioQualitySnapshot(done)
				}
				audioQualitySnapshot.Unlock()
				continue
			}
		}
		if wait := audioQualitySnapshot.inflight; wait != nil {
			audioQualitySnapshot.Unlock()
			select {
			case <-wait:
			case <-time.After(audioQualitySnapshotWait):
			}
			continue
		}
		done := make(chan struct{})
		audioQualitySnapshot.inflight = done
		audioQualitySnapshot.Unlock()

		result := collectAudioQualityOptions()

		audioQualitySnapshot.Lock()
		audioQualitySnapshot.data = result
		audioQualitySnapshot.inflight = nil
		close(done)
		audioQualitySnapshot.Unlock()
		go saveAudioQualitySnapshotToDisk(result)
	}
}

func refreshAudioQualitySnapshot(done chan struct{}) {
	result := collectAudioQualityOptions()
	audioQualitySnapshot.Lock()
	audioQualitySnapshot.data = result
	audioQualitySnapshot.inflight = nil
	close(done)
	audioQualitySnapshot.Unlock()
	go saveAudioQualitySnapshotToDisk(result)
}

func audioQualitySnapshotDiskPath() string {
	dir := filepath.Dir(ConfigDBPath())
	if dir == "" || dir == "." {
		return ""
	}
	return filepath.Join(dir, "audio_quality_cache.json")
}

type audioQualitySnapshotFile struct {
	At       time.Time                             `json:"at"`
	Partial  bool                                  `json:"partial"`
	Options  map[string][]model.AudioQualityOption `json:"options"`
	Warnings map[string]string                     `json:"warnings"`
}

// loadAudioQualitySnapshotFromDisk 读取上次进程留下的音质快照。
// 只用于冷启动兜底：读失败或过期都返回 nil，不影响正常探测。
func loadAudioQualitySnapshotFromDisk() *audioQualitySnapshotData {
	path := audioQualitySnapshotDiskPath()
	if path == "" {
		return nil
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil
	}
	var payload audioQualitySnapshotFile
	if err := json.Unmarshal(raw, &payload); err != nil || payload.Options == nil {
		return nil
	}
	if time.Since(payload.At) > audioQualitySnapshotDiskTTL {
		return nil
	}
	return &audioQualitySnapshotData{
		options:  payload.Options,
		warnings: payload.Warnings,
		at:       payload.At,
		partial:  payload.Partial,
	}
}

// saveAudioQualitySnapshotToDisk 原子写入磁盘快照，失败静默忽略。
func saveAudioQualitySnapshotToDisk(data *audioQualitySnapshotData) {
	path := audioQualitySnapshotDiskPath()
	if path == "" || data == nil {
		return
	}
	payload := audioQualitySnapshotFile{
		At:       data.at,
		Partial:  data.partial,
		Options:  data.options,
		Warnings: data.warnings,
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return
	}
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o600); err != nil {
		return
	}
	_ = os.Rename(tmp, path)
}

// InvalidateAudioQualitySnapshot 在 Cookie 变化等场景清空快照，下一次读取重新探测。
func InvalidateAudioQualitySnapshot() {
	audioQualitySnapshot.Lock()
	audioQualitySnapshot.data = nil
	audioQualitySnapshot.Unlock()
}

type audioQualityProbeResult struct {
	source  string
	options []model.AudioQualityOption
	err     error
}

func collectAudioQualityOptions() *audioQualitySnapshotData {
	total := len(audioQualitySourceNames)
	results := make(chan audioQualityProbeResult, total)
	for _, source := range audioQualitySourceNames {
		source := source
		go func() {
			options, err := GetAudioQualityOptions(source)
			results <- audioQualityProbeResult{source: source, options: options, err: err}
		}()
	}

	options := make(map[string][]model.AudioQualityOption, total)
	warnings := make(map[string]string)
	partial := false

	deadline := time.NewTimer(audioQualitySnapshotBudget)
	defer deadline.Stop()

	for received := 0; received < total; {
		select {
		case result := <-results:
			received++
			options[result.source] = result.options
			if result.err != nil {
				warnings[result.source] = result.err.Error()
			}
		case <-deadline.C:
			partial = true
			received = total
		}
	}

	if partial {
		for _, source := range audioQualitySourceNames {
			if _, ok := options[source]; !ok {
				warnings[source] = "音质信息获取超时，稍后自动重试"
			}
		}
	}

	return &audioQualitySnapshotData{
		options:  options,
		warnings: warnings,
		at:       time.Now(),
		partial:  partial,
	}
}

func cloneAudioQualityOptions(src map[string][]model.AudioQualityOption) map[string][]model.AudioQualityOption {
	out := make(map[string][]model.AudioQualityOption, len(src))
	for source, options := range src {
		out[source] = append([]model.AudioQualityOption(nil), options...)
	}
	return out
}

func cloneAudioQualityWarnings(src map[string]string) map[string]string {
	out := make(map[string]string, len(src))
	for source, warning := range src {
		out[source] = warning
	}
	return out
}

// ClearAudioQualityCaches 清空快照与单源缓存，供 Cookie 变更后重新探测。
func ClearAudioQualityCaches() {
	audioQualitySnapshot.Lock()
	audioQualitySnapshot.data = nil
	audioQualitySnapshot.Unlock()

	// 磁盘快照同样作废，避免下次冷启动把旧 Cookie 的结果又读回来。
	if path := audioQualitySnapshotDiskPath(); path != "" {
		_ = os.Remove(path)
	}

	audioQualityOptionsCache.Lock()
	audioQualityOptionsCache.entries = make(map[string]audioQualityCacheEntry)
	audioQualityOptionsCache.Unlock()
}
