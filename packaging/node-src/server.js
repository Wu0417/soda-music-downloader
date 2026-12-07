'use strict';

/*
 * Soda 本机源服务（node-src）
 *
 * 单个 Node 进程，为酷我 / 酷狗 / 咪咕 提供「搜索 + 直链」聚合接口，
 * 供桌面端在原生取流失败时兜底，也可作为按需加速通道。
 * 零依赖，只用内置模块。
 *
 * 接口：
 *   GET /health                          -> {ok, uptime, providers}
 *   GET /search?p=kuwo,kugou&q=晴天&n=15 -> {results:{kuwo:[...]}, timings:{kuwo:ms}}
 *   GET /url?p=kuwo&id=MUSIC_xxx&br=320  -> {url, ext, provider}
 */

const http = require('http');
const { URL } = require('url');

const PORT = Number(process.env.SODA_SRC_PORT || process.argv[2] || 3001);
const START_AT = Date.now();
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// ---------------------------------------------------------------- 基础工具

const cache = new Map();
const CACHE_MAX = 600;

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.exp < Date.now()) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheSet(key, value, ttlMs) {
  if (cache.size >= CACHE_MAX) {
    const first = cache.keys().next();
    if (!first.done) cache.delete(first.value);
  }
  cache.set(key, { value, exp: Date.now() + ttlMs });
  return value;
}

async function fetchText(url, options = {}, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJSON(url, options = {}, timeoutMs = 6000) {
  const text = await fetchText(url, options, timeoutMs);
  try {
    return JSON.parse(text);
  } catch (_) {
    throw new Error('响应不是合法 JSON');
  }
}

function qs(params) {
  const usp = new URLSearchParams();
  Object.keys(params).forEach((key) => {
    const value = params[key];
    if (value === undefined || value === null || value === '') return;
    usp.set(key, String(value));
  });
  return usp.toString();
}

function fmtDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// 酷我接口返回单引号伪 JSON，还会做 \uXXXX 与 \\u0026 多重转义。
function decodeEscapes(value) {
  if (!value || value.indexOf('\\') < 0) return value;
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch !== '\\' || i + 1 >= value.length) {
      out += ch;
      continue;
    }
    const next = value[i + 1];
    if (next === 'u' && i + 5 < value.length) {
      const code = parseInt(value.slice(i + 2, i + 6), 16);
      if (!Number.isNaN(code)) {
        out += String.fromCharCode(code);
        i += 5;
        continue;
      }
    }
    if (next === '\\' || next === "'" || next === '/') {
      out += next;
      i += 1;
      continue;
    }
    out += ch;
  }
  return out;
}

function cleanText(value) {
  let text = String(value || '');
  for (let i = 0; i < 3; i += 1) {
    const next = decodeEscapes(text);
    if (next === text) break;
    text = next;
  }
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim();
}

// ---------------------------------------------------------------- 酷我

const KUWO = {
  async search(keyword, limit) {
    const url =
      'http://search.kuwo.cn/r.s?' +
      qs({
        all: keyword,
        ft: 'music',
        itemset: 'web_2013',
        client: 'kt',
        pn: 0,
        rn: Math.min(limit, 40),
        rformat: 'json',
        encoding: 'utf8',
      });
    const text = await fetchText(url, { headers: { Referer: 'http://www.kuwo.cn/' } });
    const chunks = text.split("'MUSICRID':").slice(1);
    const songs = [];
    for (const chunk of chunks) {
      const segment = "'MUSICRID':" + chunk;
      const pick = (re) => {
        const m = segment.match(re);
        return m ? m[1] : '';
      };
      const rid = pick(/'MUSICRID':'(MUSIC_\d+)'/);
      const name = cleanText(pick(/'SONGNAME':'([^']*)'/));
      if (!rid || !name) continue;
      const dur = Number(pick(/'DURATION':'(\d+)'/)) || 0;
      const pic = pick(/'web_albumpic_short':'([^']*)'/);
      songs.push({
        id: rid,
        name,
        artist: cleanText(pick(/'ARTIST':'([^']*)'/)),
        album: cleanText(pick(/'ALBUM':'([^']*)'/)),
        duration: dur,
        duration_text: fmtDuration(dur),
        cover: pic ? 'https://img4.kuwo.cn/star/albumcover/' + pic : '',
        source: 'kuwo',
      });
      if (songs.length >= limit) break;
    }
    return songs;
  },

  async url(id) {
    let rid = String(id || '').trim();
    if (!rid) throw new Error('缺少酷我歌曲 id');
    if (!rid.startsWith('MUSIC_')) rid = 'MUSIC_' + rid;
    const base = 'http://antiserver.kuwo.cn/anti.s?' + qs({ format: 'mp3', response: 'url', rid });
    try {
      const json = await fetchJSON(base + '&type=convert_url3', {}, 5000);
      if (json && json.url) return { url: json.url, ext: 'mp3' };
    } catch (_) {
      /* 继续回退 */
    }
    const text = (await fetchText(base + '&type=convert_url', {}, 5000)).trim();
    if (text.startsWith('http')) return { url: text, ext: 'mp3' };
    throw new Error('酷我没有返回可播放地址');
  },
};

