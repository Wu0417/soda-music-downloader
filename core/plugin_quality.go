package core

import (
	"errors"
	"fmt"
	"strings"

	"github.com/guohuiyuan/music-lib/model"
)

// SourceQualityOption 是界面上展示的一档音质：给用户看得懂的标签 + 打通下载用的值。
type SourceQualityOption struct {
	Value  string `json:"value"`
	Label  string `json:"label"`
	Detail string `json:"detail,omitempty"`
	// Bitrate 估算码率（kbps）与 Size 估算体积（字节），界面按歌曲时长算「约 xx MB」。
	Bitrate int   `json:"bitrate,omitempty"`
	Size    int64 `json:"size,omitempty"`
}

// qualityBitrateKbps 给每档音质一个典型码率，用来在下载前估算文件体积。
func qualityBitrateKbps(value string) int {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "flac24bit", "flac24", "master":
		return 2304
	case "flac", "lossless", "hires", "spatial":
		return 900
	case "atmos", "vivid":
		return 640
	case "320k", "320", "high", "exhigh":
		return 320
	case "192k", "192", "higher":
		return 192
	case "128k", "128", "standard":
		return 128
	case "64k", "64", "low":
		return 64
	}
	return 0
}

// withEstimatedSize 补上码率与体积估算（时长未知时留空，界面就不显示体积）。
func withEstimatedSize(option SourceQualityOption, duration int) SourceQualityOption {
	option.Bitrate = qualityBitrateKbps(option.Value)
	if option.Bitrate > 0 && duration > 0 {
		option.Size = int64(duration) * int64(option.Bitrate) * 1000 / 8
	}
	return option
}

type pluginQualitiesResponse struct {
	Qualities []string            `json:"qualities"`
	Platforms map[string][]string `json:"platforms"`
	Platform  string              `json:"platform"`
	Error     string              `json:"error"`
}

// pluginQualityLabel 把音源脚本里的档位键翻成中文标签。
func pluginQualityLabel(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "flac24bit", "flac24":
		return "母带级 FLAC 24bit"
	case "flac", "lossless":
		return "无损 FLAC"
	case "320k", "320":
		return "320k 高品"
	case "192k", "192":
		return "192k"
	case "128k", "128":
		return "128k 标准"
	case "hires":
		return "Hi-Res"
	case "atmos":
		return "杜比全景声"
	case "master":
		return "母带"
	default:
		return strings.ToUpper(strings.TrimSpace(value))
	}
}

// pluginQualitySong 把歌曲转成插件协议的 song 结构，附带平台信息，
// 这样音源脚本能按「这首歌来自哪个平台」回答真实可用档位。
func pluginQualitySong(song *model.Song) pluginSong {
	if song == nil {
		return pluginSong{}
	}
	return pluginSong{
		ID:       song.ID,
		Name:     song.Name,
		Artist:   song.Artist,
		Album:    song.Album,
		AlbumID:  song.AlbumID,
		Duration: song.Duration,
		Cover:    song.Cover,
		Ext:      song.Ext,
		Link:     song.Link,
		Bitrate:  song.Bitrate,
		Size:     song.Size,
		Extra:    song.Extra,
	}
}

// PluginSourceQualities 读出某个 LX 音源插件声明支持的音质档位。
// 会员曲与非会员曲由脚本内部按 Cookie 判定，这里读到的是当前 Cookie 下真实的档位。
func PluginSourceQualities(source string, song *model.Song) ([]SourceQualityOption, error) {
	entry, ok := findPlugin(source)
	if !ok {
		return nil, fmt.Errorf("未知的音源插件：%s", source)
	}
	payload := map[string]any{"action": "qualities", "song": pluginQualitySong(song)}
	var resp pluginQualitiesResponse
	if err := entry.call(payload, &resp); err != nil {
		return nil, err
	}
	if strings.TrimSpace(resp.Error) != "" {
		return nil, errors.New(resp.Error)
	}
	options := make([]SourceQualityOption, 0, len(resp.Qualities))
	for _, value := range resp.Qualities {
		value = strings.ToLower(strings.TrimSpace(value))
		if value == "" {
			continue
		}
		option := SourceQualityOption{Value: value, Label: pluginQualityLabel(value)}
		if resp.Platform != "" {
			option.Detail = resp.Platform
		}
		options = append(options, withEstimatedSize(option, song.Duration))
	}
	// 音源没声明档位就返回空，界面按「未识别」处理，不再凭空造 320k/128k。
	return options, nil
}

// SourceQualityOptions 给界面统一入口：插件源走脚本声明，原生平台走内置档位表。
// 只读清单、不探测、不占网速，点开下载面板时立刻能出结果。
func SourceQualityOptions(source string, song *model.Song) ([]SourceQualityOption, error) {
	source = strings.ToLower(strings.TrimSpace(source))
	if IsPluginSource(source) {
		return PluginSourceQualities(source, song)
	}
	choices, ok := audioQualityChoicesForSource(source)
	if !ok || len(choices) == 0 {
		return nil, nil
	}
	options := make([]SourceQualityOption, 0, len(choices))
	for _, choice := range choices {
		label := strings.TrimSpace(choice.Label)
		if label == "" {
			label = pluginQualityLabel(string(choice.Value))
		}
		options = append(options, withEstimatedSize(SourceQualityOption{
			Value:  string(choice.Value),
			Label:  label,
			Detail: strings.TrimSpace(choice.Format),
		}, song.Duration))
	}
	return options, nil
}