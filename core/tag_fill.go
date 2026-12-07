package core

import (
	"bytes"
	"encoding/binary"
	"errors"
	"strings"

	"github.com/guohuiyuan/music-lib/model"
)

// FLAC 的原生标签写入：环境里没有 ffmpeg 时，下载完成的 flac 也能写入
// 标题、歌手、专辑、歌词和封面（VORBIS_COMMENT + PICTURE）。
// mp3 走 service.go 里的 ID3v2.3 原生写入器，其余容器仍交给 ffmpeg。

// applyNativeTags 在内存中写入标签，返回新的文件内容。
func applyNativeTags(data []byte, ext string, song *model.Song, lyric string, cover []byte, coverMime string) ([]byte, error) {
	if song == nil {
		return data, errors.New("song is nil")
	}
	switch strings.ToLower(strings.TrimSpace(ext)) {
	case "flac":
		return writeFLACTags(data, song, lyric, cover, coverMime)
	default:
		return data, errors.New("unsupported container for native tags")
	}
}

func tagText(value string) string {
	value = strings.TrimSpace(value)
	if value == "" || value == "Unknown" {
		return ""
	}
	return value
}

type flacBlock struct {
	kind byte
	data []byte
}

func parseFLACBlocks(data []byte) ([]flacBlock, []byte, error) {
	if len(data) < 4 || string(data[:4]) != "fLaC" {
		return nil, nil, errors.New("not a flac stream")
	}
	offset := 4
	blocks := make([]flacBlock, 0, 8)
	for {
		if offset+4 > len(data) {
			return nil, nil, errors.New("truncated flac metadata")
		}
		header := data[offset]
		last := header&0x80 != 0
		kind := header & 0x7F
		length := int(data[offset+1])<<16 | int(data[offset+2])<<8 | int(data[offset+3])
		offset += 4
		if length < 0 || offset+length > len(data) {
			return nil, nil, errors.New("truncated flac block")
		}
		blocks = append(blocks, flacBlock{kind: kind, data: data[offset : offset+length]})
		offset += length
		if last {
			break
		}
	}
	return blocks, data[offset:], nil
}

func flacLE32(value uint32) []byte {
	return []byte{byte(value), byte(value >> 8), byte(value >> 16), byte(value >> 24)}
}

func readVorbisComment(data []byte) (string, []string) {
	vendor := "Soda Music Downloader"
	entries := make([]string, 0, 8)
	if len(data) < 4 {
		return vendor, entries
	}
	vendorLen := binary.LittleEndian.Uint32(data[:4])
	rest := data[4:]
	if int(vendorLen) <= len(rest) {
		vendor = string(rest[:vendorLen])
		rest = rest[vendorLen:]
	} else {
		return vendor, entries
	}
	if len(rest) < 4 {
		return vendor, entries
	}
	count := binary.LittleEndian.Uint32(rest[:4])
	rest = rest[4:]
	for i := uint32(0); i < count && len(rest) >= 4; i++ {
		l := binary.LittleEndian.Uint32(rest[:4])
		rest = rest[4:]
		if int(l) > len(rest) {
			break
		}
		entries = append(entries, string(rest[:l]))
		rest = rest[l:]
	}
	return vendor, entries
}

// buildVorbisComment 保留原有字段，只补写缺失的键，避免覆盖用户已编辑的信息。
func buildVorbisComment(existing []byte, fields [][2]string) []byte {
	vendor, entries := readVorbisComment(existing)
	present := make(map[string]bool, len(entries))
	for _, entry := range entries {
		if key, _, ok := strings.Cut(entry, "="); ok {
			present[strings.ToUpper(strings.TrimSpace(key))] = true
		}
	}
	for _, field := range fields {
		key := strings.ToUpper(field[0])
		if present[key] || strings.TrimSpace(field[1]) == "" {
			continue
		}
		entries = append(entries, key+"="+field[1])
		present[key] = true
	}

	var out bytes.Buffer
	out.Write(flacLE32(uint32(len(vendor))))
	out.WriteString(vendor)
	out.Write(flacLE32(uint32(len(entries))))
	for _, entry := range entries {
		out.Write(flacLE32(uint32(len(entry))))
		out.WriteString(entry)
	}
	return out.Bytes()
}

func buildFLACPicture(cover []byte, coverMime string) []byte {
	mime := strings.TrimSpace(strings.ToLower(coverMime))
	if mime == "" || (mime != "image/png" && mime != "image/jpeg" && mime != "image/webp") {
		if len(cover) > 8 && bytes.HasPrefix(cover, []byte("\x89PNG")) {
			mime = "image/png"
		} else {
			mime = "image/jpeg"
		}
	}
	var buf bytes.Buffer
	buf.Write(flacLE32(3)) // 封面类型：front cover
	buf.Write(flacLE32(uint32(len(mime))))
	buf.WriteString(mime)
	buf.Write(flacLE32(0)) // description
	buf.Write(flacLE32(0)) // width
	buf.Write(flacLE32(0)) // height
	buf.Write(flacLE32(0)) // depth
	buf.Write(flacLE32(0)) // colors
	buf.Write(flacLE32(uint32(len(cover))))
	buf.Write(cover)
	return buf.Bytes()
}

func writeFLACTags(data []byte, song *model.Song, lyric string, cover []byte, coverMime string) ([]byte, error) {
	blocks, audio, err := parseFLACBlocks(data)
	if err != nil {
		return data, err
	}

	fields := make([][2]string, 0, 5)
	if value := tagText(song.Name); value != "" {
		fields = append(fields, [2]string{"TITLE", value})
	}
	if value := tagText(song.Artist); value != "" {
		fields = append(fields, [2]string{"ARTIST", value})
	}
	if value := tagText(song.Album); value != "" {
		fields = append(fields, [2]string{"ALBUM", value})
	}
	if value := tagText(song.Source); value != "" {
		fields = append(fields, [2]string{"SOURCE", value})
	}
	if lyric = strings.TrimSpace(lyric); lyric != "" {
		fields = append(fields, [2]string{"LYRICS", lyric})
	}

	rebuilt := make([]flacBlock, 0, len(blocks)+2)
	commentIndex := -1
	hasPicture := false
	var existingComment []byte
	for _, block := range blocks {
		switch block.kind {
		case 4:
			commentIndex = len(rebuilt)
			existingComment = block.data
			rebuilt = append(rebuilt, block)
		case 6:
			hasPicture = true
			rebuilt = append(rebuilt, block)
		case 1:
			// 丢弃 padding，新块直接占用这段空间。
		default:
			rebuilt = append(rebuilt, block)
		}
	}

	comment := buildVorbisComment(existingComment, fields)
	if commentIndex >= 0 {
		rebuilt[commentIndex] = flacBlock{kind: 4, data: comment}
	} else {
		rebuilt = append(rebuilt, flacBlock{kind: 4, data: comment})
	}
	if len(cover) > 0 && !hasPicture {
		rebuilt = append(rebuilt, flacBlock{kind: 6, data: buildFLACPicture(cover, coverMime)})
	}

	var out bytes.Buffer
	out.WriteString("fLaC")
	for i, block := range rebuilt {
		header := block.kind
		if i == len(rebuilt)-1 {
			header |= 0x80
		}
		out.WriteByte(header)
		out.WriteByte(byte(len(block.data) >> 16))
		out.WriteByte(byte(len(block.data) >> 8))
		out.WriteByte(byte(len(block.data)))
		out.Write(block.data)
	}
	out.Write(audio)
	return out.Bytes(), nil
}