// ---------------------------------------------------------------- 酷狗

const KUGOU = {
  async search(keyword, limit) {
    const url =
      'http://mobilecdn.kugou.com/api/v3/search/song?' +
      qs({ format: 'json', keyword, page: 1, pagesize: Math.min(limit, 30), showtype: 1 });
    const json = await fetchJSON(url);
    const info = (json && json.data && json.data.info) || [];
    return info.slice(0, limit).map((item) => {
      const dur = Number(item.duration) || 0;
      return {
        id: item.hash,
        name: cleanText(item.songname),
        artist: cleanText(item.singername),
        album: cleanText(item.album_name),
        duration: dur,
        duration_text: fmtDuration(dur),
        cover: item.album_id ? '' : '',
        source: 'kugou',
        extra: { album_id: String(item.album_id || ''), hash: item.hash },
      };
    });
  },

  async url(id, extra) {
    const hash = String(id || '').trim();
    if (!hash) throw new Error('缺少酷狗歌曲 hash');
    const albumId = (extra && extra.album_id) || '';
    try {
      const url =
        'http://m.kugou.com/app/i/getSongInfo.php?' + qs({ cmd: 'playInfo', hash });
      const json = await fetchJSON(url, { headers: { Referer: 'http://m.kugou.com/' } }, 5000);
      if (json && json.url) return { url: json.url, ext: (json.extName || 'mp3').toLowerCase() };
    } catch (_) {
      /* 继续回退 */
    }
    try {
      const crypto = require('crypto');
      const key = crypto.createHash('md5').update(hash + 'kgcloudv2').digest('hex');
      const url =
        'http://trackercdn.kugou.com/i/v2/?' +
        qs({ key, hash, br: 'hq', appid: 1005, pid: 2, cmd: 25, behavior: 'play' });
      const json = await fetchJSON(url, { headers: { Referer: 'http://www.kugou.com/' } }, 5000);
      if (json && Array.isArray(json.url) && json.url[0]) return { url: json.url[0], ext: 'mp3' };
      if (json && typeof json.url === 'string' && json.url) return { url: json.url, ext: 'mp3' };
      if (json && json.status === 0 && json.error) throw new Error(json.error);
    } catch (err) {
      if (err && /需|支付|付费/.test(String(err.message))) throw err;
    }
    if (albumId) {
      /* 老接口偶发可用，最后再试一次官方 getdata（无需登录的公开曲目） */
      try {
        const mid = 'soda' + Date.now().toString(16);
        const url =
          'http://www.kugou.com/yy/index.php?' +
          qs({ r: 'play/getdata', hash, album_id: albumId, dfid: '-', mid, platid: 4 });
        const json = await fetchJSON(
          url,
          { headers: { Cookie: `kg_mid=${mid}`, Referer: 'http://www.kugou.com/' } },
          5000,
        );
        const data = (json && json.data) || {};
        if (data.play_url) return { url: data.play_url, ext: 'mp3' };
      } catch (_) {
        /* 忽略 */
      }
    }
    throw new Error('酷狗这首需要付费或版权受限，未取到直链');
  },
};

// ---------------------------------------------------------------- 咪咕

const MIGU_SWITCH =
  '{"song":1,"album":0,"singer":0,"tagSong":0,"mvSong":0,"bestShow":1,"lyricSong":0,"playList":0}';

