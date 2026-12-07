package core

import (
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/guohuiyuan/music-lib/model"
)

// 本地落盘的「流式快路径」：直接把音频写到目标文件，不在内存里攒整首歌。
//
// 适用条件（由调用方判断）：源为明文直链、不需要写内联元数据、不需要 LRC 边文件。
// 只要涉及解密（soda / migu）、内联标签、封面或 WebDAV 直传，一律走原来的整段缓冲路径，
// 保证行为与改动前完全一致。

const (
	streamChunkSize     int64 = 1024 * 1024
	streamChunkParallel       = 8
	streamPathLockCount       = 256
)

var streamPathLocks [streamPathLockCount]sync.Mutex

// lockDownloadPath 让两个下载 worker 不会同时写同一个目标文件。
// 之前 worker=1 时同名文件最多是覆盖，改成并行后必须显式串行，否则会静默丢歌。
func lockDownloadPath(path string) func() {
	clean := strings.ToLower(filepath.Clean(path))
	var sum uint32
	for i := 0; i < len(clean); i++ {
		sum = sum*31 + uint32(clean[i])
	}
	index := int(sum % streamPathLockCount)
	streamPathLocks[index].Lock()
	return streamPathLocks[index].Unlock
}

// CanStreamSave 判断这次保存能否走流式快路径。
func CanStreamSave(song *model.Song, withCover, withLyrics, exportLyrics bool) bool {
	if song == nil {
		return false
	}
	if withCover || withLyrics || exportLyrics {
		return false
	}
	source := strings.TrimSpace(song.Source)
	if source == "" || source == "soda" || source == "fivesing" || source == "migu" ||
		source == "local" || source == "local-file" {
		return false
	}
	return GetDownloadFunc(source) != nil
}

// SaveSongStreamingToFile 把歌曲直接流式写入目录，返回与整段缓冲路径一致的 DownloadSong 结构。
func SaveSongStreamingToFile(song *model.Song, outDir string, filenameTemplate string) (*DownloadedSong, error) {
	if song == nil {
		return nil, errors.New("song is nil")
	}
	normalized := *song
	normalized.Name = strings.TrimSpace(normalized.Name)
	normalized.Artist = strings.TrimSpace(normalized.Artist)
	normalized.Album = strings.TrimSpace(normalized.Album)
	if normalized.Name == "" {
		normalized.Name = "Unknown"
	}
	if normalized.Artist == "" {
		normalized.Artist = "Unknown"
	}

	urlStr, err := ResolveDownloadURL(&normalized)
	if err != nil || urlStr == "" {
		return nil, fmt.Errorf("resolve download url: %w", err)
	}

	targetDir := DownloadDirOrDefault(outDir)
	if err := os.MkdirAll(targetDir, 0755); err != nil {
		return nil, err
	}

	tempFile, err := os.CreateTemp(targetDir, ".musicdl-*.part")
	if err != nil {
		return nil, err
	}
	tempPath := tempFile.Name()
	_ = tempFile.Close()
	defer func() { _ = os.Remove(tempPath) }()

	if err := streamToFile(urlStr, normalized.Source, tempPath); err != nil {
		// 直链可能过期，剔除缓存后重试一次。
		ForgetDownloadURL(normalized.Source, normalized.ID)
		if retryURL, retryErr := resolveDownloadURLUncached(&normalized); retryErr == nil && retryURL != "" {
			if retryErr = streamToFile(retryURL, normalized.Source, tempPath); retryErr == nil {
				return finalizeStreamedFile(&normalized, tempPath, targetDir, filenameTemplate)
			}
		}
		return nil, err
	}

	return finalizeStreamedFile(&normalized, tempPath, targetDir, filenameTemplate)
}

func finalizeStreamedFile(song *model.Song, tempPath, targetDir, filenameTemplate string) (*DownloadedSong, error) {
	ext, err := detectFileAudioExt(tempPath)
	if err != nil {
		return nil, err
	}
	filename := BuildDownloadFilename(song, ext, filenameTemplate)
	finalPath := filepath.Join(targetDir, sanitizeDownloadRelativePath(filename))

	unlock := lockDownloadPath(finalPath)
	defer unlock()

	if err := os.MkdirAll(filepath.Dir(finalPath), 0755); err != nil {
		return nil, err
	}
	if err := os.Rename(tempPath, finalPath); err != nil {
		return nil, err
	}

	info, err := os.Stat(finalPath)
	if err != nil {
		return nil, err
	}
	if info.Size() == 0 {
		_ = os.Remove(finalPath)
		return nil, errors.New("downloaded file is empty")
	}

	return &DownloadedSong{
		Ext:       ext,
		Filename:  sanitizeDownloadRelativePath(filename),
		SavedPath: finalPath,
	}, nil
}

