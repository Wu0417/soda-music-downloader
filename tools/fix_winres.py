"""在发布新版本前同步 exe 的版本资源（FileDescription / ProductName / FileVersion）。

用途：
  1. CI 用 -ldflags 只注入 core.AppVersion，不会改 exe 内的 RT_VERSION 资源；
     资源里如果留着旧版本号或旧描述，任务管理器会显示错的东西（曾经显示成仓库网址）。
  2. 这个脚本把 winres/*.json 里的版本字段改成目标版本，然后需要再跑一次 go-winres：

       python tools/fix_winres.py 1.3.5
       go-winres make --in winres/desktop_go.winres.json --out desktop_go/rsrc
       go-winres make --in winres/winres.json --out cmd/music-dl/rsrc

不传版本号时，从 core/version.go 里的 AppVersion 读取。
"""

import datetime
import io
import json
import os
import re
import sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

TARGETS = [
    (os.path.join(BASE, "winres", "desktop_go.winres.json"), "tvt-music-desktop", "TvT Music.exe"),
    (os.path.join(BASE, "winres", "winres.json"), "tvt-music-cli", "music-dl.exe"),
]


def read_version():
    if len(sys.argv) > 1:
        return sys.argv[1].lstrip("vV").strip()
    path = os.path.join(BASE, "core", "version.go")
    text = io.open(path, encoding="utf-8").read()
    match = re.search(r'AppVersion\s*=\s*"([^"]+)"', text)
    if not match:
        raise SystemExit("无法从 core/version.go 读取 AppVersion，请显式传入版本号")
    return match.group(1)


def main():
    version = read_version()
    if not re.match(r"^\d+(\.\d+){1,3}$", version):
        raise SystemExit(f"版本号格式不对：{version}")
    numeric = version if version.count(".") >= 3 else version + ".0"
    tag = "v" + version

    for path, internal, original in TARGETS:
        with io.open(path, encoding="utf-8") as handle:
            data = json.load(handle)
        fixed = data["RT_VERSION"]["#1"]["0000"]["fixed"]
        fixed["file_version"] = numeric
        fixed["product_version"] = tag
        fixed["timestamp"] = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
        info = data["RT_VERSION"]["#1"]["0000"]["info"]["0409"]
        info["Comments"] = "TvT Music - 多平台音乐搜索与下载"
        info["CompanyName"] = "TvT Music"
        info["FileDescription"] = "TvT Music"
        info["FileVersion"] = numeric
        info["InternalName"] = internal
        info["LegalCopyright"] = "(c) 2026 TvT Music"
        info["OriginalFilename"] = original
        info["ProductName"] = "TvT Music"
        info["ProductVersion"] = tag
        with io.open(path, "w", encoding="utf-8", newline="") as handle:
            json.dump(data, handle, ensure_ascii=False, indent=2)
        print("updated", os.path.relpath(path, BASE))
    print(f"版本资源已更新到 {tag}，记得再跑 go-winres make 生成 .syso")


if __name__ == "__main__":
    main()