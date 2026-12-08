#!/usr/bin/env node
/*
 * LX(落雪) 音源 -> Soda Music Downloader 插件适配垫片  v3
 *
 * 严格按 LX 自定义源文档实现宿主侧 API：
 *   https://lxmusic.toside.cn/desktop/custom-source
 *   - globalThis.lx = { version, env, currentScriptInfo, EVENT_NAMES, on, send, request, utils }
 *   - send(inited, { sources, openDevTools })，sources 的 key 为 kw/kg/tx/wy/mg/local
 *   - on(request, handler) 处理 musicUrl / lyric / pic，回调必须返回 Promise
 *   - request(url, options, cb) 返回取消函数，不受跨域限制
 *   - utils.buffer / utils.crypto(md5,aesEncrypt,rsaEncrypt,randomBytes) / utils.zlib(inflate,deflate)
 *
 * 用法:
 *   node.exe lx-shim.js --info <target.js>
 *       打印脚本声明的源信息（平台、音质、actions），用来确定插件真实支持的平台
 *
 *   node.exe lx-shim.js <target.js> [platforms] [search.js] [searchPlatforms]
 *       target.js        执行取直链和/或搜索的音源脚本
 *       platforms        逗号分隔的目标平台，如 "kw,mg"；省略则用脚本声明的全部平台
 *       search.js        可选：目标脚本不会搜时用来补位的脚本
 *       searchPlatforms  搜索脚本可用的平台（逗号分隔，省略则用其声明的全部）
 *
 * 插件协议: 读 stdin 一行 JSON, 往 stdout 写一行 JSON
 *   {"action":"search","keyword":"晴天"} -> {"songs":[...]}
 *   {"action":"url","song":{...}}        -> {"url":"...","ext":"mp3"}
 *   出错 -> {"error":"..."}
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const zlib = require('zlib');

// LX 宿主里 console 会写到 DevTools，这里改成 stderr，避免污染 stdout 的单行 JSON。
console.log = (...a) => console.error(...a);
console.info = (...a) => console.error(...a);
console.warn = (...a) => console.error(...a);
console.debug = (...a) => console.error(...a);

const EVENT_NAMES = {
  request: 'request',
  inited: 'inited',
  updateAlert: 'updateAlert'
};

// 文档里的源 key -> Soda 侧平台名
const LX_PLATFORM_NAMES = {
  kw: 'kuwo',
  kg: 'kugou',
  tx: 'qq',
  wy: 'netease',
  mg: 'migu'
};

function guessExt(url, fallback) {
  const m = String(url || '').match(/\.(mp3|flac|m4a|aac|wav|ogg)(\?|$)/i);
  return m ? m[1].toLowerCase() : (fallback || 'mp3');
}

/* ---------- 宿主 Cookie（Soda 通过环境变量 SODA_COOKIES 传进来） ---------- */

const HOST_COOKIES = (() => {
  const raw = process.env.SODA_COOKIES;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    return {};
  }
})();

// 域名后缀 -> 配置里的平台键名
const COOKIE_DOMAINS = [
  ['kuwo.cn', 'kuwo'],
  ['kuwo.com', 'kuwo'],
  ['qq.com', 'qq'],
  ['163.com', 'netease'],
  ['kugou.com', 'kugou'],
  ['migu.cn', 'migu'],
  ['bilibili.com', 'bilibili']
];

// cookieForUrl 按目标域名挑出该带的 Cookie，带登录态才能出 320k。
function cookieForUrl(url) {
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch (e) {
    return '';
  }
  for (const [suffix, source] of COOKIE_DOMAINS) {
    if (host === suffix || host.endsWith('.' + suffix)) {
      const value = HOST_COOKIES[source];
      if (value && String(value).trim()) return String(value).trim();
      return '';
    }
  }
  return '';
}

function hasHeader(headers, name) {
  return Object.keys(headers || {}).some((key) => key.toLowerCase() === name);
}

/* ---------- 脚本头部注释（@name/@description/@version/@author/@homepage） ---------- */

