package core

import (
	"bytes"
	"errors"
	"fmt"
	"log"
	"os"
	"time"
	"path/filepath"
	"strings"

	"github.com/guohuiyuan/go-music-dl/internal/safefetch"
	"github.com/guohuiyuan/music-lib/migu"
	"github.com/guohuiyuan/music-lib/model"
	"github.com/guohuiyuan/music-lib/soda"
	"github.com/guohuiyuan/music-lib/utils"
)

type DownloadedSong struct {
	Data        []byte
	Ext         string
	ContentType string
	Filename    string
	SavedPath   string
	Lyric       string
	LyricPath   string
	Warning     string
	Skipped     bool // 因已存在而跳过下载
}

func DownloadSongData(song *model.Song, withCover bool, withLyrics bool) (*DownloadedSong, error) {
	return DownloadSongDataWithTemplate(song, withCover, withLyrics, DefaultDownloadFilenameTemplate)
}

func DownloadSongDataWithTemplate(song *model.Song, withCover bool, withLyrics bool, filenameTemplate string) (*DownloadedSong, error) {
	return downloadSongDataWithTemplate(song, withCover, withLyrics, withLyrics, filenameTemplate)
}

func downloadSongDataWithTemplate(song *model.Song, withCover, fetchLyrics, embedLyrics bool, filenameTemplate string) (*DownloadedSong, error) {
	if song == nil {
		return nil, errors.New("song is nil")
	}
	if strings.TrimSpace(song.ID) == "" || strings.TrimSpace(song.Source) == "" {
		return nil, errors.New("missing song id or source")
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

	audioData, contentType, err := fetchSongAudio(&normalized)
	if err != nil {
		return nil, err
	}

	signatureExt := DetectAudioExtBySignature(audioData)
	ext := signatureExt
	if ext == "" {
		ext = DetectAudioExtByContentType(contentType)
	}
	if ext == "" {
		ext = DetectAudioExt(audioData)
	}

	var lyric string
	if fetchLyrics {
		if lyricFn := GetLyricFunc(normalized.Source); lyricFn != nil {
			lyric, _ = lyricFn(&normalized)
		}
	}

	var coverData []byte
	var coverMime string
	if withCover && strings.TrimSpace(normalized.Cover) != "" {
		coverData, coverMime, _ = safefetch.FetchImage(
			normalized.Cover,
			playbackUserAgent(normalized.Source),
			playbackReferer(normalized.Source),
			safefetch.DefaultMaxImageBytes,
		)
	}

	finalData := audioData
	warning := ""
	lyricForEmbedding := ""
	if embedLyrics {
		lyricForEmbedding = lyric
	}
	if (ext == "mp3" || ext == "flac" || ext == "m4a" || ext == "wma") && (normalized.Album != "" || lyricForEmbedding != "" || len(coverData) > 0) {
		embeddedData, embedErr := EmbedSongMetadata(audioData, &normalized, lyricForEmbedding, coverData, coverMime)
		switch {
		case embedErr == nil:
			finalData = embeddedData
		case errors.Is(embedErr, ErrFFmpegNotFound):
			warning = "ffmpeg not found, metadata embedding skipped"
		default:
			warning = "metadata embedding failed, using original audio"
		}
	}

	// ffmpeg 不可用或嵌入失败时，改由纯 Go 写入器补齐标签，保证下载完成即有元数据。
	if (ext == "mp3" || ext == "flac") && bytes.Equal(finalData, audioData) &&
		(normalized.Album != "" || lyricForEmbedding != "" || len(coverData) > 0) {
		if tagged, tagErr := applyNativeTags(finalData, ext, &normalized, lyricForEmbedding, coverData, coverMime); tagErr == nil {
			finalData = tagged
			warning = ""
		}
	}
	if ext == "" {
		ext = DetectAudioExt(finalData)
	}

	return &DownloadedSong{
		Data:        finalData,
		Ext:         ext,
		ContentType: AudioMimeByExt(ext),
		Filename:    BuildDownloadFilename(&normalized, ext, filenameTemplate),
		Lyric:       lyric,
		Warning:     warning,
	}, nil
}

func SaveSongToFile(song *model.Song, outDir string, withCover bool, withLyrics bool) (*DownloadedSong, error) {
	return SaveSongToFileWithTemplate(song, outDir, withCover, withLyrics, DefaultDownloadFilenameTemplate)
}

func SaveSongToFileWithTemplate(song *model.Song, outDir string, withCover bool, withLyrics bool, filenameTemplate string) (*DownloadedSong, error) {
	settings := GetWebSettings()
	return saveSongToFileWithTemplate(song, outDir, withCover, withLyrics, filenameTemplate, settings.DownloadLyricsToLocal)
}

// SaveSongToFileWithoutLyricsSidecar is for internal audio staging such as
// video rendering. It never fetches or writes a sidecar LRC, even when the
// download setting is enabled, and avoids leaving staging files behind.
func SaveSongToFileWithoutLyricsSidecar(song *model.Song, outDir string, withCover bool, withLyrics bool, filenameTemplate string) (*DownloadedSong, error) {
	return saveSongToFileWithTemplate(song, outDir, withCover, withLyrics, filenameTemplate, false)
}

func saveSongToFileWithTemplate(song *model.Song, outDir string, withCover bool, withLyrics bool, filenameTemplate string, exportLyrics bool) (*DownloadedSong, error) {
	// 不需要内联元数据时直接流式落盘：不把整首歌读进内存，批量下载时 GC 压力显著下降。
	// 任何异常都回退到下面的整段缓冲路径，行为与改动前一致。
	if CanStreamSave(song, withCover, withLyrics, exportLyrics) {
		if streamed, streamErr := SaveSongStreamingToFile(song, outDir, filenameTemplate); streamErr == nil {
			return streamed, nil
		} else if PerfLogEnabled() {
			log.Printf("[perf] streaming save fell back for %s/%s: %v", song.Source, song.ID, streamErr)
		}
	}
	result, err := downloadSongDataWithTemplate(
		song,
		withCover,
		withLyrics || exportLyrics,
		withLyrics,
		filenameTemplate,
	)
	if err != nil {
		return nil, err
	}
	return saveDownloadedSongToFileWithLyricSidecar(result, outDir, exportLyrics)
}

func saveDownloadedSongToFile(result *DownloadedSong, outDir string) (*DownloadedSong, error) {
	return saveDownloadedSongToFileWithLyricSidecar(result, outDir, GetWebSettings().DownloadLyricsToLocal)
}

func saveDownloadedSongToFileWithLyricSidecar(result *DownloadedSong, outDir string, exportLyrics bool) (*DownloadedSong, error) {
	if result == nil {
		return nil, errors.New("download result is nil")
	}

	targetDir := DownloadDirOrDefault(outDir)

	if err := os.MkdirAll(targetDir, 0755); err != nil {
		return nil, err
	}

	fileName := sanitizeDownloadRelativePath(result.Filename)
	filePath := filepath.Join(targetDir, fileName)
	// 两个下载 worker 并行时，同一目标文件必须串行写入，否则会静默互相覆盖。
	unlockPath := lockDownloadPath(filePath)
	defer unlockPath()
	if err := os.MkdirAll(filepath.Dir(filePath), 0755); err != nil {
		return nil, err
	}
	// Commit only a complete file. A killed download must not leave a partial
	// audio file that a later local-library scan could mistake for a success.
	temporary, err := os.CreateTemp(filepath.Dir(filePath), ".musicdl-*.part")
	if err != nil {
		return nil, err
	}
	temporaryPath := temporary.Name()
	defer func() { _ = os.Remove(temporaryPath) }()
	if _, err = temporary.Write(result.Data); err != nil {
		_ = temporary.Close()
		return nil, err
	}
	if err = temporary.Chmod(0644); err != nil {
		_ = temporary.Close()
		return nil, err
	}
	if err = temporary.Sync(); err != nil {
		_ = temporary.Close()
		return nil, err
	}
	if err = temporary.Close(); err != nil {
		return nil, err
	}
	if err = os.Rename(temporaryPath, filePath); err != nil {
		return nil, err
	}

	result.Filename = fileName
	result.SavedPath = filePath
	saveDownloadedSongLyricSidecar(result, exportLyrics)
	return result, nil
}

func BuildDownloadFilename(song *model.Song, ext string, filenameTemplate string) string {
	template := strings.TrimSpace(filenameTemplate)
	if template == "" {
		template = DefaultDownloadFilenameTemplate
	}
	ext = strings.TrimSpace(strings.TrimPrefix(ext, "."))

	name := "Unknown"
	artist := "Unknown"
	albumArtist := "Unknown"
	album := ""
	source := ""
	id := ""
	if song != nil {
		if GetWebSettings().NormalizeChineseVariants {
			song = NormalizeSongForDownload(song)
		}
		if strings.TrimSpace(song.Name) != "" {
			name = strings.TrimSpace(song.Name)
		}
		if strings.TrimSpace(song.Artist) != "" {
			artist = strings.TrimSpace(song.Artist)
		}
		albumArtist = downloadAlbumArtist(song)
		album = strings.TrimSpace(song.Album)
		source = strings.TrimSpace(song.Source)
		id = strings.TrimSpace(song.ID)
	}
	name = sanitizeDownloadTemplateValue(name, "Unknown")
	artist = sanitizeDownloadTemplateValue(artist, "Unknown")
	albumArtist = sanitizeDownloadTemplateValue(albumArtist, "Unknown")
	album = sanitizeDownloadTemplateValue(album, "")
	source = sanitizeDownloadTemplateValue(source, "")
	id = sanitizeDownloadTemplateValue(id, "")

	hasExtToken := strings.Contains(template, "{ext}")
	replacer := strings.NewReplacer(
		"{name}", name,
		"{artist}", artist,
		"{album_artist}", albumArtist,
		"{album}", album,
		"{source}", source,
		"{id}", id,
		"{ext}", ext,
	)
	rendered := replacer.Replace(template)
	rendered = strings.TrimSpace(rendered)
	if rendered == "" {
		rendered = strings.TrimSpace(DefaultDownloadFilenameTemplate)
		rendered = replacer.Replace(rendered)
	}
	if !hasExtToken && ext != "" {
		rendered += "." + ext
	}

	return sanitizeDownloadRelativePath(rendered)
}

func downloadAlbumArtist(song *model.Song) string {
	if song == nil {
		return ""
	}
	for _, key := range []string{
		"album_artist",
		"albumArtist",
		"albumartist",
		"album-artist",
		"album artist",
	} {
		if value := strings.TrimSpace(song.Extra[key]); value != "" {
			return value
		}
	}
	return strings.TrimSpace(song.Artist)
}

func sanitizeDownloadRelativePath(name string) string {
	name = strings.ReplaceAll(strings.TrimSpace(name), "\\", "/")
	parts := strings.Split(name, "/")
	safeParts := make([]string, 0, len(parts))
	for _, part := range parts {
		part = sanitizeDownloadPathSegment(part)
		if part == "" || part == "." || part == ".." {
			continue
		}
		safeParts = append(safeParts, part)
	}
	if len(safeParts) == 0 {
		return "download"
	}
	return filepath.Join(safeParts...)
}

func sanitizeDownloadTemplateValue(value string, fallback string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return fallback
	}
	value = sanitizeDownloadPathSegment(value)
	if value == "" {
		return fallback
	}
	return value
}

