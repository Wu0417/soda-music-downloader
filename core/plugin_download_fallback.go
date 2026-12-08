package core

import (
	"errors"
	"strings"

	"github.com/guohuiyuan/music-lib/model"
)

// IsPluginSource reports whether the given source id belongs to a plugin.
func IsPluginSource(source string) bool {
	_, ok := findPlugin(source)
	return ok
}

// PluginFallbackDownloadURL lets a plugin source hand a song id that came from
// one of its upstream platforms (see pluginMergedSearch) to that platform's
// native download resolver. The plugin itself only understands ids produced by
// its own script, so upstream rows would otherwise fail with "Failed to get URL".
func PluginFallbackDownloadURL(source string, song model.Song) (string, error) {
	platforms := pluginPlatforms(source)
	if len(platforms) == 0 {
		return "", errors.New("no upstream platform declared")
	}
	var lastErr error
	for _, platform := range platforms {
		fn := GetDownloadFunc(platform)
		if fn == nil {
			continue
		}
		candidate := song
		candidate.Source = platform
		url, err := fn(&candidate)
		if err == nil && strings.TrimSpace(url) != "" {
			return url, nil
		}
		if err != nil {
			lastErr = err
		}
	}
	if lastErr == nil {
		lastErr = errors.New("no upstream platform could resolve this id")
	}
	return "", lastErr
}