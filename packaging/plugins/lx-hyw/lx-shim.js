#!/usr/bin/env node
/*
 * LX(落雪) 音源 -> Soda Music Downloader 插件适配垫片  v2
 *
 * 用法:
 *   node.exe lx-shim.js <target.js> [platform] [search.js] [searchPlatform]
 *
 *   target.js        执行取直链和/或搜索的音源脚本
 *   platform         目标平台(tx/wy/kw/kg/mg/...)；省略时自动挑
 *   search.js        可选：只用来搜索的另一个音源脚本（目标脚本不支持搜索时补位）
 *   searchPlatform   搜索脚本里用哪个平台（默认自动挑支持搜索的）
 *
 * 协议: 读 stdin 一行 JSON, 往 stdout 写一行 JSON
 *   {"action":"search","keyword":"晴天"} -> {"songs":[...]}
 *   {"action":"url","song":{...}}        -> {"url":"...","ext":"mp3"}
 *   出错 -> {"error":"..."}
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

console.log = (...a) => console.error(...a);
console.info = (...a) => console.error(...a);
console.warn = (...a) => console.error(...a);

const EVENT_NAMES = {
  request: 'request',
  inited: 'inited',
  updateAlert: 'updateAlert',
  showUpdateAlert: 'showUpdateAlert',
  showConfigView: 'showConfigView',
  log: 'log'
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

/* ---------- 一个音源脚本 = 一个独立沙箱 ---------- */

function makeLx() {
  const handlers = {};
  const sent = {};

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
    if (options.body !== undefined && options.body !== null) {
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
        if (typeof callback === 'function') callback(e);
        else throw e;
      });
    return p;
  }

  const lx = {
    EVENT_NAMES,
    env: 'desktop',
    version: '2.10.0',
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
        randomBytes(n) { return crypto.randomBytes(n); },
        aesEncrypt(buffer, mode, key, iv) {
          const alg = /ecb$/i.test(String(mode || '')) ? 'aes-128-ecb' : 'aes-128-cbc';
          const c = crypto.createCipheriv(alg, key, alg.endsWith('ecb') ? null : iv);
          return Buffer.concat([c.update(Buffer.from(buffer)), c.final()]);
        },
        rsaEncrypt(buffer, key) {
          return crypto.publicEncrypt({ key, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(buffer));
        }
      }
    },
    currentScriptInfo: { name: '', rawScript: '' }
  };

  return { lx, handlers, sent, request };
}

function loadScript(file) {
  const { lx, handlers, sent } = makeLx();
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
    const code = fs.readFileSync(path.resolve(file), 'utf8');
    vm.runInContext(code, ctx, { filename: path.basename(file), displayErrors: true });
  } catch (e) {
    error = e;
  }

  return {
    file,
    handlers,
    sent,
    error,
    inited: () => sent[EVENT_NAMES.inited] || null,
    requestHandler: () => (handlers[EVENT_NAMES.request] || []).slice(-1)[0]
  };
}

/* ---------- 等待 inited（有些脚本异步 send） ---------- */

async function waitInited(script, ms) {
  const deadline = Date.now() + (ms || 800);
  while (Date.now() < deadline) {
    if (script.inited()) return true;
    await new Promise((r) => setTimeout(r, 20));
  }
  return Boolean(script.inited());
}

function pickPlatform(script, wanted) {
  const info = script.inited() || {};
  const sources = info.sources || {};
  if (wanted && sources[wanted]) return wanted;
  const ids = Object.keys(sources);
  const withSearch = ids.find((id) => {
    const a = (sources[id] && sources[id].actions) || [];
    return a.includes('search') || a.includes('musicSearch');
  });
  return withSearch || ids[0] || wanted;
}

function actionsOf(script, platform) {
  const info = script.inited() || {};
  const s = (info.sources || {})[platform];
  return (s && Array.isArray(s.actions)) ? s.actions : [];
}