func sanitizeDownloadPathSegment(value string) string {
	value = strings.Trim(value, " .")
	if value == "" {
		return ""
	}
	return strings.Trim(utils.SanitizeFilename(value), " .")
}

// ResolveSodaDownloadInfo applies the configured or requested quality and
// falls back through lower Soda tiers when the requested stream is missing.
func ResolveSodaDownloadInfo(song *model.Song, requestedQuality string) (*soda.DownloadInfo, error) {
	cookie := CM.Get("soda")
	sodaInst := NewSodaClient(cookie)
	return resolveWithAudioQualityFallback(
		song,
		requestedQuality,
		func(quality string) (*soda.DownloadInfo, error) {
			return sodaInst.GetDownloadInfoWithQuality(song, quality)
		},
		func(info *soda.DownloadInfo) bool {
			return info != nil && strings.TrimSpace(info.URL) != ""
		},
	)
}

// FetchDecryptedSodaAudio 下载并解密 soda（汽水）加密音频流，返回明文音频字节。
func FetchDecryptedSodaAudio(song *model.Song) ([]byte, error) {
	info, err := ResolveSodaDownloadInfo(song, "")
	if err != nil {
		return nil, err
	}

	encryptedData, _, err := FetchBytesWithMime(info.URL, "soda")
	if err != nil {
		return nil, err
	}

	// 汽水 SEO 路径返回明文 m4a（无 play_auth），只需下载无需解密。
	if strings.TrimSpace(info.PlayAuth) == "" {
		return encryptedData, nil
	}
	return soda.DecryptAudio(encryptedData, info.PlayAuth)
}