function parseScriptInfo(code) {
  const info = { name: '', description: '', version: '', author: '', homepage: '', rawScript: code };
  const head = code.slice(0, 2000);
  const pick = (key) => {
    const m = head.match(new RegExp('\\*\\s*@' + key + '\\s+(.+)'));
    return m ? m[1].trim() : '';
  };
  info.name = pick('name');
  info.description = pick('description');
  info.version = pick('version');
  info.author = pick('author');
  info.homepage = pick('homepage');
  return info;
}

/* ---------- 一个音源脚本 = 一个独立沙箱 ---------- */

function makeLx(scriptInfo) {
  const handlers = {};
  const sent = {};

  // 文档: request(url, options, callback) 返回取消函数；这里让取消函数同时是 thenable，
  // 兼容少数直接 await lx.request(...) 的脚本。
  function request(url, options, callback) {
    options = options || {};
    const timeout = Number(options.timeout) > 0 ? Number(options.timeout) : 10000;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeout);
    const init = {
      method: (options.method || 'GET').toUpperCase(),
      headers: Object.assign({}, options.headers || {}),
      signal: ac.signal,
      redirect: 'follow'
    };
    // 脚本自己没写 Cookie 时补上宿主的登录态（酷我等平台靠它给高音质）。
    if (!hasHeader(init.headers, 'cookie')) {
      const cookie = cookieForUrl(url);
      if (cookie) init.headers.Cookie = cookie;
    }
    if (options.form) {
      init.headers['Content-Type'] = init.headers['Content-Type'] || 'application/x-www-form-urlencoded';
      init.body = new URLSearchParams(options.form).toString();
    } else if (options.body !== undefined && options.body !== null) {
      init.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    }
    const p = fetch(url, init)
      .then(async (res) => {
        const body = await res.text();
        clearTimeout(timer);
        const payload = {
          statusCode: res.status,
          status: res.status,
          headers: Object.fromEntries(res.headers.entries()),
          body,
          url: res.url,
          raw: res
        };
        if (typeof callback === 'function') callback(null, payload);
        return payload;
      })
      .catch((err) => {
        clearTimeout(timer);
        const e = err instanceof Error ? err : new Error(String(err));
        if (typeof callback === 'function') {
          callback(e);
          return null;
        }
        throw e;
      });

    const cancel = () => {
      try { ac.abort(); } catch (e) { /* ignore */ }
      try { clearTimeout(timer); } catch (e) { /* ignore */ }
    };
    cancel.then = (onOk, onErr) => p.then(onOk, onErr);
    cancel.catch = (onErr) => p.catch(onErr);
    cancel.finally = (fn) => p.finally(fn);
    return cancel;
  }

  const lx = {
    EVENT_NAMES,
    env: 'desktop',
    version: '2.10.0',
    currentScriptInfo: scriptInfo,
    request,
    on(name, handler) {
      if (typeof handler === 'function') (handlers[name] = handlers[name] || []).push(handler);
      return Promise.resolve();
    },
    send(name, data) {
      sent[name] = data;
      return Promise.resolve();
    },
    utils: {
      buffer: {
        from(data, enc) { return Buffer.from(data, enc === 'utf-8' ? 'utf8' : enc || 'utf8'); },
        bufToString(buf, enc) { return Buffer.from(buf).toString(enc === 'utf-8' ? 'utf8' : enc || 'utf8'); }
      },
      crypto: {
        md5(s) { return crypto.createHash('md5').update(String(s)).digest('hex'); },
        randomBytes(n) { return crypto.randomBytes(Number(n) || 16); },
        aesEncrypt(buffer, mode, key, iv) {
          const alg = /ecb$/i.test(String(mode || '')) ? 'aes-128-ecb' : 'aes-128-cbc';
          const c = crypto.createCipheriv(alg, key, alg.endsWith('ecb') ? null : iv);
          return Buffer.concat([c.update(Buffer.from(buffer)), c.final()]);
        },
        rsaEncrypt(buffer, key) {
          return crypto.publicEncrypt({ key, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(buffer));
        }
      },
      zlib: {
        inflate(buffer) {
          return new Promise((resolve, reject) => {
            zlib.inflate(Buffer.from(buffer), (err, out) => (err ? reject(err) : resolve(out)));
          });
        },
        deflate(buffer) {
          return new Promise((resolve, reject) => {
            zlib.deflate(Buffer.from(buffer), (err, out) => (err ? reject(err) : resolve(out)));
          });
        }
      }
    }
  };

  return { lx, handlers, sent };
}