func detectFileAudioExt(path string) (string, error) {
	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer file.Close()
	head := make([]byte, 16)
	n, err := io.ReadFull(file, head)
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) && !errors.Is(err, io.EOF) {
		return "", err
	}
	if ext := DetectAudioExtBySignature(head[:n]); ext != "" {
		return ext, nil
	}
	return "mp3", nil
}

// streamToFile 优先走 Range 分片并行写盘，不支持 Range 时退回单流。
func streamToFile(urlStr, source, path string) error {
	probe, handled, err := NewSourceRangeFetch(urlStr, source, "")
	if err != nil {
		return err
	}
	if handled && probe.Total > 0 {
		if err := writeChunksToFile(urlStr, source, path, probe.Total); err == nil {
			return nil
		}
		// 分片失败时清空重来，改用单流，避免留下半截文件。
		if err := os.Truncate(path, 0); err != nil {
			return err
		}
	}
	return streamSingleToFile(urlStr, source, path)
}

func writeChunksToFile(urlStr, source, path string, total int64) error {
	file, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0644)
	if err != nil {
		return err
	}
	size := total
	if err := file.Truncate(size); err != nil {
		_ = file.Close()
		return err
	}

	jobs := buildRangeChunkJobs(0, total-1, streamChunkSize, streamChunkSize)
	type chunkResult struct {
		start int64
		data  []byte
		err   error
	}
	results := make(chan chunkResult, len(jobs))
	sem := make(chan struct{}, streamChunkParallel)
	var wg sync.WaitGroup
	for _, job := range jobs {
		job := job
		wg.Add(1)
		go func() {
			defer wg.Done()
			sem <- struct{}{}
			data, _, fetchErr := fetchRangeChunk(urlStr, source, job.start, job.end)
			<-sem
			results <- chunkResult{start: job.start, data: data, err: fetchErr}
		}()
	}
	go func() {
		wg.Wait()
		close(results)
	}()

	var writeErr error
	var mu sync.Mutex
	var wgWrite sync.WaitGroup
	for result := range results {
		if result.err != nil {
			mu.Lock()
			if writeErr == nil {
				writeErr = result.err
			}
			mu.Unlock()
			continue
		}
		wgWrite.Add(1)
		go func(start int64, data []byte) {
			defer wgWrite.Done()
			if _, werr := file.WriteAt(data, start); werr != nil {
				mu.Lock()
				if writeErr == nil {
					writeErr = werr
				}
				mu.Unlock()
			}
		}(result.start, result.data)
	}
	wgWrite.Wait()

	closeErr := file.Close()
	if writeErr != nil {
		return writeErr
	}
	if closeErr != nil {
		return closeErr
	}
	info, err := os.Stat(path)
	if err != nil {
		return err
	}
	if info.Size() != size {
		return fmt.Errorf("downloaded size %d != expected %d", info.Size(), size)
	}
	return nil
}

func streamSingleToFile(urlStr, source, path string) error {
	req, err := BuildSourceRequest("GET", urlStr, source, "")
	if err != nil {
		return err
	}
	resp, err := MediaHTTPClient().Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("unexpected status: %d", resp.StatusCode)
	}

	file, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0644)
	if err != nil {
		return err
	}
	written, copyErr := io.Copy(file, resp.Body)
	closeErr := file.Close()
	if copyErr != nil {
		return copyErr
	}
	if closeErr != nil {
		return closeErr
	}
	// 有 Content-Length 时校验字节数，防止把错误页当成音频保存下来。
	if resp.ContentLength > 0 && written != resp.ContentLength {
		return fmt.Errorf("downloaded %d bytes, want %d", written, resp.ContentLength)
	}
	if written == 0 {
		return errors.New("downloaded file is empty")
	}
	if PerfLogEnabled() {
		_ = time.Now()
	}
	return nil
}