const MIGU = {
  async search(keyword, limit) {
    const url =
      'http://app.c.nf.migu.cn/MIGUM2.0/v1.0/content/search_all.do?' +
      qs({
        text: keyword,
        pageNo: 1,
        pageSize: Math.min(limit, 30),
        searchSwitch: MIGU_SWITCH,
      });
    const json = await fetchJSON(url, { headers: { Referer: 'http://music.migu.cn/' } });
    const list = (json && json.songResultData && json.songResultData.result) || [];
    return list.slice(0, limit).map((item) => {
      const singers = (item.singers || []).map((s) => s.name).filter(Boolean).join(' / ');
      const album = (item.albums && item.albums[0] && item.albums[0].name) || '';
      const dur = Math.round(Number(item.duration) || 0);
      return {
        id: item.copyrightId || item.contentId || item.id,
        name: cleanText(item.name),
        artist: cleanText(singers),
        album: cleanText(album),
        duration: dur,
        duration_text: fmtDuration(dur),
        cover: '',
        source: 'migu',
        extra: {
          copyright_id: String(item.copyrightId || ''),
          content_id: String(item.contentId || ''),
          pic: (item.imgItems && item.imgItems[0] && item.imgItems[0].img) || '',
        },
      };
    });
  },

  async url(id, extra) {
    const copyrightId = (extra && extra.copyright_id) || '';
    if (!copyrightId) throw new Error('咪咕缺少 copyrightId');
    // 咪咕直链需要走带签名的网关，公开接口目前不通，这里如实返回。
    throw new Error('咪咕暂不支持直链取流（仅搜索）');
  },
};

const PROVIDERS = { kuwo: KUWO, kugou: KUGOU, migu: MIGU };

// ---------------------------------------------------------------- HTTP 路由

function sendJSON(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function handleSearch(url, res) {
  const keyword = (url.searchParams.get('q') || '').trim();
  if (!keyword) return sendJSON(res, 400, { error: '缺少关键词 q' });
  const limit = Math.max(1, Math.min(40, Number(url.searchParams.get('n') || 15)));
  const names = (url.searchParams.get('p') || 'kuwo')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => PROVIDERS[s]);
  if (names.length === 0) return sendJSON(res, 400, { error: '没有可用平台' });

  const results = {};
  const timings = {};
  await Promise.all(
    names.map(async (name) => {
      const started = Date.now();
      const key = `s:${name}:${keyword}:${limit}`;
      const cached = cacheGet(key);
      if (cached) {
        results[name] = cached;
        timings[name] = Date.now() - started;
        return;
      }
      try {
        const songs = await PROVIDERS[name].search(keyword, limit);
        results[name] = songs;
        cacheSet(key, songs, 5 * 60 * 1000);
      } catch (err) {
        results[name] = [];
        results[name].error = String(err.message || err);
      }
      timings[name] = Date.now() - started;
    }),
  );
  sendJSON(res, 200, { keyword, results, timings });
}

async function handleURL(url, res) {
  const provider = (url.searchParams.get('p') || '').trim().toLowerCase();
  const id = (url.searchParams.get('id') || '').trim();
  const extra = {};
  for (const [key, value] of url.searchParams.entries()) {
    if (key.startsWith('x_')) extra[key.slice(2)] = value;
  }
  const impl = PROVIDERS[provider];
  if (!impl) return sendJSON(res, 400, { error: '不支持的平台: ' + provider });
  if (!id) return sendJSON(res, 400, { error: '缺少歌曲 id' });
  try {
    const started = Date.now();
    const out = await impl.url(id, extra);
    sendJSON(res, 200, { ...out, provider, elapsed_ms: Date.now() - started });
  } catch (err) {
    sendJSON(res, 502, { error: String(err.message || err), provider });
  }
}

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  } catch (_) {
    return sendJSON(res, 400, { error: 'bad url' });
  }
  if (url.pathname === '/health') {
    return sendJSON(res, 200, {
      ok: true,
      uptime_ms: Date.now() - START_AT,
      providers: Object.keys(PROVIDERS),
    });
  }
  if (url.pathname === '/search') return handleSearch(url, res).catch(() => sendJSON(res, 500, { error: 'internal' }));
  if (url.pathname === '/url') return handleURL(url, res).catch(() => sendJSON(res, 500, { error: 'internal' }));
  sendJSON(res, 404, { error: 'not found' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[soda-src] listening on http://127.0.0.1:${PORT}`);
});