function loadScript(file) {
  const code = fs.readFileSync(path.resolve(file), 'utf8');
  const scriptInfo = parseScriptInfo(code);
  const { lx, handlers, sent } = makeLx(scriptInfo);
  const sandbox = {
    lx,
    on: lx.on,
    send: lx.send,
    request: lx.request,
    EVENT_NAMES,
    console,
    fetch,
    AbortController,
    Headers: typeof Headers !== 'undefined' ? Headers : undefined,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    atob: (s) => Buffer.from(String(s), 'base64').toString('binary'),
    btoa: (s) => Buffer.from(String(s), 'binary').toString('base64'),
    Buffer,
    crypto,
    process: { platform: 'win32', version: 'v22', env: {}, nextTick: (fn) => setTimeout(fn, 0) },
    setTimeout, clearTimeout, setInterval, clearInterval, setImmediate, queueMicrotask
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox, { name: path.basename(file) });

  let error = null;
  try {
    vm.runInContext(code, ctx, { filename: path.basename(file), displayErrors: true });
  } catch (e) {
    error = e;
  }

  return {
    file,
    info: scriptInfo,
    handlers,
    sent,
    error,
    inited: () => sent[EVENT_NAMES.inited] || null,
    requestHandler: () => (handlers[EVENT_NAMES.request] || []).slice(-1)[0]
  };
}

/* ---------- 等待 inited（有些脚本异步 send） ---------- */

async function waitInited(script, ms) {
  const deadline = Date.now() + (ms || 900);
  while (Date.now() < deadline) {
    if (script.inited()) return true;
    await new Promise((r) => setTimeout(r, 20));
  }
  return Boolean(script.inited());
}

function declaredSources(script) {
  const info = script.inited() || {};
  return info.sources && typeof info.sources === 'object' ? info.sources : {};
}

function actionsOf(script, platform) {
  const s = declaredSources(script)[platform];
  return (s && Array.isArray(s.actions)) ? s.actions : [];
}

function qualitiesOf(script, platform) {
  const s = declaredSources(script)[platform];
  return (s && Array.isArray(s.qualitys)) ? s.qualitys : [];
}

function searchActionOf(script, platform) {
  const acts = actionsOf(script, platform);
  if (acts.includes('search')) return 'search';
  if (acts.includes('musicSearch')) return 'musicSearch';
  return null;
}

