package web

import (
	"bytes"
	"compress/gzip"
	"crypto/sha1"
	"encoding/hex"
	"io/fs"
	"strconv"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
)

// 内嵌静态资源在首次请求时压缩并算出 ETag，之后直接返回缓存好的字节。
// 页面刷新不会再重复做 gzip，WebView 也能用 ETag 命中 304。
type cachedStaticAsset struct {
	raw         []byte
	gzip        []byte
	etag        string
	contentType string
}

var cachedStaticAssets sync.Map

// 静态资源的缓存策略：始终带 ETag 回源校验，命中即 304，
// 既不会拿到旧版本，也不会重复传输和压缩。
const staticAssetCacheControl = "no-cache"

func loadCachedStaticAsset(name, contentType string) (*cachedStaticAsset, error) {
	if value, ok := cachedStaticAssets.Load(name); ok {
		return value.(*cachedStaticAsset), nil
	}
	raw, err := fs.ReadFile(templateFS, name)
	if err != nil {
		return nil, err
	}
	var buf bytes.Buffer
	writer, err := gzip.NewWriterLevel(&buf, gzip.BestSpeed)
	if err != nil {
		return nil, err
	}
	if _, err := writer.Write(raw); err != nil {
		return nil, err
	}
	if err := writer.Close(); err != nil {
		return nil, err
	}
	sum := sha1.Sum(raw)
	asset := &cachedStaticAsset{
		raw:         raw,
		gzip:        buf.Bytes(),
		etag:        `"` + hex.EncodeToString(sum[:]) + `"`,
		contentType: contentType,
	}
	cachedStaticAssets.Store(name, asset)
	return asset, nil
}

// serveCachedStatic 直接写出预压缩结果，命中 ETag 时返回 304。
func serveCachedStatic(name, contentType, cacheControl string) gin.HandlerFunc {
	return func(c *gin.Context) {
		asset, err := loadCachedStaticAsset(name, contentType)
		if err != nil {
			c.Status(404)
			return
		}
		header := c.Writer.Header()
		header.Set("Content-Type", asset.contentType)
		header.Set("ETag", asset.etag)
		header.Set("Cache-Control", cacheControl)
		header.Set("Vary", "Accept-Encoding")
		if matchesETag(c.GetHeader("If-None-Match"), asset.etag) {
			c.Status(304)
			return
		}
		body := asset.raw
		if acceptsGzip(c.GetHeader("Accept-Encoding")) {
			header.Set("Content-Encoding", "gzip")
			body = asset.gzip
		}
		header.Set("Content-Length", strconv.Itoa(len(body)))
		c.Status(200)
		_, _ = c.Writer.Write(body)
	}
}

func matchesETag(header, etag string) bool {
	header = strings.TrimSpace(header)
	if header == "" {
		return false
	}
	if header == "*" {
		return true
	}
	for _, candidate := range strings.Split(header, ",") {
		candidate = strings.TrimSpace(candidate)
		candidate = strings.TrimPrefix(candidate, "W/")
		if candidate == etag {
			return true
		}
	}
	return false
}
