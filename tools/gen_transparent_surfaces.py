# -*- coding: utf-8 -*-
"""扫描 style.css 中所有浅色底/浅色渐变的规则，生成 has-app-bg 模式下的深色覆盖。"""
import io, re

src = io.open(r'D:\Soda Music Downloader\src\go-music-dl\internal\web\templates\static\css\style.css',
              encoding='utf-8').read()
dst = r'D:\Soda Music Downloader\src\go-music-dl\internal\web\templates\static\css\ios.css'

LIGHT_HEX = ['#fff', '#ffffff', '#fbfcfe', '#f7f9fc', '#f8fafc', '#f9fafb', '#fafbfc',
             '#f1f5f9', '#f3f4f6', '#eef2f7', '#eff6ff', '#edf6ff', '#fffafb', '#fff7ed',
             '#fffbf0', '#f6f8fb', '#f2f6fb', '#e8f1fb']
LIGHT_RGBA = ['rgba(255,255,255', 'rgba(255, 255, 255', 'rgba(248,250,252', 'rgba(248, 250, 252',
              'rgba(241,245,249', 'rgba(241, 245, 249']

selectors = []

def is_light(decl):
    d = decl.lower().replace(' ', '')
    if 'background' not in d and 'background-color' not in d and 'background-image' not in d:
        return False
    # 只看 background 相关片段
    for m in re.finditer(r'background(?:-color|-image)?\s*:\s*([^;]+)', decl, re.I):
        val = m.group(1).lower().replace(' ', '')
        if 'gradient' in val:
            hits = sum(1 for h in LIGHT_HEX if h.replace(' ', '') in val)
            if hits >= 1 and not re.search(r'rgba?\(\s*(?:[0-9]|[1-9][0-9]|1[0-9][0-9]),', val):
                return True
        else:
            for h in LIGHT_HEX:
                if val.startswith(h + ';') or val == h or val.startswith(h + '!') or val.startswith(h + ','):
                    return True
            for r in LIGHT_RGBA:
                if val.startswith(r.replace(' ', '')):
                    return True
    return False

# 粗略按块解析
for m in re.finditer(r'([^{}]+)\{([^{}]*)\}', src):
    sel, body = m.group(1).strip(), m.group(2)
    if 'background' not in body.lower():
        continue
    if not is_light(body):
        continue
    for s in sel.split(','):
        s = s.strip()
        if not s or s.startswith('@') or '::' in s:
            continue
        if s.startswith('html') or s.startswith(':root'):
            continue
        if s not in selectors:
            selectors.append(s)

print('matched selectors:', len(selectors))

# 生成规则：每次最多 40 个选择器一组，避免 :is 过长
chunks = [selectors[i:i + 40] for i in range(0, len(selectors), 40)]
out = [u'''

/* ===== 自动生成：清除所有残留的浅色底 / 浅色渐变 =====
   由 tools/gen_transparent_surfaces.py 从 style.css 扫描生成，
   覆盖 cookie 卡片、各类提示块、信息条等一切浅底容器。 */
''']
for ch in chunks:
    inner = ', '.join(ch)
    out.append('html.has-app-bg[data-theme] body :is(' + inner + ') {\n'
               '    background-color: rgba(255, 255, 255, 0.05) !important;\n'
               '    background-image: none !important;\n'
               '    border-color: rgba(255, 255, 255, 0.10) !important;\n'
               '}\n')

# 追加：设置选项卡颜色 + 白底 span
out.append(u'''
html.has-app-bg[data-theme] body .modal .settings-tabs .settings-tab {
    background: transparent !important;
    color: rgba(255, 255, 255, 0.72) !important;
    border: 1px solid transparent !important;
}

html.has-app-bg[data-theme] body .modal .settings-tabs .settings-tab.is-active,
html.has-app-bg[data-theme] body .modal .settings-tabs .settings-tab[aria-selected="true"] {
    background: rgba(255, 255, 255, 0.18) !important;
    color: #FFFFFF !important;
    border: 1px solid rgba(255, 255, 255, 0.28) !important;
    font-weight: 700 !important;
}

html.has-app-bg[data-theme] body .audio-quality-choice span {
    background: transparent !important;
}

html.has-app-bg[data-theme] body #right-toolbar-toggle {
    background: rgba(255, 255, 255, 0.12) !important;
    color: #FFFFFF !important;
}
''')

css = io.open(dst, encoding='utf-8').read().rstrip() + '\n'.join(out)
io.open(dst, 'w', encoding='utf-8', newline='').write(css)
print('ios.css now', len(css), 'chars')