// 解析逗号分隔的平台串，并过滤成脚本真正声明过的平台。
function resolvePlatforms(script, wanted) {
  const declared = Object.keys(declaredSources(script));
  const list = String(wanted || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (!list.length) return declared;
  const hit = list.filter((p) => declared.includes(p));
  return hit.length ? hit : declared;
}

function parseInterval(v) {
  if (typeof v === 'number' && isFinite(v)) return Math.round(v);
  if (typeof v === 'string') {
    const parts = v.split(':').map((x) => parseInt(x, 10));
    if (parts.length === 2 && parts.every((n) => !isNaN(n))) return parts[0] * 60 + parts[1];
    if (parts.length === 3 && parts.every((n) => !isNaN(n))) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    const n = parseInt(v, 10);
    if (!isNaN(n)) return n;
  }
  return 0;
}

async function callRequest(script, platform, action, payload, timeoutMs) {
  const handler = script.requestHandler();
  if (!handler) {
    throw new Error(script.error ? '脚本加载失败：' + script.error.message : '脚本没有注册 request 处理器');
  }
  const work = Promise.resolve(handler({ action, source: platform, info: payload }));
  const guard = new Promise((_, reject) => setTimeout(() => reject(new Error('音源处理超时')), timeoutMs || 8000));
  return Promise.race([work, guard]);
}

function normalizeSongs(list, platform) {
  if (list && !Array.isArray(list)) {
    if (Array.isArray(list.list)) list = list.list;
    else if (Array.isArray(list.data)) list = list.data;
  }
  if (!Array.isArray(list)) throw new Error('搜索没有返回数组');
  return list
    .filter((s) => s && (s.name || s.songname) && s.id !== undefined && s.id !== null)
    .map((s) => ({
      id: String(s.id),
      name: s.name || s.songname || '',
      artist: s.singer || s.artist || s.singerName || '',
      album: s.albumName || s.album || '',
      album_id: s.albumId ? String(s.albumId) : '',
      duration: parseInterval(s.interval || s.duration || s.time),
      cover: (s.meta && (s.meta.picture || s.meta.picUrl)) || s.img || s.pic || '',
      ext: s.ext || 'mp3',
      link: s.link || '',
      extra: { lx_source: platform || s.source || '' }
    }));
}

// 一个平台该由哪个脚本搜：目标脚本优先，其次补位脚本。
function searcherFor(ctx, platform) {
  if (searchActionOf(ctx.target, platform)) return { script: ctx.target, action: searchActionOf(ctx.target, platform) };
  if (ctx.searcher && searchActionOf(ctx.searcher, platform)) {
    return { script: ctx.searcher, action: searchActionOf(ctx.searcher, platform) };
  }
  return null;
}

async function doSearch(ctx, req) {
  const keyword = String(req.keyword || '').trim();
  if (!keyword) throw new Error('缺少 keyword');

  // 目标脚本声明的每个平台都试一次，合并结果，达到“一个源覆盖多个平台”。
  const jobs = [];
  for (const platform of ctx.platforms) {
    const picked = searcherFor(ctx, platform);
    if (picked) jobs.push({ platform, script: picked.script, action: picked.action });
  }

  // 目标脚本一个平台都搜不了时，退化成用补位脚本声明的平台。
  if (!jobs.length && ctx.searcher) {
    for (const platform of ctx.searchPlatforms) {
      const action = searchActionOf(ctx.searcher, platform);
      if (action) jobs.push({ platform, script: ctx.searcher, action });
    }
  }
  if (!jobs.length) throw new Error('没有可用搜索能力的平台（脚本未声明 search/musicSearch）');

  const results = await Promise.allSettled(
    jobs.map((job) => callRequest(job.script, job.platform, job.action, { keyword, page: 1, limit: 50, type: 'music' }, 9000))
  );

  const songs = [];
  const seen = new Set();
  const errors = [];
  results.forEach((res, i) => {
    if (res.status === 'rejected') {
      errors.push(jobs[i].platform + ':' + (res.reason && res.reason.message ? res.reason.message : String(res.reason)));
      return;
    }
    try {
      for (const song of normalizeSongs(res.value, jobs[i].platform)) {
        const key = jobs[i].platform + '\u0000' + song.id;
        if (seen.has(key)) continue;
        seen.add(key);
        songs.push(song);
      }
    } catch (e) {
      errors.push(jobs[i].platform + ':' + (e && e.message ? e.message : String(e)));
    }
  });

  if (!songs.length) throw new Error(errors.join(' | ') || '搜索结果为空');
  return { songs: songs.slice(0, 200) };
}

// doQualities 读出音源脚本声明的音质档位：用户点下载/保存时据此告诉他有哪些音质可选。
// 会员曲与非会员曲的可见档位由脚本内部按 Cookie 决定，这里只如实转述。
function doQualities(ctx, req) {
  const song = req.song || {};
  const platform = String(req.platform || (song.extra && song.extra.lx_source) || '').trim();
  const platforms = {};
  const union = new Set();
  const targets = platform ? [platform] : ctx.platforms.slice();
  for (const p of targets) {
    const list = qualitiesOf(ctx.target, p).map((q) => String(q).toLowerCase()).filter(Boolean);
    if (list.length) {
      platforms[p] = list;
      list.forEach((q) => union.add(q));
    }
  }
  let qualities = Array.from(union);
  if (!qualities.length) qualities = ['320k', '128k'];
  const rank = { flac24bit: 0, flac: 1, '320k': 2, '192k': 3, '128k': 4 };
  qualities.sort((a, b) => (rank[a] === undefined ? 9 : rank[a]) - (rank[b] === undefined ? 9 : rank[b]));
  return { qualities: qualities, platforms: platforms, platform: platform };
}

async function doUrl(ctx, req) {
  const song = req.song || {};
  const wantPlatform = (song.extra && song.extra.lx_source) || '';
  const order = [];
  if (wantPlatform && ctx.platforms.includes(wantPlatform)) order.push(wantPlatform);
  for (const p of ctx.platforms) if (!order.includes(p)) order.push(p);

  const musicInfo = (platform) => ({
    name: song.name || '',
    songmid: song.id || '',
    singer: song.artist || '',
    albumName: song.album || '',
    album: song.album || '',
    id: song.id || '',
    source: platform,
    meta: {},
    interval: ''
  });

  // 音质阶梯：由高到低。用户指定某一档时先试这一档，失败再按阶梯兜底。
  const LADDER = ['flac24bit', 'flac', '320k', '192k', '128k'];
  const wanted = String((req.quality || (song.extra && song.extra.quality) || '')).trim().toLowerCase();

  const fails = [];
  for (const platform of order) {
    const declared = qualitiesOf(ctx.target, platform).map((q) => String(q).toLowerCase());
    let ladder = LADDER.filter((q) => !declared.length || declared.includes(q));
    if (!ladder.length) ladder = declared.slice();
    if (!ladder.length) ladder = ['320k', '128k'];
    let tryList = ladder;
    if (wanted) {
      tryList = [wanted].concat(ladder.filter((q) => q !== wanted));
    }
    for (const quality of tryList) {
      try {
        const url = await callRequest(ctx.target, platform, 'musicUrl', { musicInfo: musicInfo(platform), type: quality }, 13000);
        if (typeof url === 'string' && /^https?:\/\//i.test(url.trim())) {
          return { url: url.trim(), ext: guessExt(url, song.ext), quality: quality, platform: platform };
        }
        if (url && typeof url === 'object' && typeof url.url === 'string' && /^https?:\/\//i.test(url.url)) {
          return { url: url.url, ext: guessExt(url.url, song.ext), quality: quality, platform: platform };
        }
        fails.push(platform + '/' + quality + ':返回格式不对');
      } catch (e) {
        fails.push(platform + '/' + quality + ':' + (e && e.message ? e.message : String(e)));
      }
    }
  }
  throw new Error(fails.join(' | ') || '取直链失败');
}

function out(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
  process.exit(0);
}

(async () => {
  try {
    const argv = process.argv.slice(2);
    if (!argv[0]) throw new Error('缺少音源脚本路径');

    // --info：只输出脚本声明，供探测/排查用
    if (argv[0] === '--info') {
      const script = loadScript(argv[1]);
      await waitInited(script, 1500);
      const sources = declaredSources(script);
      const summary = {};
      for (const key of Object.keys(sources)) {
        summary[key] = {
          platform: LX_PLATFORM_NAMES[key] || key,
          name: sources[key] && sources[key].name,
          actions: (sources[key] && sources[key].actions) || [],
          qualitys: (sources[key] && sources[key].qualitys) || []
        };
      }
      return out({
        file: path.basename(argv[1]),
        name: script.info.name,
        version: script.info.version,
        error: script.error ? String(script.error.message || script.error) : '',
        sources: summary
      });
    }

    const targetFile = argv[0];
    const target = loadScript(targetFile);
    await waitInited(target, 900);
    const platforms = resolvePlatforms(target, argv[1]);

    let searcher = null;
    let searchPlatforms = [];
    if (argv[2]) {
      searcher = loadScript(argv[2]);
      await waitInited(searcher, 900);
      searchPlatforms = resolvePlatforms(searcher, argv[3]);
    }

    const ctx = { target, platforms, searcher, searchPlatforms };

    const input = fs.readFileSync(0, 'utf8');
    const line = input.trim().split('\n').filter(Boolean).pop();
    if (!line) throw new Error('没有收到请求');
    const req = JSON.parse(line);

    if (req.action === 'search') return out(await doSearch(ctx, req));
    if (req.action === 'url') return out(await doUrl(ctx, req));
    if (req.action === 'qualities') return out(doQualities(ctx, req));
    throw new Error('不支持的动作: ' + req.action);
  } catch (e) {
    out({ error: e && e.message ? e.message : String(e) });
  }
})();