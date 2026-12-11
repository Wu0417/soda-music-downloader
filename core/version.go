package core

// AppVersion 是当前运行的软件版本号。
//
// 为了和仓库里的 Release 永远保持一致，这个值会在发布构建时被 CI 用
//   -ldflags "-X github.com/guohuiyuan/go-music-dl/core.AppVersion=<tag 去掉 v>"
// 覆盖；本地 `go build` 时保留下面的默认值。
// 因此发布出来的每个版本都会自报自己的 tag，检查更新时不会出现
// 「装的明明是最新版却一直提示有新版本」的情况。
var AppVersion = "1.4.0"