function qualitiesOf(script, platform) {
  const info = script.inited() || {};
  const s = (info.sources || {})[platform];
  return (s && Array.isArray(s.qualitys)) ? s.qualitys : [];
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

function normalizeSongs(list) {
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
      extra: { lx_source: s.source || '' }
    }));
}

async function doSearch(ctx, req) {
  const keyword = String(req.keyword || '').trim();
  if (!keyword) throw new Error('缺少 keyword');

  const self = ctx.target;
  const selfActs = actionsOf(self, ctx.platform);
  let action = null;
  if (selfActs.includes('search')) action = 'search';
  else if (selfActs.includes('musicSearch')) action = 'musicSearch';

  if (action) {
    const songs = normalizeSongs(await callRequest(self, ctx.platform, action, { keyword, page: 1, limit: 20, type: 'music' }, 9000));
    if (!songs.length) throw new Error('搜索结果为空');
    return { songs };
  }

  // 目标脚本不会搜：用搜索脚本补位
  if (!ctx.searcher) throw new Error('平台 ' + ctx.platform + ' 不支持搜索，也没有配置搜索补位脚本');
  const sActs = actionsOf(ctx.searcher, ctx.searchPlatform);
  const sAction = sActs.includes('search') ? 'search' : (sActs.includes('musicSearch') ? 'musicSearch' : null);
  if (!sAction) throw new Error('搜索补位平台 ' + ctx.searchPlatform + ' 也不支持搜索');
  const songs = normalizeSongs(await callRequest(ctx.searcher, ctx.searchPlatform, sAction, { keyword, page: 1, limit: 20, type: 'music' }, 9000));
  if (!songs.length) throw new Error('搜索结果为空');
  return { songs };
}

async function doUrl(ctx, req) {
  const song = req.song || {};
  const musicInfo = {
    name: song.name || '',
    songmid: song.id || '',
    singer: song.artist || '',
    albumName: song.album || '',
    album: song.album || '',
    id: song.id || '',
    source: ctx.platform,
    meta: {},
    interval: ''
  };
  const declared = qualitiesOf(ctx.target, ctx.platform);
  const tryList = ['320k', '128k'].filter((q) => !declared.length || declared.includes(q));
  if (!tryList.length) tryList.push(declared[0]);

  const fails = [];
  for (const quality of tryList) {
    try {
      const url = await callRequest(ctx.target, ctx.platform, 'musicUrl', { musicInfo, type: quality }, 13000);
      if (typeof url === 'string' && /^https?:\/\//i.test(url.trim())) {
        return { url: url.trim(), ext: guessExt(url, song.ext) };
      }
      if (url && typeof url === 'object' && typeof url.url === 'string' && /^https?:\/\//i.test(url.url)) {
        return { url: url.url, ext: guessExt(url.url, song.ext) };
      }
      fails.push(quality + ':返回格式不对');
    } catch (e) {
      fails.push(quality + ':' + (e && e.message ? e.message : String(e)));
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
    const targetFile = argv[0];
    if (!targetFile) throw new Error('缺少音源脚本路径');

    const target = loadScript(targetFile);
    const platformWanted = argv[1];
    const searchFile = argv[2];
    const searchPlatformWanted = argv[3];

    await waitInited(target, 900);
    const platform = pickPlatform(target, platformWanted);

    let searcher = null;
    let searchPlatform = null;
    if (searchFile) {
      searcher = loadScript(searchFile);
      await waitInited(searcher, 900);
      searchPlatform = pickPlatform(searcher, searchPlatformWanted);
    }

    const ctx = { target, platform, searcher, searchPlatform };

    const input = fs.readFileSync(0, 'utf8');
    const line = input.trim().split('\n').filter(Boolean).pop();
    if (!line) throw new Error('没有收到请求');
    const req = JSON.parse(line);

    if (req.action === 'search') return out(await doSearch(ctx, req));
    if (req.action === 'url') return out(await doUrl(ctx, req));
    throw new Error('不支持的动作: ' + req.action);
  } catch (e) {
    out({ error: e && e.message ? e.message : String(e) });
  }
})();