// ResolveMiguDownloadInfo applies the configured or requested quality and
// falls back through lower Migu tiers when the requested stream is missing.
func ResolveMiguDownloadInfo(song *model.Song, requestedQuality string) (*migu.DownloadInfo, error) {
	miguInst := migu.New(CM.Get("migu"))
	return resolveWithAudioQualityFallback(
		song,
		requestedQuality,
		func(quality string) (*migu.DownloadInfo, error) {
			return miguInst.GetDownloadInfoWithQuality(song, quality)
		},
		func(info *migu.DownloadInfo) bool {
			return info != nil && strings.TrimSpace(info.URL) != ""
		},
	)
}

// FetchDecryptedMiguAudio downloads a Migu stream and decrypts Z3D output.
func FetchDecryptedMiguAudio(song *model.Song) ([]byte, error) {
	info, err := ResolveMiguDownloadInfo(song, "")
	if err != nil {
		return nil, err
	}
	return fetchMiguAudio(info)
}

func fetchMiguAudio(info *migu.DownloadInfo) ([]byte, error) {
	if info == nil {
		return nil, errors.New("migu download info is nil")
	}
	fileData, _, err := FetchBytesWithMime(info.URL, "migu")
	if err != nil {
		return nil, err
	}
	if !info.Encrypted {
		return fileData, nil
	}
	return migu.DecryptAudio(fileData, info.FileKey)
}

func fetchSongAudio(song *model.Song) ([]byte, string, error) {
	if song.Source == "soda" {
		finalData, err := FetchDecryptedSodaAudio(song)
		if err != nil {
			return nil, "", err
		}
		return finalData, "", nil
	}
	if song.Source == "migu" {
		finalData, err := FetchDecryptedMiguAudio(song)
		if err != nil {
			return nil, "", err
		}
		return finalData, "", nil
	}

	// 直链先查缓存（预取/换源校验可能已经解析过），命中即省掉一次源方接口往返。
	resolveStart := time.Now()
	urlStr, err := ResolveDownloadURL(song)
	resolveMS := time.Since(resolveStart).Milliseconds()
	if err != nil || urlStr == "" {
		return nil, "", fmt.Errorf("resolve download url: %w", err)
	}

	data, contentType, err := FetchBytesWithMime(urlStr, song.Source)
	if err == nil {
		if PerfLogEnabled() {
			log.Printf("[perf] %s/%s resolve=%dms fetch=%dms bytes=%d", song.Source, song.ID, resolveMS, time.Since(resolveStart).Milliseconds()-resolveMS, len(data))
		}
		return data, contentType, nil
	}
	// 缓存里的直链可能已过期，剔除后强制重新解析一次。
	ForgetDownloadURL(song.Source, song.ID)
	if urlStr, retryErr := resolveDownloadURLUncached(song); retryErr == nil && urlStr != "" {
		return FetchBytesWithMime(urlStr, song.Source)
	}
	return nil, "", err
}
