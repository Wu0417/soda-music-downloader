// templates/app.js

const API_ROOT = window.API_ROOT;
const WEB_SETTINGS_KEY = "musicdl:web_settings";
const INSPECT_REQUEST_DELAY_MS = 20;
const INSPECT_MAX_CONCURRENCY = 6;
const INSPECT_SOURCE_MAX_CONCURRENCY = 6;
const INSPECT_SOURCE_MIN_CONCURRENCY = 4;
const INSPECT_RETRY_BASE_DELAY_MS = 1200;
const INSPECT_RETRY_MAX_DELAY_MS = 30000;
const INSPECT_MAX_RETRIES = 2;
const AUTO_SWITCH_INVALID_DELAY_MS = 500;
const DEFAULT_WEB_PAGE_SIZE = 50;
const DEFAULT_CLI_PAGE_SIZE = 20;
const LOCAL_MUSIC_SOURCE = "local";
const LEGACY_LOCAL_MUSIC_SOURCE = "local-file";
const DOWNLOAD_DIR_CUSTOM_VALUE = "__custom__";
const DOWNLOAD_DIR_PRESET_VALUES = [
  "data/downloads",
  "downloads",
  "D:/Music/Downloads",
  "/home/appuser/data",
  "/sdcard/Music",
  "/storage/emulated/0/Music",
  "/sdcard/Download",
];
const DOWNLOAD_DIR_PRESETS = new Set(DOWNLOAD_DIR_PRESET_VALUES);
const DEFAULT_UPDATE_REPO_URL = "https://github.com/Wu0417/soda-music-downloader";
const DEFAULT_GITHUB_PROXY_URL = "https://edgeone.gh-proxy.com";
const DEFAULT_DOWNLOAD_TIP_DURATION = 8;
const DEFAULT_AUDIO_QUALITY = "high";
const DEFAULT_AUDIO_QUALITY_OPTIONS = Object.freeze([
  { value: "master", label: "臻品母带", format: "flac", bitrate: 0, vip: true },
  { value: "atmos_51", label: "全景声 5.1", format: "flac", bitrate: 0, vip: true },
  { value: "atmos", label: "全景声 2.0", format: "flac", bitrate: 0, vip: true },
  { value: "spatial", label: "空间音频", format: "m4a", bitrate: 0, vip: true },
  { value: "hires", label: "Hi-Res 无损", format: "flac", bitrate: 0, vip: true },
  { value: "lossless", label: "无损音质", format: "flac", bitrate: 0, vip: true },
  { value: "ultra", label: "超高品质", format: "ogg", bitrate: 640, vip: true },
  { value: "high", label: "高品质", format: "mp3", bitrate: 320, vip: false },
  { value: "higher", label: "较高品质", format: "mp3", bitrate: 192, vip: false },
  { value: "standard", label: "标准音质", format: "mp3", bitrate: 128, vip: false },
  { value: "low", label: "低品质", format: "mp3", bitrate: 64, vip: false },
  { value: "preview", label: "试听片段", format: "m4a", bitrate: 0, vip: false },
]);
const AUDIO_QUALITY_SOURCES = Object.freeze([
  "netease",
  "qq",
  "kugou",
  "kuwo",
  "migu",
  "soda",
  "apple",
  "spotify",
  "qianqian",
  "joox",
  "bilibili",
  "fivesing",
  "jamendo",
]);
const AUDIO_QUALITY_SOURCE_LABELS = Object.freeze({
  qq: "QQ 音乐",
  netease: "网易云音乐",
  kugou: "酷狗音乐",
  kuwo: "酷我音乐",
  migu: "咪咕音乐",
  soda: "汽水音乐",
  qianqian: "千千音乐",
  apple: "Apple Music",
  spotify: "Spotify",
  fivesing: "5sing",
  jamendo: "Jamendo",
  joox: "JOOX",
  bilibili: "Bilibili",
});
const OPEN_CONFIG_QUERY = "open_config";
const SCHEDULED_PLAYBACK_STORAGE_KEY = "musicdl:scheduledStop";
const SCHEDULED_PLAYBACK_LEGACY_STORAGE_KEY = "musicdl:scheduledPlayback";
const SCHEDULED_PLAYBACK_WAKE_INTERVAL_MS = 30000;
const GITHUB_PROXY_PRESETS = [
  "https://edgeone.gh-proxy.com",
  "https://hk.gh-proxy.com/",
  "https://gh-proxy.com/",
  "https://gh.llkk.cc",
];
const DEFAULT_SHORTCUT_PLAY_PAUSE = "Space";
const DEFAULT_LYRIC_FONT_FAMILY = "system";
const DEFAULT_LYRIC_FONT_SIZE = 24;
const DEFAULT_LYRIC_OFFSET_X = 50;
const DEFAULT_LYRIC_OPACITY = 88;
const DEFAULT_THEME_MODE = "light";
const DEFAULT_THEME_PACK = "default";
const THEME_PACKS = ["default", "nord", "catppuccin-mocha"];
const DEFAULT_ACCENT_COLOR = "#007AFF";

// 自定义背景：图片由本机服务落盘（backgrounds/ 目录），设置里只存文件名。
const DEFAULT_BACKGROUND_OPACITY = 55;
const BACKGROUND_IMAGE_PATTERN =
  /^background-[0-9a-f]{8,16}\.(jpg|jpeg|png|webp|bmp|gif)$/i;

function normalizeBackgroundImage(value) {
  const name = String(value || "")
    .trim()
    .toLowerCase();
  return BACKGROUND_IMAGE_PATTERN.test(name) ? name : "";
}

function normalizeBackgroundOpacity(value) {
  const numeric = Number.parseInt(value, 10);
  if (!Number.isFinite(numeric)) return DEFAULT_BACKGROUND_OPACITY;
  return Math.min(100, Math.max(10, numeric));
}

function appBackgroundUrl(name) {
  return `${API_ROOT}/background?name=${encodeURIComponent(name)}`;
}
const DEFAULT_LYRIC_HIGHLIGHT_COLOR = "#007AFF";
const SYSTEM_THEME_QUERY = window.matchMedia
  ? window.matchMedia("(prefers-color-scheme: dark)")
  : null;
const LYRIC_FONT_FAMILIES = Object.freeze({
  system:
    '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", "PingFang SC", -apple-system, BlinkMacSystemFont, sans-serif',
  sans: '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", "PingFang SC", sans-serif',
  serif: '"Songti SC", SimSun, "Noto Serif CJK SC", serif',
  yahei: '"Microsoft YaHei", "PingFang SC", sans-serif',
  pingfang: '"PingFang SC", "Microsoft YaHei", sans-serif',
  "source-han":
    '"Source Han Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif',
  lxgw: '"LXGW WenKai", "KaiTi", "STKaiti", serif',
});

function isLocalMusicSourceValue(source) {
  const value = String(source || "").trim();
  return value === LOCAL_MUSIC_SOURCE || value === LEGACY_LOCAL_MUSIC_SOURCE;
}

let webSettings = {
  embedDownload: true,
  downloadLyricsToLocal: false,
  webdavDirectOnly: false,
  downloadDir: "data/downloads",
  downloadFilenameTemplate: "{name} - {artist}",
  downloadTipDuration: DEFAULT_DOWNLOAD_TIP_DURATION,
  defaultAudioQuality: DEFAULT_AUDIO_QUALITY,
  audioQualityDefaults: {},
  webdavEnabled: false,
  webdavUrl: "",
  webdavUsername: "",
  webdavPassword: "",
  webdavDir: "music-dl",
  disableFloatingLyrics: false,
  bluetoothLyric: false,
  webPageSize: DEFAULT_WEB_PAGE_SIZE,
  cliPageSize: DEFAULT_CLI_PAGE_SIZE,
  autoCheckUpdate: true,
  autoSwitchInvalidSources: true,
  autoCacheOnPlay: false,
  filterVersionKeywords: false,
  versionFilterKeywords: "Live, Remix, Demo",
  filterShortTracks: false,
  normalizeChineseVariants: true,
  updateRepoUrl: DEFAULT_UPDATE_REPO_URL,
  githubProxyEnabled: false,
  githubProxyUrl: DEFAULT_GITHUB_PROXY_URL,
  sodaSignerUrl: "",
  sodaSignerToken: "",
  sodaClientDir: "",
  sodaLocalSignerAvailable: false,
  vgChangeCover: false,
  vgChangeAudio: false,
  vgChangeLyric: false,
  vgExportVideo: false,
  shortcutPlayPause: DEFAULT_SHORTCUT_PLAY_PAUSE,
  shortcutPrevious: "",
  shortcutNext: "",
  shortcutSeekBack: "",
  shortcutSeekForward: "",
  lyricFontFamily: DEFAULT_LYRIC_FONT_FAMILY,
  lyricFontSize: DEFAULT_LYRIC_FONT_SIZE,
  lyricOffsetX: DEFAULT_LYRIC_OFFSET_X,
  lyricOpacity: DEFAULT_LYRIC_OPACITY,
  themeMode: DEFAULT_THEME_MODE,
  accentColor: DEFAULT_ACCENT_COLOR,
  lyricHighlightColor: DEFAULT_LYRIC_HIGHLIGHT_COLOR,
  closeToTray: true,
  autoStart: false,
  startMinimized: false,
  lanControlEnabled: false,
  normalizePlaybackVolume: false,
  lyricBarOffset: 12,
  lyricBarAlign: "center",
};

let appearancePreviewSettings = null;
let audioQualityChoices = {};
let audioQualityOptions = {};
let audioQualityWarnings = {};
let lanControlRuntime = null;

function normalizeWebSettings(raw) {
  const next = {
    embedDownload: true,
    downloadLyricsToLocal: false,
    webdavDirectOnly: false,
    downloadDir: "data/downloads",
    downloadFilenameTemplate: "{name} - {artist}",
    downloadTipDuration: DEFAULT_DOWNLOAD_TIP_DURATION,
    defaultAudioQuality: DEFAULT_AUDIO_QUALITY,
    audioQualityDefaults: {},
    webdavEnabled: false,
    webdavUrl: "",
    webdavUsername: "",
    webdavPassword: "",
    webdavDir: "music-dl",
    disableFloatingLyrics: false,
    bluetoothLyric: false,
    webPageSize: DEFAULT_WEB_PAGE_SIZE,
    cliPageSize: DEFAULT_CLI_PAGE_SIZE,
    autoCheckUpdate: true,
    autoSwitchInvalidSources: true,
    autoCacheOnPlay: false,
    filterVersionKeywords: false,
    versionFilterKeywords: "Live, Remix, Demo",
    filterShortTracks: false,
    normalizeChineseVariants: true,
    updateRepoUrl: DEFAULT_UPDATE_REPO_URL,
    githubProxyEnabled: false,
    githubProxyUrl: DEFAULT_GITHUB_PROXY_URL,
    sodaSignerUrl: "",
    sodaSignerToken: "",
    sodaClientDir: "",
    sodaLocalSignerAvailable: false,
    vgChangeCover: false,
    vgChangeAudio: false,
    vgChangeLyric: false,
    vgExportVideo: false,
    shortcutPlayPause: DEFAULT_SHORTCUT_PLAY_PAUSE,
    shortcutPrevious: "",
    shortcutNext: "",
    shortcutSeekBack: "",
    shortcutSeekForward: "",
    lyricFontFamily: DEFAULT_LYRIC_FONT_FAMILY,
    lyricFontSize: DEFAULT_LYRIC_FONT_SIZE,
    lyricOffsetX: DEFAULT_LYRIC_OFFSET_X,
    lyricOpacity: DEFAULT_LYRIC_OPACITY,
  lyricOpacity: DEFAULT_LYRIC_OPACITY,
  lyricOffsetX: DEFAULT_LYRIC_OFFSET_X,
  lyricOpacity: DEFAULT_LYRIC_OPACITY,
    themeMode: DEFAULT_THEME_MODE,
    themePack: DEFAULT_THEME_PACK,
    accentColor: DEFAULT_ACCENT_COLOR,
    lyricHighlightColor: DEFAULT_LYRIC_HIGHLIGHT_COLOR,
    closeToTray: true,
    autoStart: false,
    startMinimized: false,
    lanControlEnabled: false,
    normalizePlaybackVolume: false,
    lyricBarOffset: 12,
    lyricBarAlign: "center",
    backgroundImage: "",
    backgroundOpacity: DEFAULT_BACKGROUND_OPACITY,
    backgroundFollowDesktop: false,
  };

  if (!raw || typeof raw !== "object") {
    return next;
  }

  if (typeof raw.embedDownload === "boolean") {
    next.embedDownload = raw.embedDownload;
  }
  if (typeof raw.downloadLyricsToLocal === "boolean") {
    next.downloadLyricsToLocal = raw.downloadLyricsToLocal;
  }
  if (typeof raw.downloadDir === "string" && raw.downloadDir.trim() !== "") {
    next.downloadDir = raw.downloadDir.trim();
  }
  if (
    typeof raw.downloadFilenameTemplate === "string" &&
    raw.downloadFilenameTemplate.trim() !== ""
  ) {
    next.downloadFilenameTemplate = raw.downloadFilenameTemplate.trim();
  }
  if (
    Number.isInteger(raw.downloadTipDuration) &&
    raw.downloadTipDuration > 0
  ) {
    next.downloadTipDuration = Math.min(raw.downloadTipDuration, 60);
  }
  if (typeof raw.defaultAudioQuality === "string") {
    next.defaultAudioQuality = normalizeAudioQuality(raw.defaultAudioQuality);
  }
  if (
    raw.audioQualityDefaults &&
    typeof raw.audioQualityDefaults === "object" &&
    !Array.isArray(raw.audioQualityDefaults)
  ) {
    next.audioQualityDefaults = normalizeAudioQualityDefaults(
      raw.audioQualityDefaults,
    );
  }
  if (typeof raw.webdavEnabled === "boolean") {
    next.webdavEnabled = raw.webdavEnabled;
  }
  if (typeof raw.webdavDirectOnly === "boolean") {
    next.webdavDirectOnly = raw.webdavDirectOnly;
  }
  if (typeof raw.webdavUrl === "string" && raw.webdavUrl.trim() !== "") {
    next.webdavUrl = raw.webdavUrl.trim();
  }
  if (
    typeof raw.webdavUsername === "string" &&
    raw.webdavUsername.trim() !== ""
  ) {
    next.webdavUsername = raw.webdavUsername.trim();
  }
  if (typeof raw.webdavPassword === "string") {
    next.webdavPassword = raw.webdavPassword;
  }
  if (typeof raw.webdavDir === "string" && raw.webdavDir.trim() !== "") {
    next.webdavDir = raw.webdavDir.trim().replace(/^\/+|\/+$/g, "");
  }
  if (typeof raw.disableFloatingLyrics === "boolean") {
    next.disableFloatingLyrics = raw.disableFloatingLyrics;
  }
  if (typeof raw.bluetoothLyric === "boolean") {
    next.bluetoothLyric = raw.bluetoothLyric;
  }
  if (Number.isInteger(raw.webPageSize) && raw.webPageSize > 0) {
    next.webPageSize = Math.min(raw.webPageSize, 500);
  }
  if (Number.isInteger(raw.cliPageSize) && raw.cliPageSize > 0) {
    next.cliPageSize = Math.min(raw.cliPageSize, 200);
  }
  if (typeof raw.autoCheckUpdate === "boolean") {
    next.autoCheckUpdate = raw.autoCheckUpdate;
  }
  if (typeof raw.autoSwitchInvalidSources === "boolean") {
    next.autoSwitchInvalidSources = raw.autoSwitchInvalidSources;
  }
  if (typeof raw.autoCacheOnPlay === "boolean") {
    next.autoCacheOnPlay = raw.autoCacheOnPlay;
  }
  if (typeof raw.filterVersionKeywords === "boolean") {
    next.filterVersionKeywords = raw.filterVersionKeywords;
  }
  if (typeof raw.versionFilterKeywords === "string") {
    next.versionFilterKeywords =
      raw.versionFilterKeywords.trim() || "Live, Remix, Demo";
  }
  if (typeof raw.filterShortTracks === "boolean") {
    next.filterShortTracks = raw.filterShortTracks;
  }
  if (typeof raw.normalizeChineseVariants === "boolean") {
    next.normalizeChineseVariants = raw.normalizeChineseVariants;
  }
  if (
    typeof raw.updateRepoUrl === "string" &&
    raw.updateRepoUrl.trim() !== ""
  ) {
    next.updateRepoUrl = raw.updateRepoUrl.trim();
  }
  if (typeof raw.githubProxyEnabled === "boolean") {
    next.githubProxyEnabled = raw.githubProxyEnabled;
  }
  if (
    typeof raw.githubProxyUrl === "string" &&
    raw.githubProxyUrl.trim() !== ""
  ) {
    next.githubProxyUrl = raw.githubProxyUrl.trim();
  }
  if (typeof raw.sodaSignerUrl === "string") {
    next.sodaSignerUrl = raw.sodaSignerUrl.trim();
  }
  if (typeof raw.sodaSignerToken === "string") {
    next.sodaSignerToken = raw.sodaSignerToken;
  }
  if (typeof raw.sodaClientDir === "string") {
    next.sodaClientDir = raw.sodaClientDir.trim();
  }
  if (typeof raw.sodaLocalSignerAvailable === "boolean") {
    next.sodaLocalSignerAvailable = raw.sodaLocalSignerAvailable;
  }
  if (typeof raw.vgChangeCover === "boolean") {
    next.vgChangeCover = raw.vgChangeCover;
  }
  if (typeof raw.vgChangeAudio === "boolean") {
    next.vgChangeAudio = raw.vgChangeAudio;
  }
  if (typeof raw.vgChangeLyric === "boolean") {
    next.vgChangeLyric = raw.vgChangeLyric;
  }
  if (typeof raw.vgExportVideo === "boolean") {
    next.vgExportVideo = raw.vgExportVideo;
  }
  [
    "shortcutPlayPause",
    "shortcutPrevious",
    "shortcutNext",
    "shortcutSeekBack",
    "shortcutSeekForward",
  ].forEach((key) => {
    if (typeof raw[key] === "string") {
      next[key] = normalizeShortcutBinding(raw[key]);
    }
  });
  if (
    typeof raw.lyricFontFamily === "string" &&
    Object.prototype.hasOwnProperty.call(
      LYRIC_FONT_FAMILIES,
      raw.lyricFontFamily,
    )
  ) {
    next.lyricFontFamily = raw.lyricFontFamily;
  }
  if (Number.isInteger(raw.lyricFontSize)) {
    next.lyricFontSize = Math.max(14, Math.min(48, raw.lyricFontSize));
  }
  if (Number.isInteger(raw.lyricOffsetX)) {
    next.lyricOffsetX = Math.max(1, Math.min(100, raw.lyricOffsetX));
  }
  if (Number.isInteger(raw.lyricOpacity)) {
    next.lyricOpacity = Math.max(30, Math.min(100, raw.lyricOpacity));
  }
  next.themeMode = normalizeThemeMode(raw.themeMode);
  next.themePack = normalizeThemePack(raw.themePack);
  next.accentColor = normalizeAccentColor(
    raw.accentColor,
    DEFAULT_ACCENT_COLOR,
  );
  next.lyricHighlightColor = normalizeWebColor(
    raw.lyricHighlightColor,
    DEFAULT_LYRIC_HIGHLIGHT_COLOR,
  );
  if (typeof raw.closeToTray === "boolean") {
    next.closeToTray = raw.closeToTray;
  }
  if (typeof raw.autoStart === "boolean") {
    next.autoStart = raw.autoStart;
  }
  if (typeof raw.startMinimized === "boolean") {
    next.startMinimized = raw.startMinimized;
  }
  if (typeof raw.lanControlEnabled === "boolean") {
    next.lanControlEnabled = raw.lanControlEnabled;
  }
  if (typeof raw.normalizePlaybackVolume === "boolean") {
    next.normalizePlaybackVolume = raw.normalizePlaybackVolume;
  }
  next.uiScale = normalizeUiScale(raw.uiScale);
  next.showToolbarLabels = raw.showToolbarLabels === true;
  next.blurBehavior = normalizeBlurBehavior(raw.blurBehavior);
  next.windowOpacity = normalizeWindowOpacity(raw.windowOpacity);
  next.lyricBarOffset = normalizeLyricBarOffset(raw.lyricBarOffset);
  next.lyricBarAlign = normalizeLyricBarAlign(raw.lyricBarAlign);
  next.backgroundImage = normalizeBackgroundImage(raw.backgroundImage);
  next.backgroundOpacity = normalizeBackgroundOpacity(raw.backgroundOpacity);
  next.backgroundFollowDesktop = raw.backgroundFollowDesktop === true;
  return next;
}

function canonicalAudioQuality(value) {
  switch (String(value || "").trim().toLowerCase()) {
    case "":
      return "";
    case "auto":
      return "auto";
    case "preview":
    case "sample":
    case "trial":
    case "try":
      return "preview";
    case "low":
    case "64":
    case "64k":
    case "lq":
      return "low";
    case "standard":
    case "128":
    case "128k":
    case "m500":
      return "standard";
    case "higher":
    case "192":
    case "192k":
    case "medium":
      return "higher";
    case "high":
    case "320":
    case "320k":
    case "m800":
      return "high";
    case "hires":
    case "hi_res":
    case "hi-res":
    case "24bit":
    case "sq":
    case "zq":
    case "zq24":
      return "hires";
    case "lossless":
    case "flac":
    case "f000":
      return "lossless";
    case "ultra":
    case "640":
    case "640k":
    case "ogg":
    case "o801":
      return "ultra";
    case "atmos":
    case "q000":
    case "dolby":
      return "atmos";
    case "spatial":
    case "sky":
    case "jyeffect":
      return "spatial";
    case "vivid":
      return "vivid";
    case "atmos_51":
    case "spatial_51":
    case "5.1":
    case "q001":
      return "atmos_51";
    case "master":
    case "ai00":
    case "jymaster":
      return "master";
    default:
      return "";
  }
}

function normalizeAudioQuality(value) {
  return canonicalAudioQuality(value) || DEFAULT_AUDIO_QUALITY;
}

function normalizeAudioQualityDefaults(raw) {
  const defaults = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return defaults;
  for (const [source, value] of Object.entries(raw)) {
    const sourceKey = String(source || "")
      .trim()
      .toLowerCase();
    const quality = canonicalAudioQuality(value);
    if (sourceKey && quality) defaults[sourceKey] = quality;
  }
  return defaults;
}

function normalizeAudioQualityOptions(raw) {
  if (!Array.isArray(raw)) return null;
  const allowed = new Set([
    "auto",
    "preview",
    "low",
    "standard",
    "higher",
    "high",
    "lossless",
    "hires",
    "ultra",
    "spatial",
    "vivid",
    "atmos",
    "atmos_51",
    "master",
  ]);
  const options = [];
  const seen = new Set();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const value = String(item.value || "").trim().toLowerCase();
    if (!allowed.has(value) || seen.has(value)) continue;
    seen.add(value);
    options.push({
      value,
      label: String(item.label || value),
      format: String(item.format || ""),
      bitrate: Number.isFinite(item.bitrate) ? item.bitrate : 0,
      vip: item.vip === true,
    });
  }
  return options;
}

function applyAudioQualityRuntimeOptions(payload) {
  if (!payload || typeof payload !== "object") return;
  if (
    payload.audioQualityChoices &&
    typeof payload.audioQualityChoices === "object"
  ) {
    const nextChoices = {};
    for (const [rawSource, rawOptions] of Object.entries(
      payload.audioQualityChoices,
    )) {
      const source = String(rawSource || "")
        .trim()
        .toLowerCase();
      const options = normalizeAudioQualityOptions(rawOptions);
      if (source && options) {
        nextChoices[source] = options;
      }
    }
    audioQualityChoices = nextChoices;
  }
  if (
    payload.audioQualityOptions &&
    typeof payload.audioQualityOptions === "object"
  ) {
    const nextOptions = {};
    for (const [source, rawOptions] of Object.entries(
      payload.audioQualityOptions,
    )) {
      const sourceKey = String(source || "")
        .trim()
        .toLowerCase();
      const options = normalizeAudioQualityOptions(rawOptions);
      if (sourceKey && options) {
        nextOptions[sourceKey] = options;
      }
    }
    audioQualityOptions = nextOptions;
  }
  audioQualityWarnings =
    payload.audioQualityWarnings &&
    typeof payload.audioQualityWarnings === "object"
      ? {...payload.audioQualityWarnings}
      : {};
}

function audioQualityOptionText(option) {
  const labelHasBitrate =
    option.bitrate > 0 &&
    new RegExp(`(^|\\D)${option.bitrate}\\s*k`, "i").test(option.label);
  return (
    option.label +
    (option.format ? ` · ${option.format.toUpperCase()}` : "") +
    (option.bitrate && !labelHasBitrate ? ` · ${option.bitrate} kbps` : "")
  );
}

function orderedAudioQualitySources() {
  const container = document.getElementById("setting-audio-quality-sources");
  const configured = String(container?.dataset.sourceOrder || "")
    .split(",")
    .map((source) => source.trim().toLowerCase())
    .filter(Boolean);
  // LX 音源插件的音质由音源脚本自己决定，跟平台 Cookie 无关，
  // 这里不再列它们的「当前 Cookie 无可用音质」行（点下载时单独选）。
  const pluginSources = new Set(
    String(container?.dataset.pluginSources || "")
      .split(",")
      .map((source) => source.trim().toLowerCase())
      .filter(Boolean),
  );
  const candidates = [
    ...configured,
    ...AUDIO_QUALITY_SOURCES,
    ...Object.keys(audioQualityChoices),
    ...Object.keys(audioQualityOptions),
  ];
  const seen = new Set();
  return candidates.filter((source) => {
    if (
      !source ||
      seen.has(source) ||
      pluginSources.has(source) ||
      source === LOCAL_MUSIC_SOURCE ||
      source === LEGACY_LOCAL_MUSIC_SOURCE
    ) {
      return false;
    }
    seen.add(source);
    return true;
  });
}

function qualityUnavailableReason(source, option) {
  const text = audioQualityOptionText(option);
  const warning = audioQualityWarnings[source];
  if (warning) return `${text}（不可用：${warning}）`;
  return `${text}（当前 Cookie 无法获取：可能需要会员，或平台不提供该档位）`;
}

function populateAudioQualityDefaults(preferred) {
  const container = document.getElementById("setting-audio-quality-sources");
  const preferredDefaults = normalizeAudioQualityDefaults(preferred);
  const currentDefaults = normalizeAudioQualityDefaults(
    webSettings.audioQualityDefaults,
  );
  const result = {};
  if (!container) return {...currentDefaults, ...preferredDefaults};

  container.replaceChildren();
  for (const source of orderedAudioQualitySources()) {
    const hasRuntimeChoices = Object.prototype.hasOwnProperty.call(
      audioQualityChoices,
      source,
    );
    const hasRuntimeOptions = Object.prototype.hasOwnProperty.call(
      audioQualityOptions,
      source,
    );
    const availableOptions = hasRuntimeOptions
      ? audioQualityOptions[source] || []
      : [];
    let choices = hasRuntimeChoices ? audioQualityChoices[source] || [] : [];
    if (!choices.length && availableOptions.length) {
      choices = availableOptions;
    }
    if (!choices.length && !hasRuntimeChoices) {
      choices = DEFAULT_AUDIO_QUALITY_OPTIONS.filter(
        (option) =>
          option.value === "high" || option.value === "standard",
      );
    }

    const row = document.createElement("div");
    row.className = "audio-quality-source-row";
    const label = document.createElement("strong");
    label.className = "audio-quality-source-label";
    label.textContent = AUDIO_QUALITY_SOURCE_LABELS[source] || source;
    row.appendChild(label);

    const group = document.createElement("div");
    group.id = `setting-audio-quality-${source}`;
    group.className = "audio-quality-choice-group";
    group.setAttribute("role", "radiogroup");
    group.setAttribute(
      "aria-label",
      `${AUDIO_QUALITY_SOURCE_LABELS[source] || source}默认音质`,
    );
    group.setAttribute(
      "aria-describedby",
      "setting-default-audio-quality-hint",
    );
    const availableValues = new Set(
      availableOptions.map((option) => option.value),
    );
    const requested = normalizeAudioQuality(
      preferredDefaults[source] ||
        currentDefaults[source] ||
        webSettings.defaultAudioQuality ||
        DEFAULT_AUDIO_QUALITY,
    );
    const selectedValue = availableValues.has(requested)
      ? requested
      : availableValues.has(DEFAULT_AUDIO_QUALITY)
        ? DEFAULT_AUDIO_QUALITY
        : availableOptions[0]?.value || "";
    if (selectedValue) result[source] = selectedValue;

    for (const option of choices) {
      const available = availableValues.has(option.value);
      const choice = document.createElement("label");
      choice.className = "audio-quality-choice";
      choice.classList.toggle("is-disabled", !available);
      choice.title = available
        ? audioQualityOptionText(option)
        : qualityUnavailableReason(source, option);

      const input = document.createElement("input");
      input.type = "radio";
      input.name = `setting-audio-quality-${source}`;
      input.value = option.value;
      input.dataset.audioQualitySource = source;
      input.dataset.audioQualityValue = option.value;
      input.checked = available && option.value === selectedValue;
      input.disabled = !available;

      const text = document.createElement("span");
      text.textContent = audioQualityOptionText(option);
      choice.append(input, text);
      group.appendChild(choice);
    }
    row.appendChild(group);
    if (!availableOptions.length) {
      const empty = document.createElement("span");
      empty.className = "audio-quality-source-empty";
      empty.textContent = audioQualityWarnings[source]
        ? `无可播放音质：${audioQualityWarnings[source]}`
        : "当前 Cookie 无可用音质，请到「平台 Cookie」一键自动择优或手动粘贴";
      row.appendChild(empty);
    }
    container.appendChild(row);
  }
  const hint = document.getElementById("setting-default-audio-quality-hint");
  if (hint) {
    const warnings = Object.entries(audioQualityWarnings).map(
      ([source, warning]) =>
        `${AUDIO_QUALITY_SOURCE_LABELS[source] || source}：${warning}`,
    );
    hint.textContent = warnings.length
      ? `部分平台暂时无法刷新：${warnings.join("；")}`
      : "全部音质档位始终显示；灰色档位表示当前 Cookie 不可用。单曲缺少所选档位时会自动向下回退到可播放档位。";
  }
  return result;
}

function applyHighestAvailableAudioQualityDefaults(preferred, sources) {
  const result = normalizeAudioQualityDefaults(preferred);
  for (const rawSource of sources || []) {
    const source = String(rawSource || "")
      .trim()
      .toLowerCase();
    const highest = canonicalAudioQuality(
      audioQualityOptions[source]?.[0]?.value,
    );
    if (source && highest) result[source] = highest;
  }
  return result;
}

function loadWebSettingsFromCache() {
  try {
    const raw = localStorage.getItem(WEB_SETTINGS_KEY);
    if (!raw) return webSettings;
    webSettings = normalizeWebSettings(JSON.parse(raw));
  } catch (_) {}
  return webSettings;
}

function persistWebSettingsCache() {
  try {
    localStorage.setItem(WEB_SETTINGS_KEY, JSON.stringify(webSettings));
  } catch (_) {}
}

let activeSettingsTab = "general";

function setSettingsTab(tabName) {
  const tabs = Array.from(document.querySelectorAll("[data-settings-tab]"));
  const panels = Array.from(document.querySelectorAll("[data-settings-panel]"));
  if (!tabs.length || !panels.length) return;

  const requested = String(tabName || "").trim();
  const target = panels.some((panel) => panel.dataset.settingsPanel === requested)
    ? requested
    : "general";
  activeSettingsTab = target;

  tabs.forEach((tab) => {
    const active = tab.dataset.settingsTab === target;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  panels.forEach((panel) => {
    panel.hidden = panel.dataset.settingsPanel !== target;
  });
}

function bindSettingsTabs() {
  const tabs = Array.from(document.querySelectorAll("[data-settings-tab]"));
  if (!tabs.length) return;

  tabs.forEach((tab, index) => {
    if (tab.dataset.bound === "1") return;
    tab.dataset.bound = "1";
    tab.addEventListener("click", () => setSettingsTab(tab.dataset.settingsTab));
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const offset = event.key === "ArrowRight" ? 1 : -1;
      const next = tabs[(index + offset + tabs.length) % tabs.length];
      next.focus();
      setSettingsTab(next.dataset.settingsTab);
    });
  });
  setSettingsTab(activeSettingsTab);
}

function applyVideoGenFeatureVisibility() {
  const featureDisplayMap = {
    vgChangeCover: "vg-feature-change-cover",
    vgChangeAudio: "vg-feature-change-audio",
    vgChangeLyric: "vg-feature-change-lyric",
    vgExportVideo: "vg-feature-export-video",
  };

  Object.entries(featureDisplayMap).forEach(([key, elementId]) => {
    const element = document.getElementById(elementId);
    if (!element) return;
    element.style.display = webSettings[key] ? "flex" : "none";
  });
}

function syncWebDAVVisibility() {
  const fields = document.getElementById("webdav-settings-fields");
  if (fields) {
    fields.style.display = webSettings.webdavEnabled ? "block" : "none";
  }
}

function syncSearchFilterControls() {
  const versionToggle = document.getElementById(
    "setting-filter-version-keywords",
  );
  const keywordInput = document.getElementById(
    "setting-version-filter-keywords",
  );
  if (keywordInput) {
    keywordInput.disabled = !versionToggle?.checked;
  }
}

function bindSearchFilterSettingEvents() {
  const versionToggle = document.getElementById(
    "setting-filter-version-keywords",
  );
  if (versionToggle && versionToggle.dataset.bound !== "1") {
    versionToggle.dataset.bound = "1";
    versionToggle.addEventListener("change", syncSearchFilterControls);
  }
  syncSearchFilterControls();
}

function bindWebDAVSettingEvents() {
  const toggle = document.getElementById("setting-webdav-enabled");
  if (!toggle || toggle.dataset.bound === "1") return;
  toggle.dataset.bound = "1";
  toggle.addEventListener("change", () => {
    const fields = document.getElementById("webdav-settings-fields");
    if (fields) fields.style.display = toggle.checked ? "block" : "none";
    syncDownloadTargetHint();
  });
  const localToggle = document.getElementById("setting-webdav-direct-only");
  if (localToggle && localToggle.dataset.bound !== "1") {
    localToggle.dataset.bound = "1";
    localToggle.addEventListener("change", syncDownloadTargetHint);
  }
  const webdavUrlInput = document.getElementById("setting-webdav-url");
  if (webdavUrlInput && webdavUrlInput.dataset.bound !== "1") {
    webdavUrlInput.dataset.bound = "1";
    webdavUrlInput.addEventListener("input", syncDownloadTargetHint);
  }
}

function syncDownloadTargetHint() {
  const directToggle = document.getElementById("setting-webdav-direct-only");
  const hint = document.getElementById("download-target-hint");
  if (!hint) return;
  // 「仅直传 WebDAV」开关（webdavDirectOnly）：开启后音频不落本地磁盘。
  // WebDAV 未配置时开关不生效，下载保持原有本地保存 + 同步上传行为。
  const directOnly = directToggle ? directToggle.checked : false;
  const webdavToggle = document.getElementById("setting-webdav-enabled");
  const webdavEnabled = webdavToggle ? webdavToggle.checked : false;
  const webdavUrlInput = document.getElementById("setting-webdav-url");
  const webdavUrl = webdavUrlInput ? webdavUrlInput.value.trim() : "";
  const webdav = webdavEnabled && webdavUrl !== "";
  if (directOnly && !webdav) {
    hint.textContent = webdavEnabled
      ? "[注意] WebDAV 服务器地址未填写，下载将回落到本地目录保存。"
      : "[注意] 未启用 WebDAV，下载将回落到本地目录保存。";
    return;
  }
  if (directOnly && webdav) {
    hint.textContent = "当前配置：仅上传 WebDAV，不写入本地磁盘。";
  } else if (webdav) {
    hint.textContent = "当前配置：保存到本地目录，并同步上传 WebDAV。";
  } else {
    hint.textContent = "当前配置：仅保存到本地目录。";
  }
}

// applySavedSettingsRuntime 在自动保存成功后立刻把「看得见的效果」应用上，
// 只改动显示状态，不回填任何输入框，所以既即时又不会让光标跳位。
function applySavedSettingsRuntime() {
  syncFloatingLyricsSetting();
  applyLyricAppearance();
  // 保存成功后把主题/主色/配色主题这些下拉重新对齐到最新设置，
  // 否则异步响应回来时表单还停在上一次的旧值。
  syncAppearanceControls(webSettings);
  window.musicDlBluetoothLyricEnabled = !!webSettings.bluetoothLyric;
  applyUiWindowSettings(webSettings);
  applyVideoGenFeatureVisibility();
  syncWebDAVVisibility();
  syncSearchFilterControls();
  syncMediaSession();
}
function floatingLyricsEnabled() {
  // 悬浮歌词浮层已下线，歌词统一由播放器自带的歌词面板显示与滚动。
  return false;
}

// 悬浮歌词开关的说明文案随状态变化，开启/关闭都说清楚。
function syncFloatingLyricHint(checked) {
  const hint = document.getElementById("setting-floating-lyrics-hint");
  const toggle = document.getElementById("setting-floating-lyrics");
  if (!hint) return;
  const on = typeof checked === "boolean" ? checked : !!toggle?.checked;
  hint.dataset.state = on ? "on" : "off";
  hint.textContent = on
    ? "已开启：播放时显示底部悬浮歌词。位置与字号在「外观与窗口」中独立设置，开关不会改动它们。"
    : "已关闭：仅隐藏底部悬浮歌词；「外观与窗口」里的位置、字号以及播放器内歌词仍照常生效。";
}

function bindFloatingLyricHint() {
  const toggle = document.getElementById("setting-floating-lyrics");
  if (!toggle) return;
  syncFloatingLyricHint(toggle.checked);
  if (toggle.dataset.hintBound === "1") return;
  toggle.dataset.hintBound = "1";
  toggle.addEventListener("change", () => syncFloatingLyricHint(toggle.checked));
}

function syncFloatingLyricsSetting() {
  document.body.classList.toggle(
    "floating-lyrics-disabled",
    !floatingLyricsEnabled(),
  );
  // 位置与字号由 --lyric-bar-offset / 字体设置独立控制，重开时保持原样。
  applyLyricBarSettings(webSettings);
  if (!window.KaraokeLyrics) return;
  if (!floatingLyricsEnabled()) {
    window.KaraokeLyrics.hide();
    return;
  }
  if (window.ap?.list?.audios) {
    window.ap.list.audios.forEach((audio) => {
      if (!audio || audio.raw_lrc || audio.lrc || !audio.custom_id) return;
      const lyricURLs = lyricURLsForSong({
        id: audio.custom_id,
        source: audio.source || "",
        name: audio.name || "",
        artist: audio.artist || "",
        album: audio.album || "",
        duration: audio.duration || 0,
        extra: audio.extra || "",
      });
      audio.lrc = lyricURLs.line;
      audio.raw_lrc = lyricURLs.auto;
    });
  }
  if (window.ap?.audio && !window.ap.audio.paused) {
    window.KaraokeLyrics.load(getCurrentAPlayerAudio());
  }
}

function lyricURLsForPlayback(song) {
  // 悬浮歌词开关只控制悬浮层是否显示，播放器内歌词照常加载。
  return lyricURLsForSong(song);
}

function syncDownloadDirPresetFromInput() {
  const presetSelect = document.getElementById("setting-download-dir-preset");
  const dirInput = document.getElementById("setting-download-dir");
  if (!presetSelect || !dirInput) return;

  const value = String(dirInput.value || "").trim();
  const normalizedValue = value.replace(/\\/g, "/");
  presetSelect.value = DOWNLOAD_DIR_PRESETS.has(normalizedValue)
    ? normalizedValue
    : DOWNLOAD_DIR_CUSTOM_VALUE;
}

function bindDownloadDirPresetEvents() {
  const presetSelect = document.getElementById("setting-download-dir-preset");
  const dirInput = document.getElementById("setting-download-dir");
  if (!presetSelect || !dirInput || presetSelect.dataset.bound === "1") return;

  presetSelect.dataset.bound = "1";
  presetSelect.addEventListener("change", () => {
    if (presetSelect.value === DOWNLOAD_DIR_CUSTOM_VALUE) {
      void pickDownloadFolder();
      return;
    }
    dirInput.value = presetSelect.value;
  });
  dirInput.addEventListener("input", syncDownloadDirPresetFromInput);
}

function normalizeShortcutKey(key) {
  const value = String(key || "").trim();
  if (!value) return "";

  const aliases = {
    space: "Space",
    spacebar: "Space",
    esc: "Escape",
    escape: "Escape",
    enter: "Enter",
    return: "Enter",
    tab: "Tab",
    backspace: "Backspace",
    delete: "Delete",
    del: "Delete",
    insert: "Insert",
    ins: "Insert",
    home: "Home",
    end: "End",
    pageup: "PageUp",
    pgup: "PageUp",
    pagedown: "PageDown",
    pgdn: "PageDown",
    arrowleft: "ArrowLeft",
    left: "ArrowLeft",
    arrowright: "ArrowRight",
    right: "ArrowRight",
    arrowup: "ArrowUp",
    up: "ArrowUp",
    arrowdown: "ArrowDown",
    down: "ArrowDown",
    mediaplaypause: "MediaPlayPause",
    mediatracknext: "MediaTrackNext",
    mediatrackprevious: "MediaTrackPrevious",
    mediastop: "MediaStop",
  };
  const lower = value.toLowerCase();
  if (aliases[lower]) return aliases[lower];

  if (/^key[a-z]$/i.test(value)) return value.slice(3).toUpperCase();
  if (/^digit[0-9]$/i.test(value)) return value.slice(5);
  if (/^f([1-9]|1[0-9]|2[0-4])$/i.test(value)) {
    return value.toUpperCase();
  }
  if (value.length === 1) return value.toUpperCase();
  return value.length <= 32 ? value : "";
}

function normalizeShortcutBinding(binding) {
  const raw = String(binding || "").trim();
  if (!raw) return "";

  const modifiers = new Set();
  let key = "";
  for (const part of raw.split("+")) {
    const value = part.trim();
    if (!value) return "";
    const lower = value.toLowerCase();
    if (lower === "ctrl" || lower === "control") {
      modifiers.add("Ctrl");
    } else if (lower === "alt" || lower === "option") {
      modifiers.add("Alt");
    } else if (lower === "shift") {
      modifiers.add("Shift");
    } else if (
      ["meta", "cmd", "command", "win", "super"].includes(lower)
    ) {
      modifiers.add("Meta");
    } else {
      if (key) return "";
      key = normalizeShortcutKey(value);
      if (!key) return "";
    }
  }
  if (!key) return "";

  return [
    ...["Ctrl", "Alt", "Shift", "Meta"].filter((modifier) =>
      modifiers.has(modifier),
    ),
    key,
  ].join("+");
}

function shortcutBindingFromKeyboardEvent(event) {
  const ignoredKeys = new Set(["Control", "Shift", "Alt", "Meta"]);
  if (ignoredKeys.has(event.key)) return "";

  const key = normalizeShortcutKey(event.code || event.key);
  if (!key || key === "Unidentified") return "";

  const modifiers = [];
  if (event.ctrlKey) modifiers.push("Ctrl");
  if (event.altKey) modifiers.push("Alt");
  if (event.shiftKey) modifiers.push("Shift");
  if (event.metaKey) modifiers.push("Meta");
  modifiers.push(key);
  return normalizeShortcutBinding(modifiers.join("+"));
}

function shortcutUsesPaginationKey(binding) {
  const parts = normalizeShortcutBinding(binding).split("+");
  const key = parts[parts.length - 1];
  return key === "PageUp" || key === "PageDown";
}

function normalizeLyricFontFamily(value) {
  const family = String(value || "").trim();
  return Object.prototype.hasOwnProperty.call(LYRIC_FONT_FAMILIES, family)
    ? family
    : DEFAULT_LYRIC_FONT_FAMILY;
}

function normalizeLyricFontSize(value) {
  const size = Number.parseInt(value, 10);
  if (!Number.isFinite(size)) return DEFAULT_LYRIC_FONT_SIZE;
  return Math.max(14, Math.min(48, size));
}

function normalizeLyricOpacity(value) {
  const opacity = Number.parseInt(value, 10);
  if (!Number.isFinite(opacity)) return DEFAULT_LYRIC_OPACITY;
  return Math.max(30, Math.min(100, opacity));
}

function normalizeLyricOffsetX(value) {
  const offset = Number.parseInt(value, 10);
  if (!Number.isFinite(offset)) return DEFAULT_LYRIC_OFFSET_X;
  return Math.max(1, Math.min(100, offset));
}

function normalizeThemeMode(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return ["light", "dark", "system"].includes(normalized)
    ? normalized
    : DEFAULT_THEME_MODE;
}

function normalizeWebColor(value, fallback) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(normalized) ? normalized : fallback;
}

// 主色会当选中态底色并配白字：过亮（近白）或过暗都要回退，避免白底白字。
function normalizeAccentColor(value, fallback) {
  const normalized = normalizeWebColor(value, fallback);
  if (!/^#[0-9a-f]{6}$/.test(normalized)) return fallback;
  const channel = (hex) => {
    const v = parseInt(hex, 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const lum =
    0.2126 * channel(normalized.slice(1, 3)) +
    0.7152 * channel(normalized.slice(3, 5)) +
    0.0722 * channel(normalized.slice(5, 7));
  return lum > 0.72 || lum < 0.015 ? fallback : normalized;
}

// 老版 WebView2 不支持 color-mix，主色派生色统一用 hex 计算，避免变量失效后回落到原始主色。
function mixHexColor(hex, target, weight) {
  const src = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
  const mixed = src.map((value, index) =>
    Math.max(0, Math.min(255, Math.round(value + (target[index] - value) * weight))),
  );
  return "#" + mixed.map((v) => v.toString(16).padStart(2, "0")).join("");
}

function normalizeThemePack(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return THEME_PACKS.includes(normalized) ? normalized : DEFAULT_THEME_PACK;
}

function resolvedThemeMode() {
  const mode = normalizeThemeMode(webSettings.themeMode);
  if (mode !== "system") return mode;
  return SYSTEM_THEME_QUERY?.matches ? "dark" : "light";
}

function applyThemeAppearance(appearance = webSettings) {
  const root = document.documentElement;
  const accent = normalizeAccentColor(
    appearance.accentColor,
    DEFAULT_ACCENT_COLOR,
  );
  const lyricHighlight = normalizeWebColor(
    appearance.lyricHighlightColor,
    DEFAULT_LYRIC_HIGHLIGHT_COLOR,
  );
  const themeMode = normalizeThemeMode(appearance.themeMode);
  const theme =
    themeMode === "system"
      ? SYSTEM_THEME_QUERY?.matches
        ? "dark"
        : "light"
      : themeMode;
  const rgb = [1, 3, 5].map((offset) =>
    Number.parseInt(accent.slice(offset, offset + 2), 16),
  );
  const strongRGB = rgb.map((channel) => Math.round(channel * 0.82));
  const deepRGB = rgb.map((channel) => Math.round(channel * 0.7));
  const lightRGB = rgb.map((channel) => Math.round(channel + (255 - channel) * 0.24));

  root.dataset.theme = theme;
  root.dataset.themeMode = themeMode;
  root.dataset.themePack = normalizeThemePack(appearance.themePack || webSettings.themePack);
  root.style.colorScheme = theme;
  root.style.setProperty("--primary-color", accent);
  root.style.setProperty("--primary-rgb", rgb.join(", "));
  root.style.setProperty("--primary-strong-rgb", strongRGB.join(", "));
  root.style.setProperty("--primary-deep-rgb", deepRGB.join(", "));
  root.style.setProperty("--primary-light-rgb", lightRGB.join(", "));
  // fill：白字实心底，压暗主色保证 4.5:1；text：深色主题下提亮，避免暗底暗字。
  const isDarkTheme = theme === "dark";
  const fill = mixHexColor(accent, [0, 0, 0], 0.18);
  const strong = isDarkTheme ? mixHexColor(accent, [255, 255, 255], 0.45) : fill;
  const deep = isDarkTheme ? mixHexColor(accent, [255, 255, 255], 0.3) : mixHexColor(accent, [0, 0, 0], 0.3);
  const light = mixHexColor(accent, [255, 255, 255], 0.24);
  const soft = isDarkTheme
    ? mixHexColor(accent, [0, 0, 0], 0.72)
    : mixHexColor(accent, [255, 255, 255], 0.84);
  const faint = isDarkTheme
    ? mixHexColor(accent, [0, 0, 0], 0.86)
    : mixHexColor(accent, [255, 255, 255], 0.93);
  const border = isDarkTheme
    ? mixHexColor(accent, [0, 0, 0], 0.5)
    : mixHexColor(accent, [255, 255, 255], 0.62);
  root.style.setProperty("--primary-strong", strong);
  root.style.setProperty("--primary-deep", deep);
  root.style.setProperty("--primary-light", light);
  root.style.setProperty("--primary-soft", soft);
  root.style.setProperty("--primary-faint", faint);
  root.style.setProperty("--primary-border", border);
  root.style.setProperty("--accent-strong", fill);
  root.style.setProperty(
    "--primary-gradient",
    `linear-gradient(135deg, color-mix(in srgb, ${accent} 72%, #fff) 0%, color-mix(in srgb, ${accent} 88%, #000) 100%)`,
  );
  root.style.setProperty("--lyric-highlight-color", lyricHighlight);

  document
    .querySelectorAll(
      ".aplayer-played, .aplayer-thumb, .aplayer-volume, .aplayer-list-cur",
    )
    .forEach((element) => {
      element.style.background = accent;
    });
  document.querySelectorAll(".aplayer-pic").forEach((element) => {
    if (!element.style.backgroundImage || element.style.backgroundImage === "none") {
      element.style.backgroundColor = accent;
    }
  });
  // 蒙版颜色跟随主题：深色压黑、浅色提白，保证任何图片下文字都有对比度。
  root.style.setProperty(
    "--app-bg-scrim-color",
    "#000000",
  );
  applyAppBackground(appearance);
}

// 背景层固定在最底层（z-index 为负 + pointer-events:none），不会遮挡任何按钮与文字。
function ensureAppBackgroundLayers() {
  if (!document.body || document.getElementById("app-bg-layer")) return;
  ["app-bg-layer", "app-bg-image", "app-bg-scrim"].forEach((id) => {
    const layer = document.createElement("div");
    layer.id = id;
    layer.setAttribute("aria-hidden", "true");
    document.body.prepend(layer);
  });
}

// 背景透明度 -> 窗口 alpha：100% 完全不透桌面，10% 基本透到桌面。
// 下限 45%，避免整窗淡到看不清文字。
function backgroundWindowOpacity(value) {
  const opacity = normalizeBackgroundOpacity(value);
  return Math.max(45, Math.min(100, Math.round(45 + opacity * 0.55)));
}

function applyAppBackground(appearance = webSettings) {
  // 外观预览只带主题字段，这里合并当前设置，避免预览时把背景顶掉。
  appearance = { ...webSettings, ...(appearance || {}) };
  const root = document.documentElement;
  const name = normalizeBackgroundImage(appearance.backgroundImage);
  const opacity = normalizeBackgroundOpacity(appearance.backgroundOpacity);
  const enabled = !!name;
  ensureAppBackgroundLayers();
  root.classList.toggle("has-app-bg", enabled);
  document.body?.classList.toggle("has-app-bg", enabled);
  // 透明背景统一用深色玻璃体系：开启背景时强制深色主题，
  // 否则浅色主题那套白底 + 蓝字规则会混进来，出现大面积发白和看不清。
  if (enabled) {
    if (root.dataset.prevTheme === undefined) {
      root.dataset.prevTheme = root.getAttribute("data-theme") || "";
      root.dataset.prevThemeMode = root.getAttribute("data-theme-mode") || "";
    }
    if (root.getAttribute("data-theme") !== "dark") {
      root.setAttribute("data-theme", "dark");
      root.setAttribute("data-theme-mode", "dark");
    }
    const themeSelect = document.getElementById("setting-theme-mode");
    if (themeSelect && themeSelect.value !== "dark") themeSelect.value = "dark";
  } else if (root.dataset.prevTheme !== undefined) {
    if (root.dataset.prevTheme) root.setAttribute("data-theme", root.dataset.prevTheme);
    if (root.dataset.prevThemeMode) root.setAttribute("data-theme-mode", root.dataset.prevThemeMode);
    delete root.dataset.prevTheme;
    delete root.dataset.prevThemeMode;
  }
  // 背景图铺满不虚化，真正的「透出桌面」由窗口 alpha 完成（背景透明度越低，窗口越透）。
  root.style.setProperty("--app-bg-opacity", enabled ? "1" : "0");
  // 只压很轻的一层柔化蒙版，保证任意壁纸下文字都清楚，又不至于把桌面挡死。
  root.style.setProperty(
    "--app-bg-scrim-opacity",
    String(Math.min(0.52, 0.4 + (100 - opacity) * 0.0012)),
  );
  const image = document.getElementById("app-bg-image");
  if (image) {
    image.style.backgroundImage = enabled
      ? `url("${appBackgroundUrl(name)}")`
      : "none";
  }
  if (enabled) {
    const mapped = backgroundWindowOpacity(opacity);
    if (Number(webSettings.windowOpacity) !== mapped) {
      webSettings.windowOpacity = mapped;
      applyUiWindowSettings(webSettings);
    }
  }
  syncAppBackgroundControls(appearance);
}

function syncAppBackgroundControls(appearance = webSettings) {
  appearance = { ...webSettings, ...(appearance || {}) };
  const name = normalizeBackgroundImage(appearance.backgroundImage);
  const opacity = normalizeBackgroundOpacity(appearance.backgroundOpacity);
  const slider = document.getElementById("setting-app-background-opacity");
  if (slider && slider.value !== String(opacity)) slider.value = String(opacity);
  const output = document.getElementById("setting-app-background-opacity-value");
  if (output) output.textContent = `${opacity}%`;
  const preview = document.getElementById("setting-app-background-preview");
  if (preview) {
    preview.dataset.empty = name ? "0" : "1";
    preview.style.backgroundImage = name
      ? `url("${appBackgroundUrl(name)}")`
      : "";
  }
  const removeBtn = document.getElementById("setting-app-background-remove");
  if (removeBtn) removeBtn.disabled = !name;
}

function setAppBackgroundStatus(text, state) {
  const el = document.getElementById("setting-app-background-status");
  if (!el) return;
  el.textContent = text;
  el.dataset.state = state || "";
}

async function uploadAppBackgroundFile(file) {
  if (!file) return;
  if (file.size > 16 * 1024 * 1024) {
    setAppBackgroundStatus("图片超过 16MB，换一张小一点的", "error");
    return;
  }
  setAppBackgroundStatus("正在上传并应用…", "saving");
  try {
    const body = new FormData();
    body.append("file", file, file.name || "background.jpg");
    const response = await fetch(API_ROOT + "/background", {
      method: "POST",
      body,
    });
    const payload = await response.json().catch(() => null);
    if (handleConfigAuthResponse(response, payload)) {
      setAppBackgroundStatus("需登录后才能设置背景", "error");
      return;
    }
    if (!response.ok) throw new Error(payload?.error || "上传失败");
    webSettings = normalizeWebSettings(
      payload?.settings || {
        ...webSettings,
        backgroundImage: payload?.name || "",
        backgroundFollowDesktop: false,
      },
    );
    persistWebSettingsCache();
    applyThemeAppearance(webSettings);
    setAppBackgroundStatus("背景已应用", "saved");
  } catch (error) {
    setAppBackgroundStatus(error.message || "上传失败", "error");
  }
}

async function clearAppBackground() {
  setAppBackgroundStatus("正在移除…", "saving");
  try {
    const response = await fetch(API_ROOT + "/background/clear", {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    const payload = await response.json().catch(() => null);
    if (handleConfigAuthResponse(response, payload)) {
      setAppBackgroundStatus("需登录后才能移除背景", "error");
      return;
    }
    if (!response.ok) throw new Error(payload?.error || "移除失败");
    webSettings = normalizeWebSettings(payload?.settings || {
      ...webSettings,
      backgroundImage: "",
    });
    persistWebSettingsCache();
    applyThemeAppearance(webSettings);
    setAppBackgroundStatus("已恢复默认背景", "saved");
    const fileInput = document.getElementById("setting-app-background-file");
    if (fileInput) fileInput.value = "";
  } catch (error) {
    setAppBackgroundStatus(error.message || "移除失败", "error");
  }
}

function bindAppBackgroundEvents() {
  const slider = document.getElementById("setting-app-background-opacity");
  if (slider && slider.dataset.bound !== "1") {
    slider.dataset.bound = "1";
    slider.addEventListener("input", () => {
      webSettings = normalizeWebSettings({
        ...webSettings,
        backgroundOpacity: slider.value,
        // 背景透明度同时决定窗口 alpha：数值越低，桌面透出越多。
        windowOpacity: backgroundWindowOpacity(slider.value),
      });
      applyAppBackground(webSettings);
      applyUiWindowSettings(webSettings);
      persistWebSettingsCache();
    });
    slider.addEventListener("change", () => scheduleSettingsAutoSave(true));
  }
  const pickBtn = document.getElementById("setting-app-background-pick");
  const fileInput = document.getElementById("setting-app-background-file");
  if (pickBtn && fileInput && pickBtn.dataset.bound !== "1") {
    pickBtn.dataset.bound = "1";
    pickBtn.addEventListener("click", () => fileInput.click());
  }
  if (fileInput && fileInput.dataset.bound !== "1") {
    fileInput.dataset.bound = "1";
    fileInput.addEventListener("change", () => {
      uploadAppBackgroundFile(fileInput.files?.[0]);
    });
  }
  const removeBtn = document.getElementById("setting-app-background-remove");
  if (removeBtn && removeBtn.dataset.bound !== "1") {
    removeBtn.dataset.bound = "1";
    removeBtn.addEventListener("click", () => clearAppBackground());
  }
  syncAppBackgroundControls(webSettings);
}

// 「外观与窗口」：界面缩放、侧栏文字、激走窗口行为与透明度。
const UI_SCALE_STEPS = [90, 100, 110, 125, 150];

function normalizeUiScale(value) {
  const numeric = Number.parseInt(value, 10);
  return UI_SCALE_STEPS.includes(numeric) ? numeric : 100;
}

function normalizeBlurBehavior(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === "pause" ? "pause" : "none";
}

function normalizeWindowOpacity(value) {
  const numeric = Number.parseInt(value, 10);
  if (!Number.isFinite(numeric) || numeric <= 0) return 100;
  return Math.min(100, Math.max(60, numeric));
}

function normalizeLyricBarOffset(value) {
  const numeric = Number.parseInt(value, 10);
  if (!Number.isFinite(numeric)) return 12;
  return Math.min(200, Math.max(0, numeric));
}

function normalizeLyricBarAlign(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return ["left", "right"].includes(normalized) ? normalized : "center";
}

// 悬浮歌词是固定层：高度与左右位置都由设置控制，始终浮在播放条上方。
function applyLyricBarSettings(settings = webSettings) {
  const offset = normalizeLyricBarOffset(settings.lyricBarOffset);
  const align = normalizeLyricBarAlign(settings.lyricBarAlign);
  const root = document.documentElement;
  root.style.setProperty("--lyric-bar-offset", `${offset}px`);
  root.dataset.lyricBarAlign = align;
  const slider = document.getElementById("setting-lyric-bar-offset");
  if (slider && slider.value !== String(offset)) slider.value = String(offset);
  const output = document.getElementById("setting-lyric-bar-offset-value");
  if (output) output.textContent = `${offset} px`;
  const select = document.getElementById("setting-lyric-bar-align");
  if (select && select.value !== align) select.value = align;
}

function applyUiScale(scale) {
  const percent = normalizeUiScale(scale);
  const root = document.documentElement;
  root.style.zoom = percent === 100 ? "" : String(percent / 100);
  root.dataset.uiScale = String(percent);
  const select = document.getElementById("setting-ui-scale");
  if (select && select.value !== String(percent)) {
    select.value = String(percent);
  }
}

// 侧栏显示文字：给右侧工具栏按钮补一个常驻标签，开关不改变工具栏宽度。
function syncToolbarLabels(enabled) {
  document.body.classList.toggle("toolbar-labels", !!enabled);
  document.querySelectorAll(".right-toolbar .rt-btn").forEach((button) => {
    if (button.id === "theme-quick-toggle" || button.id === "right-toolbar-toggle") return;
    if (button.classList.contains("rt-page-num")) return;
    if (button.querySelector(".rt-label")) return;
    const text = (button.getAttribute("title") || button.getAttribute("aria-label") || "").trim();
    if (!text) return;
    const label = document.createElement("span");
    label.className = "rt-label";
    label.textContent = text;
    button.appendChild(label);
  });
}

function syncThemeQuickToggle() {
  const button = document.getElementById("theme-quick-toggle");
  if (!button) return;
  const dark = resolvedThemeMode() === "dark";
  const icon = button.querySelector("i");
  if (icon) icon.className = dark ? "fa-solid fa-sun" : "fa-solid fa-moon";
  const text = dark ? "切换到浅色模式" : "切换到深色模式";
  button.setAttribute("title", text);
  button.setAttribute("aria-label", text);
  button.setAttribute("aria-pressed", String(dark));
}

function toggleThemeQuick() {
  const next = resolvedThemeMode() === "dark" ? "light" : "dark";
  webSettings = normalizeWebSettings({...webSettings, themeMode: next});
  applyThemeAppearance(webSettings);
  syncAppearanceControls(webSettings);
  syncThemeQuickToggle();
  if (typeof scheduleSettingsAutoSave === "function") {
    scheduleSettingsAutoSave(true);
  }
}

function applyUiWindowSettings(settings = webSettings) {
  applyUiScale(settings.uiScale);
  syncToolbarLabels(!!settings.showToolbarLabels);
  const labelsToggle = document.getElementById("setting-toolbar-labels");
  if (labelsToggle) labelsToggle.checked = !!settings.showToolbarLabels;
  const blurSelect = document.getElementById("setting-blur-behavior");
  if (blurSelect) blurSelect.value = normalizeBlurBehavior(settings.blurBehavior);
  const opacity = normalizeWindowOpacity(settings.windowOpacity);
  const opacityInput = document.getElementById("setting-window-opacity");
  if (opacityInput) opacityInput.value = String(opacity);
  const opacityValue = document.getElementById("setting-window-opacity-value");
  if (opacityValue) opacityValue.textContent = opacity + "%";
  applyLyricBarSettings(settings);
  syncThemeQuickToggle();
}


function bindUiWindowSettingEvents() {
  if (document.body.dataset.uiWindowBound === "1") return;
  document.body.dataset.uiWindowBound = "1";

  document.getElementById("setting-toolbar-labels")?.addEventListener("change", (event) => {
    syncToolbarLabels(!!event.target.checked);
  });
  document.getElementById("setting-ui-scale")?.addEventListener("change", (event) => {
    applyUiScale(event.target.value);
  });
  const lyricOffsetInput = document.getElementById("setting-lyric-bar-offset");
  if (lyricOffsetInput && lyricOffsetInput.dataset.bound !== "1") {
    lyricOffsetInput.dataset.bound = "1";
    lyricOffsetInput.addEventListener("input", () => {
      const offset = normalizeLyricBarOffset(lyricOffsetInput.value);
      const output = document.getElementById("setting-lyric-bar-offset-value");
      if (output) output.textContent = `${offset} px`;
      webSettings.lyricBarOffset = offset;
      document.documentElement.style.setProperty("--lyric-bar-offset", `${offset}px`);
    });
  }
  const lyricAlignInput = document.getElementById("setting-lyric-bar-align");
  if (lyricAlignInput && lyricAlignInput.dataset.bound !== "1") {
    lyricAlignInput.dataset.bound = "1";
    lyricAlignInput.addEventListener("change", () => {
      const align = normalizeLyricBarAlign(lyricAlignInput.value);
      webSettings.lyricBarAlign = align;
      document.documentElement.dataset.lyricBarAlign = align;
    });
  }
  document.getElementById("setting-window-opacity")?.addEventListener("input", (event) => {
    const output = document.getElementById("setting-window-opacity-value");
    if (output) output.textContent = normalizeWindowOpacity(event.target.value) + "%";
  });

  window.addEventListener("blur", () => {
    const behavior = normalizeBlurBehavior(webSettings.blurBehavior);
    if (behavior === "none") return;
    try {
      if (window.ap && typeof window.ap.pause === "function") window.ap.pause();
    } catch (_error) {}

  });
  window.addEventListener("focus", () => {

  });

  // Ctrl + = / - / 0 调整界面缩放，和设置页下拉同步。
  window.addEventListener("keydown", (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const target = event.target;
    if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName || "")) return;
    let next = null;
    if (event.key === "=" || event.key === "+") {
      const index = UI_SCALE_STEPS.indexOf(normalizeUiScale(webSettings.uiScale));
      next = UI_SCALE_STEPS[Math.min(UI_SCALE_STEPS.length - 1, index + 1)];
    } else if (event.key === "-" || event.key === "_") {
      const index = UI_SCALE_STEPS.indexOf(normalizeUiScale(webSettings.uiScale));
      next = UI_SCALE_STEPS[Math.max(0, index - 1)];
    } else if (event.key === "0") {
      next = 100;
    }
    if (next === null) return;
    event.preventDefault();
    webSettings = normalizeWebSettings({...webSettings, uiScale: next});
    applyUiScale(next);
    if (typeof scheduleSettingsAutoSave === "function") scheduleSettingsAutoSave(true);
  });
}

function syncAppearanceControls(appearance = webSettings) {
  const themeInput = document.getElementById("setting-theme-mode");
  const accentInput = document.getElementById("setting-accent-color");
  const lyricColorInput = document.getElementById(
    "setting-lyric-highlight-color",
  );
  const accentValue = document.getElementById("setting-accent-color-value");
  const lyricColorValue = document.getElementById(
    "setting-lyric-highlight-color-value",
  );
  const themeMode = normalizeThemeMode(appearance.themeMode);
  const accent = normalizeAccentColor(
    appearance.accentColor,
    DEFAULT_ACCENT_COLOR,
  );
  const lyricHighlight = normalizeWebColor(
    appearance.lyricHighlightColor,
    DEFAULT_LYRIC_HIGHLIGHT_COLOR,
  );

  if (themeInput) themeInput.value = themeMode;
  const packInput = document.getElementById("setting-theme-pack");
  if (packInput) {
    packInput.value = normalizeThemePack(appearance.themePack);
  }
  if (accentInput) accentInput.value = accent;
  if (lyricColorInput) lyricColorInput.value = lyricHighlight;
  if (accentValue) accentValue.textContent = accent;
  if (lyricColorValue) lyricColorValue.textContent = lyricHighlight;
  document.querySelectorAll("[data-accent-preset]").forEach((button) => {
    const selected =
      normalizeWebColor(button.dataset.accentPreset, "") === accent;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

function appearanceSnapshot(settings = webSettings) {
  return {
    themeMode: normalizeThemeMode(settings.themeMode),
    themePack: normalizeThemePack(settings.themePack),
    accentColor: normalizeAccentColor(
      settings.accentColor,
      DEFAULT_ACCENT_COLOR,
    ),
    lyricHighlightColor: normalizeWebColor(
      settings.lyricHighlightColor,
      DEFAULT_LYRIC_HIGHLIGHT_COLOR,
    ),
  };
}

function beginAppearancePreview(settings = webSettings) {
  appearancePreviewSettings = appearanceSnapshot(settings);
  applyThemeAppearance(appearancePreviewSettings);
  syncAppearanceControls(appearancePreviewSettings);
}

function updateAppearancePreview(patch) {
  appearancePreviewSettings = appearanceSnapshot({
    ...(appearancePreviewSettings || webSettings),
    ...patch,
  });
  applyThemeAppearance(appearancePreviewSettings);
  syncAppearanceControls(appearancePreviewSettings);
}

function endAppearancePreview() {
  appearancePreviewSettings = null;
  applyThemeAppearance(webSettings);
  syncAppearanceControls(webSettings);
}

function bindAppearanceSettingEvents() {
  const themeInput = document.getElementById("setting-theme-mode");
  const accentInput = document.getElementById("setting-accent-color");
  const lyricColorInput = document.getElementById(
    "setting-lyric-highlight-color",
  );

  if (themeInput && themeInput.dataset.bound !== "1") {
    themeInput.dataset.bound = "1";
    themeInput.addEventListener("change", () => {
      updateAppearancePreview({
        themeMode: normalizeThemeMode(themeInput.value),
      });
    });
  }
  const packInput = document.getElementById("setting-theme-pack");
  if (packInput && packInput.dataset.bound !== "1") {
    packInput.dataset.bound = "1";
    packInput.addEventListener("change", () => {
      updateAppearancePreview({ themePack: normalizeThemePack(packInput.value) });
    });
  }
  if (accentInput && accentInput.dataset.bound !== "1") {
    accentInput.dataset.bound = "1";
    accentInput.addEventListener("input", () => {
      updateAppearancePreview({
        accentColor: normalizeAccentColor(
          accentInput.value,
          DEFAULT_ACCENT_COLOR,
        ),
      });
    });
  }
  if (lyricColorInput && lyricColorInput.dataset.bound !== "1") {
    lyricColorInput.dataset.bound = "1";
    lyricColorInput.addEventListener("input", () => {
      updateAppearancePreview({
        lyricHighlightColor: normalizeWebColor(
          lyricColorInput.value,
          DEFAULT_LYRIC_HIGHLIGHT_COLOR,
        ),
      });
    });
  }
  document.querySelectorAll("[data-accent-preset]").forEach((button) => {
    if (button.dataset.bound === "1") return;
    button.dataset.bound = "1";
    button.addEventListener("click", () => {
      const accent = normalizeAccentColor(
        button.dataset.accentPreset,
        DEFAULT_ACCENT_COLOR,
      );
      if (accentInput) accentInput.value = accent;
      updateAppearancePreview({ accentColor: accent });
    });
  });
  bindAppBackgroundEvents();
  if (!document.documentElement.dataset.systemThemeBound && SYSTEM_THEME_QUERY) {
    document.documentElement.dataset.systemThemeBound = "1";
    const handleSystemThemeChange = () => {
      const appearance = appearancePreviewSettings || webSettings;
      if (normalizeThemeMode(appearance.themeMode) === "system") {
        applyThemeAppearance(appearance);
      }
    };
    if (typeof SYSTEM_THEME_QUERY.addEventListener === "function") {
      SYSTEM_THEME_QUERY.addEventListener("change", handleSystemThemeChange);
    } else if (typeof SYSTEM_THEME_QUERY.addListener === "function") {
      SYSTEM_THEME_QUERY.addListener(handleSystemThemeChange);
    }
  }
}

function lyricFontCSSValue(family) {
  return (
    LYRIC_FONT_FAMILIES[normalizeLyricFontFamily(family)] ||
    LYRIC_FONT_FAMILIES[DEFAULT_LYRIC_FONT_FAMILY]
  );
}

function applyLyricAppearance() {
  const family = lyricFontCSSValue(webSettings.lyricFontFamily);
  const size = normalizeLyricFontSize(webSettings.lyricFontSize);
  document.documentElement.style.setProperty("--lyric-font-family", family);
  document.documentElement.style.setProperty("--lyric-font-size", `${size}px`);
  applyLyricOffset();
  document.documentElement.style.setProperty(
    "--lyric-opacity",
    String(normalizeLyricOpacity(webSettings.lyricOpacity) / 100),
  );
  applyThemeAppearance();
}

function updateLyricFontPreview(family, size) {
  const preview = document.getElementById("setting-lyric-font-preview");
  if (!preview) return;
  preview.style.fontFamily = lyricFontCSSValue(family);
  preview.style.fontSize = `${normalizeLyricFontSize(size)}px`;
}

function syncLyricAppearanceControls() {
  const familyInput = document.getElementById("setting-lyric-font-family");
  const sizeInput = document.getElementById("setting-lyric-font-size");
  const sizeValue = document.getElementById(
    "setting-lyric-font-size-value",
  );
  const family = normalizeLyricFontFamily(webSettings.lyricFontFamily);
  const size = normalizeLyricFontSize(webSettings.lyricFontSize);

  if (familyInput) familyInput.value = family;
  if (sizeInput) sizeInput.value = String(size);
  if (sizeValue) sizeValue.textContent = `${size} px`;
  const offsetInput = document.getElementById("setting-lyric-offset-x");
  const offsetValue = document.getElementById(
    "setting-lyric-offset-x-value",
  );
  const offset = normalizeLyricOffsetX(webSettings.lyricOffsetX);
  if (offsetInput) offsetInput.value = String(offset);
  if (offsetValue) offsetValue.textContent = lyricOffsetLabel(offset);
  const opacityInput = document.getElementById("setting-lyric-opacity");
  const opacityValue = document.getElementById("setting-lyric-opacity-value");
  const opacity = normalizeLyricOpacity(webSettings.lyricOpacity);
  if (opacityInput) opacityInput.value = String(opacity);
  if (opacityValue) opacityValue.textContent = `${opacity}%`;
  updateLyricFontPreview(family, size);
  applyLyricAppearance();
}

function bindLyricFontSettingEvents() {
  const familyInput = document.getElementById("setting-lyric-font-family");
  const sizeInput = document.getElementById("setting-lyric-font-size");
  const sizeValue = document.getElementById(
    "setting-lyric-font-size-value",
  );
  if (!familyInput || !sizeInput || sizeInput.dataset.bound === "1") return;

  sizeInput.dataset.bound = "1";
  const preview = () => {
    const size = normalizeLyricFontSize(sizeInput.value);
    const family = normalizeLyricFontFamily(familyInput.value);
    if (sizeValue) sizeValue.textContent = `${size} px`;
    updateLyricFontPreview(family, size);
    document.documentElement.style.setProperty("--lyric-font-size", `${size}px`);
    document.documentElement.style.setProperty(
      "--lyric-font-family",
      lyricFontCSSValue(family),
    );
  };
  familyInput.addEventListener("change", preview);
  sizeInput.addEventListener("input", preview);
  const offsetInput = document.getElementById("setting-lyric-offset-x");
  const offsetValue = document.getElementById(
    "setting-lyric-offset-x-value",
  );
  if (offsetInput && offsetInput.dataset.bound !== "1") {
    offsetInput.dataset.bound = "1";
    const applyOffset = () => {
      const offset = normalizeLyricOffsetX(offsetInput.value);
      webSettings.lyricOffsetX = offset;
      if (offsetValue) offsetValue.textContent = lyricOffsetLabel(offset);
      applyLyricOffset();
    };
    offsetInput.addEventListener("input", applyOffset);
  }
  const opacityInput = document.getElementById("setting-lyric-opacity");
  const opacityValue = document.getElementById("setting-lyric-opacity-value");
  if (opacityInput && opacityInput.dataset.bound !== "1") {
    opacityInput.dataset.bound = "1";
    opacityInput.addEventListener("input", () => {
      const opacity = normalizeLyricOpacity(opacityInput.value);
      webSettings.lyricOpacity = opacity;
      if (opacityValue) opacityValue.textContent = `${opacity}%`;
      document.documentElement.style.setProperty(
        "--lyric-opacity",
        String(opacity / 100),
      );
    });
  }
}

function lyricOffsetLabel(offset) {
  const value = normalizeLyricOffsetX(offset);
  if (value === 50) return "50%（居中）";
  return value < 50 ? `${value}%（偏左）` : `${value}%（偏右）`;
}

function applyLyricOffset() {
  const offset = normalizeLyricOffsetX(webSettings.lyricOffsetX);
  document.documentElement.style.setProperty(
    "--lyric-offset-x",
    String(offset),
  );
}

const PLAYBACK_SHORTCUT_FIELDS = Object.freeze([
  ["shortcutPlayPause", "setting-shortcut-play-pause", "播放 / 暂停"],
  ["shortcutPrevious", "setting-shortcut-previous", "上一首"],
  ["shortcutNext", "setting-shortcut-next", "下一首"],
  ["shortcutSeekBack", "setting-shortcut-seek-back", "后退 10 秒"],
  ["shortcutSeekForward", "setting-shortcut-seek-forward", "前进 10 秒"],
]);

function setShortcutCaptureStatus(message = "", isError = false) {
  const status = document.getElementById("setting-shortcut-status");
  if (!status) return;
  status.textContent =
    message ||
    "点击输入框后按下组合键；Backspace / Delete 清空，Esc 取消。PageUp / PageDown 保留给列表翻页。";
  status.classList.toggle("is-error", isError);
}

function handleShortcutCaptureKeydown(event) {
  if (event.key === "Tab") return;
  event.preventDefault();
  event.stopPropagation();
  const input = event.currentTarget;

  if (event.key === "Escape") {
    input.value = input.dataset.previousValue || "";
    setShortcutCaptureStatus();
    input.blur();
    return;
  }
  if (
    (event.key === "Backspace" || event.key === "Delete") &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey
  ) {
    input.value = "";
    setShortcutCaptureStatus();
    return;
  }
  if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) return;

  const binding = shortcutBindingFromKeyboardEvent(event);
  if (!binding) return;
  if (shortcutUsesPaginationKey(binding)) {
    setShortcutCaptureStatus(
      "PageUp / PageDown 已用于列表翻页，请换一个按键组合。",
      true,
    );
    return;
  }
  input.value = binding;
  setShortcutCaptureStatus(`已捕获：${binding}`);
}

function syncPlaybackShortcutControls() {
  PLAYBACK_SHORTCUT_FIELDS.forEach(([key, elementId]) => {
    const input = document.getElementById(elementId);
    if (input) input.value = normalizeShortcutBinding(webSettings[key]);
  });
}

function bindPlaybackShortcutSettingEvents() {
  document.querySelectorAll("[data-shortcut-input]").forEach((input) => {
    if (input.dataset.bound === "1") return;
    input.dataset.bound = "1";
    input.addEventListener("focus", () => {
      input.dataset.previousValue = input.value;
      setShortcutCaptureStatus("请按下新的快捷键组合…");
    });
    input.addEventListener("keydown", handleShortcutCaptureKeydown);
    input.addEventListener("blur", () => setShortcutCaptureStatus());
  });
  document.querySelectorAll("[data-shortcut-clear]").forEach((button) => {
    if (button.dataset.bound === "1") return;
    button.dataset.bound = "1";
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.shortcutClear);
      if (!input) return;
      input.value = "";
      setShortcutCaptureStatus();
      input.focus();
    });
  });
}

function readPlaybackShortcutSettingsFromForm() {
  const settings = {};
  const seen = new Map();
  for (const [key, elementId, label] of PLAYBACK_SHORTCUT_FIELDS) {
    const input = document.getElementById(elementId);
    const binding = normalizeShortcutBinding(input?.value || "");
    if (input) input.value = binding;
    settings[key] = binding;
    if (!binding) continue;
    if (shortcutUsesPaginationKey(binding)) {
      throw new Error(`${label} 不能使用 PageUp / PageDown，该按键保留给列表翻页。`);
    }
    if (seen.has(binding)) {
      throw new Error(
        `快捷键冲突：${seen.get(binding)} 和 ${label} 都使用了 ${binding}。`,
      );
    }
    seen.set(binding, label);
  }
  return settings;
}

function readAudioQualityDefaultsFromForm() {
  const defaults = {};
  document
    .querySelectorAll(
      'input[type="radio"][data-audio-quality-source]:checked:not(:disabled)',
    )
    .forEach((input) => {
      const source = String(input.dataset.audioQualitySource || "")
        .trim()
        .toLowerCase();
      const quality = canonicalAudioQuality(input.value);
      if (source && quality) defaults[source] = quality;
    });
  return defaults;
}

function applyWebSettings(settings) {
  const wasAutoSwitchInvalidSourcesEnabled =
    isAutoSwitchInvalidSourcesEnabled();
  applyAudioQualityRuntimeOptions(settings);
  webSettings = normalizeWebSettings(settings);
  appearancePreviewSettings = null;
  persistWebSettingsCache();
  applyUiWindowSettings(webSettings);
  bindUiWindowSettingEvents();

  const embedToggle = document.getElementById("setting-embed-download");
  if (embedToggle) {
    embedToggle.checked = webSettings.embedDownload;
  }
  const webdavDirectOnlyToggle = document.getElementById(
    "setting-webdav-direct-only",
  );
  if (webdavDirectOnlyToggle) {
    webdavDirectOnlyToggle.checked = webSettings.webdavDirectOnly;
  }
  const downloadLyricsToggle = document.getElementById(
    "setting-download-lyrics-to-local",
  );
  if (downloadLyricsToggle) {
    downloadLyricsToggle.checked = webSettings.downloadLyricsToLocal;
  }
  webSettings.audioQualityDefaults = populateAudioQualityDefaults(
    webSettings.audioQualityDefaults,
  );

  const webdavEnabledToggle = document.getElementById(
    "setting-webdav-enabled",
  );
  if (webdavEnabledToggle) {
    webdavEnabledToggle.checked = webSettings.webdavEnabled;
  }
  const webdavUrlInput = document.getElementById("setting-webdav-url");
  if (webdavUrlInput) {
    webdavUrlInput.value = webSettings.webdavUrl;
  }
  const webdavUsernameInput = document.getElementById(
    "setting-webdav-username",
  );
  if (webdavUsernameInput) {
    webdavUsernameInput.value = webSettings.webdavUsername;
  }
  const webdavPasswordInput = document.getElementById(
    "setting-webdav-password",
  );
  if (webdavPasswordInput) {
    webdavPasswordInput.value = webSettings.webdavPassword;
  }
  const webdavDirInput = document.getElementById("setting-webdav-dir");
  if (webdavDirInput) {
    webdavDirInput.value = webSettings.webdavDir;
  }
  syncDownloadTargetHint();
  const sodaSignerUrlInput = document.getElementById("setting-soda-signer-url");
  if (sodaSignerUrlInput) {
    sodaSignerUrlInput.value = webSettings.sodaSignerUrl;
  }
  const sodaSignerTokenInput = document.getElementById(
    "setting-soda-signer-token",
  );
  if (sodaSignerTokenInput) {
    sodaSignerTokenInput.value = "";
  }
  const sodaClientDirInput = document.getElementById("setting-soda-client-dir");
  if (sodaClientDirInput) {
    sodaClientDirInput.value = webSettings.sodaClientDir;
  }
  const sodaLocalSignerState = document.getElementById(
    "setting-soda-local-signer-state",
  );
  if (sodaLocalSignerState) {
    sodaLocalSignerState.textContent = webSettings.sodaLocalSignerAvailable
      ? "已检测到本机签名器：留空地址即可用。"
      : "未检测到本机签名器：请安装汽水官方客户端（或 Node.js），或填写下面的远程签名服务地址。";
  }
  bindWebDAVSettingEvents();
  syncWebDAVVisibility();

  const dirInput = document.getElementById("setting-download-dir");
  if (dirInput) {
    dirInput.value = webSettings.downloadDir;
  }
  bindDownloadDirPresetEvents();
  syncDownloadDirPresetFromInput();

  const filenameTemplateInput = document.getElementById(
    "setting-download-filename-template",
  );
  if (filenameTemplateInput) {
    filenameTemplateInput.value = webSettings.downloadFilenameTemplate;
  }

  const downloadTipDurationInput = document.getElementById(
    "setting-download-tip-duration",
  );
  if (downloadTipDurationInput) {
    downloadTipDurationInput.value = String(webSettings.downloadTipDuration);
  }

  const floatingLyricsToggle = document.getElementById(
    "setting-floating-lyrics",
  );
  if (floatingLyricsToggle) {
    floatingLyricsToggle.checked = !webSettings.disableFloatingLyrics;
  }
  bindFloatingLyricHint();
  const bluetoothLyricToggle = document.getElementById(
    "setting-bluetooth-lyric",
  );
  if (bluetoothLyricToggle) {
    bluetoothLyricToggle.checked = !!webSettings.bluetoothLyric;
  }
  window.musicDlBluetoothLyricEnabled = !!webSettings.bluetoothLyric;
  lastBluetoothLyricLine = "";
  syncMediaSession();
  const normalizeVolumeToggle = document.getElementById(
    "setting-normalize-playback-volume",
  );
  if (normalizeVolumeToggle) {
    normalizeVolumeToggle.checked = !!webSettings.normalizePlaybackVolume;
  }
  bindLyricFontSettingEvents();
  syncLyricAppearanceControls();
  bindAppearanceSettingEvents();
  syncAppearanceControls();
  applyThemeAppearance();
  bindPlaybackShortcutSettingEvents();
  syncPlaybackShortcutControls();

  const webPageSizeInput = document.getElementById("setting-web-page-size");
  if (webPageSizeInput) {
    webPageSizeInput.value = String(
      webSettings.webPageSize || DEFAULT_WEB_PAGE_SIZE,
    );
  }

  const cliPageSizeInput = document.getElementById("setting-cli-page-size");
  if (cliPageSizeInput) {
    cliPageSizeInput.value = String(
      webSettings.cliPageSize || DEFAULT_CLI_PAGE_SIZE,
    );
  }

  bindAutoCheckUpdateEvent();

  const autoSwitchInvalidSourcesToggle = document.getElementById(
    "setting-auto-switch-invalid-sources",
  );
  if (autoSwitchInvalidSourcesToggle) {
    autoSwitchInvalidSourcesToggle.checked =
      webSettings.autoSwitchInvalidSources;
  }

  const autoCacheOnPlayToggle = document.getElementById(
    "setting-auto-cache-on-play",
  );
  if (autoCacheOnPlayToggle) {
    autoCacheOnPlayToggle.checked = webSettings.autoCacheOnPlay;
  }

  const filterVersionToggle = document.getElementById(
    "setting-filter-version-keywords",
  );
  if (filterVersionToggle) {
    filterVersionToggle.checked = webSettings.filterVersionKeywords;
  }
  const versionFilterKeywordsInput = document.getElementById(
    "setting-version-filter-keywords",
  );
  if (versionFilterKeywordsInput) {
    versionFilterKeywordsInput.value = webSettings.versionFilterKeywords;
  }
  const filterShortTracksToggle = document.getElementById(
    "setting-filter-short-tracks",
  );
  if (filterShortTracksToggle) {
    filterShortTracksToggle.checked = webSettings.filterShortTracks;
  }
  const normalizeChineseVariantsToggle = document.getElementById(
    "setting-normalize-chinese-variants",
  );
  if (normalizeChineseVariantsToggle) {
    normalizeChineseVariantsToggle.checked =
      webSettings.normalizeChineseVariants;
  }
  bindSearchFilterSettingEvents();

  const vgChangeCoverToggle = document.getElementById(
    "setting-vg-change-cover",
  );
  if (vgChangeCoverToggle) {
    vgChangeCoverToggle.checked = webSettings.vgChangeCover;
  }

  const vgChangeAudioToggle = document.getElementById(
    "setting-vg-change-audio",
  );
  if (vgChangeAudioToggle) {
    vgChangeAudioToggle.checked = webSettings.vgChangeAudio;
  }

  const vgChangeLyricToggle = document.getElementById(
    "setting-vg-change-lyric",
  );
  if (vgChangeLyricToggle) {
    vgChangeLyricToggle.checked = webSettings.vgChangeLyric;
  }

  const vgExportVideoToggle = document.getElementById(
    "setting-vg-export-video",
  );
  if (vgExportVideoToggle) {
    vgExportVideoToggle.checked = webSettings.vgExportVideo;
  }

  if (settings && typeof settings === "object" && settings.lanControl) {
    lanControlRuntime = settings.lanControl;
  }
  syncDesktopAndLanSettingsUI();

  applyVideoGenFeatureVisibility();
  syncFloatingLyricsSetting();
  if (typeof syncPlaybackVolumeNormalizer === "function") {
    syncPlaybackVolumeNormalizer();
  }
  refreshDownloadLinks();
  if (webSettings.autoSwitchInvalidSources) {
    if (!wasAutoSwitchInvalidSourcesEnabled) {
      autoSwitchInvalidLastKey = "";
    }
    scheduleAutoSwitchInvalidSources(0);
  } else {
    clearAutoSwitchInvalidTimer();
  }
}

function isLoopbackPageHost() {
  const host = String(window.location.hostname || "").toLowerCase();
  return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
}

function copyLanUrlText(url) {
  if (!url) return;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url).then(
      () => showToast("已复制地址", url, "success", 3000),
      () => showToast("请手动复制", url, "info", 4000),
    );
    return;
  }
  const input = document.createElement("input");
  input.value = url;
  document.body.appendChild(input);
  input.select();
  try {
    document.execCommand("copy");
    showToast("已复制地址", url, "success", 3000);
  } catch (_) {
    showToast("请手动复制", url, "info", 4000);
  } finally {
    input.remove();
  }
}

function renderLanControlBanner() {
  const existing = document.getElementById("lan-remote-quick-banner");
  const shouldShow =
    Boolean(lanControlRuntime?.desktopMode) &&
    Boolean(lanControlRuntime?.enabled) &&
    !isLoopbackPageHost() &&
    !sessionStorage.getItem("musicdl:lanBannerDismissed");

  if (!shouldShow) {
    existing?.remove();
    return;
  }
  if (existing) return;

  const banner = document.createElement("div");
  banner.id = "lan-remote-quick-banner";
  banner.className = "lan-remote-quick-banner";
  banner.innerHTML =
    '<span class="lan-remote-banner-text"><i class="fa-solid fa-tower-broadcast"></i> 正在通过局域网访问，切换到遥控器可直接控制宿主播放器</span>' +
    `<a class="lan-remote-banner-btn" href="${API_ROOT}/remote"><i class="fa-solid fa-gamepad"></i> 打开遥控器</a>` +
    '<button type="button" class="lan-remote-banner-close" aria-label="关闭提示"><i class="fa-solid fa-xmark"></i></button>';
  banner.querySelector(".lan-remote-banner-close")?.addEventListener("click", () => {
    sessionStorage.setItem("musicdl:lanBannerDismissed", "1");
    banner.remove();
  });
  document.body.prepend(banner);
}

function syncDesktopAndLanSettingsUI() {
  const section = document.getElementById("desktop-lan-settings-section");
  const winGroup = document.getElementById("windows-desktop-settings-group");
  const closeToTrayToggle = document.getElementById("setting-close-to-tray");
  const autoStartToggle = document.getElementById("setting-auto-start");
  const startMinimizedToggle = document.getElementById("setting-start-minimized");
  const lanToggle = document.getElementById("setting-lan-control-enabled");
  const urlsBox = document.getElementById("setting-lan-control-urls");

  if (closeToTrayToggle) closeToTrayToggle.checked = !!webSettings.closeToTray;
  if (autoStartToggle) autoStartToggle.checked = !!webSettings.autoStart;
  if (startMinimizedToggle) startMinimizedToggle.checked = !!webSettings.startMinimized;
  if (lanToggle) lanToggle.checked = !!webSettings.lanControlEnabled;

  if (typeof window.musicDlDesktopSettings === "function") {
    try {
      window.musicDlDesktopSettings({
        closeToTray: !!webSettings.closeToTray,
        autoStart: !!webSettings.autoStart,
        startMinimized: !!webSettings.startMinimized,
        lanControlEnabled: !!webSettings.lanControlEnabled,
      });
    } catch (_) {}
  }

  const info = lanControlRuntime;
  if (section) {
    section.style.display = info?.desktopMode ? "block" : "none";
  }
  const appearanceDesktopGroup = document.getElementById(
    "appearance-window-desktop-group",
  );
  if (appearanceDesktopGroup) {
    appearanceDesktopGroup.style.display =
      info?.desktopMode && info?.platform === "windows" ? "block" : "none";
  }  if (winGroup) {
    winGroup.style.display =
      info?.desktopMode && info?.platform === "windows" ? "block" : "none";
  }
  if (urlsBox) {
    urlsBox.replaceChildren();
    if (info?.desktopMode && webSettings.lanControlEnabled) {
      urlsBox.style.display = "flex";
      const remoteUrls = Array.isArray(info.remoteUrls) ? info.remoteUrls : [];
      const webUrls = Array.isArray(info.webUrls) ? info.webUrls : [];
      if (info.lastError) {
        const errEl = document.createElement("p");
        errEl.className = "lan-url-note is-error";
        errEl.textContent = info.lastError;
        urlsBox.appendChild(errEl);
      }
      if (remoteUrls.length) {
        remoteUrls.forEach((url, idx) => {
          const row = document.createElement("div");
          row.className = "lan-url-row";
          const meta = document.createElement("div");
          meta.className = "lan-url-meta";
          const label = document.createElement("span");
          label.className = "lan-url-label";
          label.textContent = idx === 0 ? "遥控控制地址（推荐手机打开）" : `备用遥控地址 #${idx + 1}`;
          const code = document.createElement("code");
          code.className = "lan-url-code";
          code.textContent = url;
          meta.append(label, code);

          const copyBtn = document.createElement("button");
          copyBtn.type = "button";
          copyBtn.className = "btn-pill lan-url-copy";
          copyBtn.innerHTML = '<i class="fa-regular fa-copy"></i> 复制';
          copyBtn.addEventListener("click", () => copyLanUrlText(url));
          row.append(meta, copyBtn);
          urlsBox.appendChild(row);
        });
        if (webUrls[0]) {
          const hint = document.createElement("p");
          hint.className = "lan-url-note";
          hint.textContent = `完整网页端：${webUrls[0]}（同局域网设备仅可浏览与遥控播放，无法修改本机 Cookie 与系统设置）`;
          urlsBox.appendChild(hint);
        }
      } else {
        const emptyEl = document.createElement("p");
        emptyEl.className = "lan-url-note";
        emptyEl.textContent = `未检测到局域网 IPv4 地址，请确认设备已连接 Wi-Fi 或有线局域网（端口 ${info.port || "37777"}）。`;
        urlsBox.appendChild(emptyEl);
      }
    } else {
      urlsBox.style.display = "none";
    }
  }
  renderLanControlBanner();
}

async function fetchWebSettings() {
  try {
    const response = await fetch(API_ROOT + "/settings");
    if (!response.ok) return;
    const data = await response.json();
    applyWebSettings(data);
  } catch (_) {}
}

function systemConfigReturnURL() {
  const url = new URL(window.location.href);
  url.searchParams.set(OPEN_CONFIG_QUERY, "1");
  return url.pathname + url.search + url.hash;
}

function redirectToConfigAuth(setupRequired = false) {
  const next = encodeURIComponent(systemConfigReturnURL());
  window.location.href = `${API_ROOT}/${setupRequired ? "setup" : "login"}?next=${next}`;
}

function handleConfigAuthResponse(response, payload = null) {
  if (response.status !== 401) return false;
  redirectToConfigAuth(!!(payload && payload.setupRequired));
  return true;
}

function handleLocalDownloadAuthResponse(response, payload = null) {
  if (!response || response.status !== 401) return false;
  const setupRequired = !!(payload && payload.setupRequired);
  const next = encodeURIComponent(
    window.location.pathname + window.location.search + window.location.hash,
  );
  window.location.href = `${API_ROOT}/${setupRequired ? "setup" : "login"}?next=${next}`;
  return true;
}

function setAuthFloatLoggedIn(loggedIn) {
  const form = document.getElementById("auth-float-form");
  const icon = document.getElementById("auth-float-icon");
  if (!form || !icon) return;
  form.dataset.loggedIn = loggedIn ? "1" : "0";
  form.title = loggedIn ? "退出登录" : "登录";
  form.classList.toggle("auth-login", !loggedIn);
  form.classList.toggle("auth-logout", loggedIn);
  icon.className = loggedIn
    ? "fa-solid fa-arrow-right-from-bracket"
    : "fa-solid fa-right-to-bracket";
}

async function refreshAuthFloat() {
  try {
    // 桌面模式（127.0.0.1:37777）无认证概念，直接显示未登录
    if (window.location.port === "37777" && window.location.hostname === "127.0.0.1") {
      setAuthFloatLoggedIn(false);
      return;
    }
    const response = await fetch(API_ROOT + "/cookies", {
      method: "HEAD",
      headers: { Accept: "application/json" },
    });
    setAuthFloatLoggedIn(response.ok);
  } catch (_) {
    setAuthFloatLoggedIn(false);
  }
}

function bindAuthFloat() {
  const form = document.getElementById("auth-float-form");
  if (!form || form.dataset.bound === "1") return;
  form.dataset.bound = "1";
  form.addEventListener("submit", function (event) {
    if (form.dataset.loggedIn === "1") return;
    event.preventDefault();
    openSystemConfig("cookies");
  });
}

function buildDownloadRequestURL(
  id,
  source,
  name,
  artist,
  album,
  cover,
  extra,
  options = {},
) {
  const params = new URLSearchParams({
    id: String(id || ""),
    source: String(source || ""),
    name: String(name || ""),
    artist: String(artist || ""),
  });

  const albumValue = String(album || "");
  if (albumValue !== "") {
    params.set("album", albumValue);
  }
  const coverValue = String(cover || "");
  if (coverValue !== "") {
    params.set("cover", coverValue);
  }
  const extraValue = String(extra || "");
  if (extraValue !== "" && extraValue !== "{}" && extraValue !== "null") {
    params.set("extra", extraValue);
  }
  if (options.embed) {
    params.set("embed", "1");
  }
  if (options.saveLocal) {
    params.set("save_local", "1");
  }
  if (options.stream) {
    params.set("stream", "1");
  }

  return `${API_ROOT}/download?${params.toString()}`;
}

function buildStreamURL(id, source, name, artist, album, cover, extra) {
  return buildDownloadRequestURL(
    id,
    source,
    name,
    artist,
    album,
    cover,
    extra,
    {
      stream: true,
    },
  );
}

function buildDownloadURL(id, source, name, artist, album, cover, extra) {
  return buildDownloadRequestURL(
    id,
    source,
    name,
    artist,
    album,
    cover,
    extra,
    {
      embed: webSettings.embedDownload,
      saveLocal: true,
    },
  );
}

function buildBrowserDownloadURL(
  id,
  source,
  name,
  artist,
  album,
  cover,
  extra,
) {
  return buildDownloadRequestURL(
    id,
    source,
    name,
    artist,
    album,
    cover,
    extra,
    {
      embed: webSettings.embedDownload,
    },
  );
}

function buildLyricRequestURL(song, endpoint = "lyric", format = "auto") {
  const params = new URLSearchParams({
    id: String(song?.id || ""),
    source: String(song?.source || ""),
    name: String(song?.name || ""),
    artist: String(song?.artist || ""),
    album: String(song?.album || ""),
    duration: String(song?.duration || 0),
    format: String(format || "auto"),
  });

  const extraValue =
    typeof song?.extra === "string"
      ? song.extra
      : JSON.stringify(song?.extra || {});
  if (extraValue && extraValue !== "{}" && extraValue !== "null") {
    params.set("extra", extraValue);
  }

  return `${API_ROOT}/${endpoint}?${params.toString()}`;
}

function lyricURLsForSong(song) {
  return {
    line: buildLyricRequestURL(song, "lyric", "line"),
    auto: buildLyricRequestURL(song, "lyric", "auto"),
    download: buildLyricRequestURL(song, "download_lrc", "auto"),
  };
}

window.buildLyricRequestURL = buildLyricRequestURL;
window.lyricURLsForSong = lyricURLsForSong;

/* ===== 音质选择器：只在点「下载 / 保存到本地目录」时才出现 ===== */
const qualityPickerCache = new Map();
let qualityPickerHost = null;

function closeQualityPicker() {
  if (qualityPickerHost && qualityPickerHost.parentNode) {
    qualityPickerHost.parentNode.removeChild(qualityPickerHost);
  }
  qualityPickerHost = null;
}

function songDatasetFromCard(card) {
  const ds = (card && card.dataset) || {};
  return {
    id: ds.id || "",
    source: ds.source || "",
    name: ds.name || "",
    artist: ds.artist || "",
    album: ds.album || "",
    cover: ds.cover || "",
    extra: ds.extra || "",
    duration: ds.duration || "",
  };
}

async function loadSongQualityOptions(ds) {
  const key = [ds.source, ds.id, ds.extra, ds.duration].join("|");
  if (qualityPickerCache.has(key)) return qualityPickerCache.get(key);
  const params = new URLSearchParams();
  params.set("source", ds.source);
  params.set("id", ds.id);
  params.set("name", ds.name);
  params.set("artist", ds.artist);
  params.set("album", ds.album);
  if (ds.duration) params.set("duration", ds.duration);
  if (ds.extra) params.set("extra", ds.extra);
  let payload = null;
  try {
    const response = await fetch(`${API_ROOT}/qualities?${params.toString()}`, {
      headers: { Accept: "application/json" },
    });
    payload = await response.json().catch(() => null);
  } catch (_) {
    payload = null;
  }
  const options = Array.isArray(payload && payload.options) ? payload.options : [];
  const result = {
    options,
    default: (payload && payload.default) || (options[0] && options[0].value) || "",
    error: (payload && payload.error) || "",
  };
  // 只有拿到清单才缓存，失败时下次点击还会重试。
  if (options.length) qualityPickerCache.set(key, result);
  return result;
}

function qualityDownloadURL(ds, quality) {
  const url = buildDownloadURL(
    ds.id, ds.source, ds.name, ds.artist, ds.album, ds.cover, ds.extra,
  );
  if (!quality) return url;
  return `${url}&quality=${encodeURIComponent(quality)}`;
}

async function runQualityDownload(ds, quality, intent, fallbackURL) {
  let url = "";
  if (ds && ds.source && ds.id) {
    url = qualityDownloadURL(ds, quality);
  } else {
    url = fallbackURL || "";
    if (url && quality) {
      url += `&quality=${encodeURIComponent(quality)}`;
    }
  }
  if (!url) return;
  if (intent === "browser") {
    window.open(url, "_blank", "noopener");
    return;
  }
  try {
    const result = await requestLocalDownload(url);
    showToast(
      "已保存到本地目录",
      result.path || result.filename || "已开始保存",
      "success",
      downloadNoticeDuration(),
    );
  } catch (error) {
    showToast("保存失败", error.message || "请稍后重试", "error", downloadNoticeDuration());
  }
}

function formatQualitySize(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return "";
  const mb = n / (1024 * 1024);
  const text = mb >= 10 ? mb.toFixed(1) : mb.toFixed(2);
  return `约 ${text} MB`;
}

function qualityOptionMeta(option) {
  const parts = [];
  if (option.detail) parts.push(String(option.detail));
  if (option.bitrate) parts.push(`${option.bitrate} kbps`);
  const size = formatQualitySize(option.size);
  if (size) parts.push(size);
  return parts.join(" · ");
}

function qualityFallbackOption() {
  return {
    value: "",
    label: "源默认音质",
    detail: "该源没有声明音质档位，按源默认音质下载",
  };
}

function downloadDatasetFromLink(link, ds) {
  if (ds && ds.id && ds.source) return ds;
  try {
    const url = new URL(link.href, window.location.origin);
    return {
      id: url.searchParams.get("id") || "",
      source: url.searchParams.get("source") || "",
      name: ds?.name || url.searchParams.get("name") || "",
      artist: ds?.artist || url.searchParams.get("artist") || "",
      album: ds?.album || url.searchParams.get("album") || "",
      cover: ds?.cover || url.searchParams.get("cover") || "",
      extra: ds?.extra || url.searchParams.get("extra") || "",
    };
  } catch (_) {
    return ds;
  }
}

// 音源没识别出档位：不编造音质，只说明情况并让用户决定是否仍按默认音质下载。
function openQualityUnavailable(ds, intent, payload) {
  const host = document.createElement("div");
  host.className = "quality-picker-overlay";
  host.style.cssText =
    "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.45);padding:16px;";
  const panel = document.createElement("div");
  panel.style.cssText =
    "width:min(400px,100%);background:#fff;border-radius:16px;padding:18px;box-shadow:0 24px 60px rgba(15,23,42,.28);font-size:14px;";
  const intentLabel = intent === "browser" ? "浏览器下载" : "保存到本地目录";
  panel.innerHTML = `
    <div style="font-size:15px;font-weight:700;margin-bottom:6px;">该源没有可用音质信息</div>
    <div style="color:#64748b;font-size:12px;line-height:1.6;">${escapeHTML(ds.name || "该歌曲")}${ds.artist ? " · " + escapeHTML(ds.artist) : ""}｜音源没有返回这一首的可用档位（未识别的档位不展示）。仍可${escapeHTML(intentLabel)}，音质由源自行决定。</div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
      <button type="button" data-action="cancel" style="border:0;background:transparent;color:#64748b;font-size:13px;cursor:pointer;padding:7px 10px;">取消</button>
      <button type="button" data-action="default" style="border:0;border-radius:10px;background:#2563eb;color:#fff;padding:8px 12px;font-size:13px;cursor:pointer;">仍要下载</button>
    </div>`;
  panel.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    if (button.dataset.action === "cancel") {
      closeQualityPicker();
      return;
    }
    closeQualityPicker();
    await runQualityDownload(ds, "", intent, payload.fallbackURL);
  });
  host.addEventListener("click", (event) => {
    if (event.target === host) closeQualityPicker();
  });
  host.appendChild(panel);
  document.body.appendChild(host);
  qualityPickerHost = host;
}

function openQualityPicker(ds, intent, payload) {
  closeQualityPicker();
  const options = Array.isArray(payload.options) ? payload.options : [];
  if (!options.length) {
    openQualityUnavailable(ds, intent, payload);
    return;
  }
  const host = document.createElement("div");
  host.className = "quality-picker-overlay";
  host.style.cssText =
    "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.45);padding:16px;";
  const panel = document.createElement("div");
  panel.style.cssText =
    "width:min(440px,100%);max-height:80vh;overflow:auto;background:#fff;border-radius:16px;padding:18px 18px 12px;box-shadow:0 24px 60px rgba(15,23,42,.28);font-size:14px;";
  const defaultLabel = (() => {
    const hit = options.find((item) => item.value === payload.default);
    return (hit || options[0]).label;
  })();
  const intentLabel = intent === "browser" ? "浏览器下载" : "保存到本地目录";
  const rows = options
    .map((option) => {
      const isDefault = option.value === payload.default;
      const badge = isDefault
        ? '<span style="margin-left:6px;font-size:12px;color:#2563eb;background:#eff6ff;border-radius:999px;padding:1px 8px;">默认</span>'
        : "";
      const meta = qualityOptionMeta(option);
      const detail = meta
        ? `<div style="font-size:12px;color:#94a3b8;margin-top:2px;">${escapeHTML(meta)}</div>`
        : "";
      return `<div role="button" tabindex="0" data-quality="${escapeHTML(option.value)}" class="quality-picker-row"
        style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 10px;margin:0 -10px;border-radius:10px;border-bottom:1px solid #f1f5f9;cursor:pointer;">
        <div style="min-width:0;">
          <span style="font-weight:600;">${escapeHTML(option.label)}</span>${badge}${detail}
        </div>
        <div style="flex:0 0 auto;color:#2563eb;font-size:13px;white-space:nowrap;">选择此档 ›</div>
      </div>`;
    })
    .join("");
  panel.innerHTML = `
    <div style="font-size:15px;font-weight:700;margin-bottom:2px;">请选择下载音质</div>
    <div style="color:#64748b;font-size:12px;margin-bottom:10px;">${escapeHTML(ds.name || "该歌曲")}${ds.artist ? " · " + escapeHTML(ds.artist) : ""}｜本次为${escapeHTML(intentLabel)}，选中后立即开始下载；不选则按「${escapeHTML(defaultLabel)}」下载</div>
    <div data-rows>${rows}</div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px;">
      <button type="button" data-action="default" style="border:0;border-radius:10px;background:#2563eb;color:#fff;padding:8px 12px;font-size:13px;cursor:pointer;">用「${escapeHTML(defaultLabel)}」下载</button>
      <button type="button" data-action="cancel" style="border:0;background:transparent;color:#64748b;font-size:13px;cursor:pointer;padding:6px 8px;">取消</button>
    </div>`;
  const pick = async (quality) => {
    closeQualityPicker();
    await runQualityDownload(ds, quality, intent, payload.fallbackURL);
  };
  panel.addEventListener("mouseover", (event) => {
    const row = event.target.closest(".quality-picker-row");
    if (row) row.style.background = "#f8fafc";
  });
  panel.addEventListener("mouseout", (event) => {
    const row = event.target.closest(".quality-picker-row");
    if (row) row.style.background = "transparent";
  });
  panel.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (button) {
      if (button.dataset.action === "cancel") {
        closeQualityPicker();
        return;
      }
      pick(payload.default || "");
      return;
    }
    const row = event.target.closest(".quality-picker-row");
    if (!row) return;
    pick(row.dataset.quality || "");
  });
  host.addEventListener("click", (event) => {
    if (event.target === host) closeQualityPicker();
  });
  host.appendChild(panel);
  document.body.appendChild(host);
  qualityPickerHost = host;
}

// 点下载先问音质：无论几档都弹选择框，选中档位才真正开始下载。
async function interceptQualityPick(link, intent) {
  const card = link.closest(".song-card");
  const ds = downloadDatasetFromLink(link, songDatasetFromCard(card));
  if (!ds || !ds.source || !ds.id) {
    openQualityPicker(ds || { name: "" }, intent, {
      options: [],
      default: "",
      fallbackURL: link.href,
    });
    return true;
  }
  const payload = await loadSongQualityOptions(ds);
  payload.fallbackURL = link.href;
  openQualityPicker(ds, intent, payload);
  return true;
}

document.addEventListener(
  "click",
  async (event) => {
    const browserLink = event.target.closest(".btn-browser-download");
    if (browserLink) {
      event.preventDefault();
      event.stopPropagation();
      await interceptQualityPick(browserLink, "browser");
      return;
    }
    const saveLink = event.target.closest(".btn-download");
    if (!saveLink) return;
    event.preventDefault();
    event.stopPropagation();
    await interceptQualityPick(saveLink, "save");
  },
  true,
);

function updateDownloadButton(link) {
  if (!link) return;

  const card = link.closest(".song-card");
  if (!card) return;

  const ds = card.dataset;
  link.href = buildDownloadURL(
    ds.id,
    ds.source,
    ds.name,
    ds.artist,
    ds.album || "",
    ds.cover || "",
    ds.extra || "",
  );
  link.title = "保存到本地目录";
}

function updateBrowserDownloadButton(link) {
  if (!link) return;

  const card = link.closest(".song-card");
  if (!card) return;

  const ds = card.dataset;
  link.href = buildBrowserDownloadURL(
    ds.id,
    ds.source,
    ds.name,
    ds.artist,
    ds.album || "",
    ds.cover || "",
    ds.extra || "",
  );
  link.title = "浏览器下载";
}

function updateLyricButton(link) {
  if (!(link instanceof HTMLAnchorElement)) return;

  const card = link.closest(".song-card");
  const song = songFromCard(card);
  if (!song) return;

  link.href = lyricURLsForSong(song).download;
}

function buildCoverDownloadURL(song) {
  const source = String(song?.source || "");
  const params = new URLSearchParams();
  if (isLocalMusicSourceValue(source)) {
    params.set("id", String(song?.id || ""));
    params.set("download", "1");
    params.set("name", String(song?.name || ""));
    params.set("artist", String(song?.artist || ""));
    return `${API_ROOT}/local_music/cover?${params.toString()}`;
  }

  params.set(
    "url",
    String(song?.cover || "https://via.placeholder.com/600?text=No+Cover"),
  );
  params.set("name", String(song?.name || ""));
  params.set("artist", String(song?.artist || ""));
  return `${API_ROOT}/download_cover?${params.toString()}`;
}

function updateCoverButton(link) {
  if (!(link instanceof HTMLAnchorElement)) return;

  const card = link.closest(".song-card");
  const song = songFromCard(card);
  if (!song) return;

  link.href = buildCoverDownloadURL(song);
}

function refreshDownloadLinks(root = document) {
  root.querySelectorAll(".song-card").forEach((card) => {
    updateDownloadButton(card.querySelector(".btn-download"));
    updateBrowserDownloadButton(card.querySelector(".btn-browser-download"));
    updateLyricButton(card.querySelector(".btn-lyric"));
    updateCoverButton(card.querySelector(".btn-cover"));
  });
}

function withSaveLocalParam(url) {
  const target = new URL(String(url || ""), window.location.href);
  target.searchParams.set("save_local", "1");
  return target.toString();
}

async function requestLocalDownload(url) {
  const response = await fetch(withSaveLocalParam(url), {
    method: "POST",
    headers: {
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
    },
  });
  const data = await response.json().catch(() => null);
  if (handleLocalDownloadAuthResponse(response, data)) {
    throw new Error((data && data.error) || "请先登录后再保存到本地目录");
  }
  if (!response.ok || !data || data.error) {
    throw new Error((data && data.error) || "保存失败");
  }
  return data;
}

async function handleLyricLocalSave(link) {
  if (!link) return false;
  link.style.pointerEvents = "none";
  link.style.opacity = "0.6";
  try {
    const result = await requestLocalDownload(link.href);
    showToast(
      "歌词已保存",
      result.path || result.filename || "已保存到本地目录",
      "success",
      downloadNoticeDuration(),
    );
    return true;
  } catch (error) {
    showToast(
      "歌词保存失败",
      error.message || "请稍后重试",
      "error",
      downloadNoticeDuration(),
    );
    return false;
  } finally {
    link.style.pointerEvents = "";
    link.style.opacity = "";
  }
}

function formatBatchSongLabel(song) {
  const name = song && song.name ? song.name : "Unknown";
  const artist = song && song.artist ? song.artist : "Unknown";
  return `${name} - ${artist}`;
}

function buildBatchFailureMessage(failures, title) {
  if (!failures || failures.length === 0) {
    return "";
  }

  let message = `\n\n${title} ${failures.length} 首：`;
  failures.forEach((item, index) => {
    const reason = item.reason ? `：${item.reason}` : "";
    message += `\n${index + 1}. ${formatBatchSongLabel(item.song)}${reason}`;
  });
  return message;
}

function downloadNoticeDuration() {
  const seconds = Number(webSettings.downloadTipDuration);
  return (Number.isFinite(seconds) && seconds > 0
    ? Math.min(seconds, 60)
    : DEFAULT_DOWNLOAD_TIP_DURATION) * 1000;
}

const TOAST_DURATION_MS = 3000;

function showToast(title, message = "", type = "info", duration = TOAST_DURATION_MS) {
  let container = document.getElementById("app-toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "app-toast-container";
    container.className = "app-toast-container";
    document.body.appendChild(container);
  }

  const toast = document.createElement("div");
  toast.className = `app-toast app-toast-${type}`;
  toast.innerHTML = [
    '<button type="button" class="app-toast-close" aria-label="关闭提示">&times;</button>',
    `<div class="app-toast-title">${escapeHTML(title)}</div>`,
    message
      ? `<div class="app-toast-message">${escapeHTML(message)}</div>`
      : "",
  ].join("");
  container.appendChild(toast);

  const close = (immediate = false) => {
    if (!toast.isConnected) return;
    if (immediate) {
      toast.remove();
      return;
    }
    toast.classList.add("app-toast-hide");
    window.setTimeout(() => toast.remove(), 220);
  };
  toast.querySelector(".app-toast-close")?.addEventListener("click", () => close());
  const ttl = Math.min(duration > 0 ? duration : TOAST_DURATION_MS, TOAST_DURATION_MS);
  const timer = window.setTimeout(close, ttl);
  toast.addEventListener("mouseenter", () => window.clearTimeout(timer));
  toast.addEventListener("mouseleave", () => window.setTimeout(close, 1000));
  return close;
}

function inferExtFromContentType(contentType) {
  const raw = String(contentType || "")
    .toLowerCase()
    .split(";")[0]
    .trim();
  switch (raw) {
    case "audio/flac":
    case "audio/x-flac":
      return "flac";
    case "audio/ogg":
    case "application/ogg":
      return "ogg";
    case "audio/mp4":
    case "audio/x-m4a":
    case "audio/aac":
    case "audio/aacp":
      return "m4a";
    case "audio/x-ms-wma":
    case "audio/wma":
      return "wma";
    default:
      return "mp3";
  }
}

function getDownloadFilenameFromResponse(response, song) {
  const disposition = response.headers.get("Content-Disposition") || "";
  const encodedMatch = disposition.match(/filename\*\s*=\s*utf-8''([^;]+)/i);
  if (encodedMatch && encodedMatch[1]) {
    try {
      return decodeURIComponent(encodedMatch[1].trim().replace(/^"|"$/g, ""));
    } catch (_) {}
  }

  const plainMatch =
    disposition.match(/filename\s*=\s*"([^"]+)"/i) ||
    disposition.match(/filename\s*=\s*([^;]+)/i);
  if (plainMatch && plainMatch[1]) {
    return plainMatch[1].trim().replace(/^"|"$/g, "");
  }

  return `${formatBatchSongLabel(song)}.${inferExtFromContentType(response.headers.get("Content-Type"))}`;
}

async function requestBrowserDownload(song) {
  const url = String(song?.url || "").trim();
  if (!url) {
    throw new Error("下载地址为空");
  }

  let frame = document.getElementById("browser-download-frame");
  if (!frame) {
    frame = document.createElement("iframe");
    frame.id = "browser-download-frame";
    frame.name = "browser-download-frame";
    frame.style.display = "none";
    document.body.appendChild(frame);
  }

  const link = document.createElement("a");

  link.href = url;
  link.target = frame.name;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  await new Promise((resolve) => window.setTimeout(resolve, 250));

  return {
    triggered: true,
    warning: "",
  };
}

async function handleDownloadClick(link) {
  if (!link) return false;
  link.style.pointerEvents = "none";
  link.style.opacity = "0.6";
  try {
    const result = await enqueueDownloadURLs([link.href]);
    showToast("下载队列", result.added ? "已加入等待队列，可在右侧“下载管理”查看。" : "此歌曲已在等待或下载中。", "success", downloadNoticeDuration());
    return true;
  } catch (error) {
    showToast("加入队列失败", error.message, "error", downloadNoticeDuration());
    return false;
  } finally {
    link.style.pointerEvents = "";
    link.style.opacity = "";
  }
}

let navigationAbortController = null;
let pageNavigationEventsBound = false;
let songSortMode = "default";
let songSortDirection = "desc";

function isAppRoute(pathname) {
  return pathname === API_ROOT || pathname.startsWith(`${API_ROOT}/`);
}

let activeSearchType = null;

function saveSelectedSources(type, root = document) {
  if (!type || !window.SourceSelection) return;
  try {
    window.SourceSelection.save(type, root.querySelectorAll(".source-checkbox"), window.localStorage);
  } catch (error) {
    showToast("搜索源记忆失败", "浏览器本地存储不可用，刷新页面后选择可能不会保留。", "error");
  }
}

function bindSourceSelectorButtons(root = document) {
  const checkboxes = root.querySelectorAll(".source-checkbox");
  checkboxes.forEach((checkbox) => {
    if (checkbox.dataset.sourceMemoryBound === "1") return;
    checkbox.dataset.sourceMemoryBound = "1";
    checkbox.addEventListener("change", () => saveSelectedSources(activeSearchType, root));
  });

  const btnAll = document.getElementById("btn-all");
  if (btnAll) {
    btnAll.onclick = () => {
      checkboxes.forEach((cb) => {
        if (!cb.disabled) cb.checked = true;
      });
      saveSelectedSources(activeSearchType, root);
    };
  }

  const btnNone = document.getElementById("btn-none");
  if (btnNone) {
    btnNone.onclick = () => {
      checkboxes.forEach((cb) => {
        if (!cb.disabled) cb.checked = false;
      });
      saveSelectedSources(activeSearchType, root);
    };
  }
}

function isMobileSourceSelectorViewport() {
  try {
    return window.matchMedia("(max-width: 720px)").matches;
  } catch (_) {
    return (window.innerWidth || 0) <= 720;
  }
}

function applySourceSelectorCollapsed(selector, collapsed) {
  if (!selector) return;
  selector.classList.toggle("is-collapsed", !!collapsed);
  const btn = selector.querySelector(".source-collapse-btn");
  if (btn) btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
}

function toggleSourceSelector(force) {
  const selector = document.getElementById("source-selector");
  if (!selector) return;
  const collapsed =
    typeof force === "boolean"
      ? force
      : !selector.classList.contains("is-collapsed");
  applySourceSelectorCollapsed(selector, collapsed);
  try {
    sessionStorage.setItem("sourceSelectorCollapsed", collapsed ? "1" : "0");
  } catch (_) {}
}

function initSourceSelectorCollapse(root = document) {
  const scope =
    root && typeof root.querySelector === "function" ? root : document;
  const selector = scope.querySelector("#source-selector");
  if (!selector) return;
  if (selector.dataset.collapseInit === "1") return;
  selector.dataset.collapseInit = "1";

  const isMobile = isMobileSourceSelectorViewport();
  let collapsed;
  try {
    const stored = sessionStorage.getItem("sourceSelectorCollapsed");
    if (stored === "1" || stored === "0") {
      collapsed = stored === "1";
    }
  } catch (_) {}
  if (typeof collapsed !== "boolean") {
    collapsed = isMobile;
  }
  applySourceSelectorCollapsed(selector, collapsed);
}

let searchShortcutBound = false;
function ensureSearchFocusShortcut() {
  if (searchShortcutBound) return;
  searchShortcutBound = true;
  document.addEventListener("keydown", (event) => {
    if (
      event.key !== "/" ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      isEditableElement(event.target)
    ) {
      return;
    }
    const openModal = document.querySelector(
      '.modal-overlay.is-open, .modal-overlay[style*="display: flex"], .modal-overlay[style*="display:flex"], #vg-modal.active',
    );
    if (openModal) return;
    const input = document.getElementById("search-keyword");
    if (!input) return;
    event.preventDefault();
    input.focus();
    input.select();
  });
}

function spawnBrandNotes(anchor) {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  const rect = anchor.getBoundingClientRect();
  const glyphs = ["♪", "♫", "♬"];
  const offsets = [
    { x: -24, dx: "-18px", dy: "-38px", rot: "-18deg" },
    { x: 0, dx: "4px", dy: "-46px", rot: "10deg" },
    { x: 24, dx: "22px", dy: "-34px", rot: "20deg" },
  ];
  offsets.forEach((cfg, idx) => {
    const el = document.createElement("span");
    el.className = "brand-floating-note";
    el.textContent = glyphs[idx % glyphs.length];
    el.style.left = `${rect.left + rect.width / 2 + cfg.x}px`;
    el.style.top = `${rect.top + 6}px`;
    el.style.setProperty("--note-dx", cfg.dx);
    el.style.setProperty("--note-dy", cfg.dy);
    el.style.setProperty("--note-rot", cfg.rot);
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 820);
  });
}

function bindBrandTitleInteraction(root = document) {
  const scope = root && typeof root.querySelectorAll === "function" ? root : document;
  scope.querySelectorAll(".brand-title-link").forEach((link) => {
    if (link.dataset.brandBound === "1") return;
    link.dataset.brandBound = "1";
    link.addEventListener("click", () => {
      link.classList.remove("is-bouncing");
      void link.offsetWidth;
      link.classList.add("is-bouncing");
      spawnBrandNotes(link);
      window.setTimeout(() => link.classList.remove("is-bouncing"), 560);
    });
  });
}

function bindSearchForm(root = document) {
  bindBrandTitleInteraction(root);
  ensureSearchFocusShortcut();
  const searchForm = root.querySelector("#search-form");
  if (!searchForm) return;

  searchForm.onsubmit = async (event) => {
    event.preventDefault();
    if (searchForm.dataset.loading === "1") return;

    const submitButton = searchForm.querySelector(".search-btn");
    const submitIcon = submitButton?.querySelector("i");
    searchForm.dataset.loading = "1";
    searchForm.setAttribute("aria-busy", "true");
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.title = "搜索中";
    }
    if (submitIcon) {
      submitIcon.className = "fa-solid fa-spinner fa-spin";
    }

    const pageInput = searchForm.querySelector('input[name="page"]');
    if (pageInput) {
      pageInput.value = "1";
    }

    const targetURL = new URL(searchForm.action, window.location.href);
    const params = new URLSearchParams();
    new FormData(searchForm).forEach((value, key) => {
      params.append(key, String(value));
    });
    targetURL.search = params.toString();

    try {
      await navigateTo(targetURL.toString(), { scrollToResults: true });
    } finally {
      if (searchForm.isConnected) {
        delete searchForm.dataset.loading;
        searchForm.removeAttribute("aria-busy");
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.title = "搜索";
        }
        if (submitIcon) {
          submitIcon.className = "fa-solid fa-magnifying-glass";
        }
      }
    }
  };
}

function bindSongCardCovers(root = document) {
  const cards = root.querySelectorAll(".song-card");
  cards.forEach((card) => {
    if (songActionFoldMedia.matches) {
      ensureSongActionFold(card);
    }
    queueInspectSong(card);

    const coverWrap = card.querySelector(".cover-wrapper");
    if (!coverWrap) return;

    coverWrap.style.cursor = "pointer";
    coverWrap.title = "点击生成视频";
    coverWrap.onclick = (e) => {
      e.stopPropagation();
      if (window.VideoGen) {
        const img = coverWrap.querySelector("img");
        const currentCover = img ? img.src : card.dataset.cover || "";

        window.VideoGen.open({
          id: card.dataset.id,
          source: card.dataset.source,
          name: card.dataset.name,
          artist: card.dataset.artist,
          album: card.dataset.album || "",
          cover: currentCover,
          duration: parseInt(card.dataset.duration) || 0,
          extra: card.dataset.extra || "",
        });
      } else {
        console.error("VideoGen library not loaded.");
        alert("视频生成组件加载失败，请刷新页面重试");
      }
    };
  });
}

const songActionFoldMedia = window.matchMedia("(max-width: 768px)");
const refreshSongActionFolds = () => {
  if (!songActionFoldMedia.matches) return;
  document.querySelectorAll(".song-card").forEach(ensureSongActionFold);
};
if (typeof songActionFoldMedia.addEventListener === "function") {
  songActionFoldMedia.addEventListener("change", refreshSongActionFolds);
} else {
  songActionFoldMedia.addListener(refreshSongActionFolds);
}

function ensureSongActionFold(card) {
  const actions = card?.querySelector(".actions");
  if (!actions) return;

  let moreActions = actions.querySelector(".mobile-more-actions");
  if (!moreActions) {
    moreActions = document.createElement("div");
    moreActions.className = "mobile-more-actions";
    actions.appendChild(moreActions);
  }

  Array.from(actions.children).forEach((action) => {
    if (
      action.classList.contains("btn-dl") &&
      !action.classList.contains("btn-primary-download")
    ) {
      moreActions.appendChild(action);
    }
  });

  let toggle = actions.querySelector(".mobile-more-toggle");
  if (!toggle) {
    toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "btn-circle mobile-more-toggle";
    toggle.title = "更多下载操作";
    toggle.setAttribute("aria-label", "更多下载操作");
    toggle.setAttribute("aria-expanded", "false");
    toggle.innerHTML =
      '<i class="fa-solid fa-ellipsis" aria-hidden="true"></i>';
    toggle.addEventListener("click", (event) => {
      event.stopPropagation();
      const expanded = !moreActions.classList.contains("is-open");
      moreActions.classList.toggle("is-open", expanded);
      toggle.setAttribute("aria-expanded", String(expanded));
      toggle.classList.toggle("is-open", expanded);
    });
    actions.appendChild(toggle);
  }

  const hasDownloadActions = Boolean(
    moreActions.querySelector(".btn-dl"),
  );
  toggle.hidden = !hasDownloadActions;
  if (!hasDownloadActions) {
    moreActions.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.classList.remove("is-open");
  }
}

// === 本地音乐匹配缓存 ===
function setSongActionMenuState(button, open) {
  const container = button?.closest(".action-more");
  const menu = container?.querySelector(".action-more-menu");
  if (!button || !menu) return;

  menu.hidden = !open;
  button.setAttribute("aria-expanded", String(open));
  button.classList.toggle("is-open", open);
  button.closest(".song-card")?.classList.toggle("menu-open", open);
}

function closeSongActionMenus(exceptButton = null) {
  document.querySelectorAll(".action-more-toggle").forEach((button) => {
    if (button !== exceptButton) setSongActionMenuState(button, false);
  });
}

function toggleSongActionMenu(button, event) {
  event?.preventDefault();
  event?.stopPropagation();
  if (!button) return;

  const shouldOpen =
    button.getAttribute("aria-expanded") !== "true" ||
    Boolean(button.closest(".action-more")?.querySelector(".action-more-menu")?.hidden);
  closeSongActionMenus(button);
  setSongActionMenuState(button, shouldOpen);
}

let localMusicMatchCache = {};
let batchMatchTimer = null;
let autoCachePending = {}; // 防止重复缓存请求
// This state is used by the DOM bootstrap below, so initialize it before any
// page lifecycle callback can access it.
let currentPlayingId = null;
window.currentPlayingId = null;

function isAutoCacheOnPlayEnabled() {
  return webSettings.autoCacheOnPlay === true;
}

function scheduleAutoCache(audio) {
  if (!isAutoCacheOnPlayEnabled()) return;
  const src = audio.source || "";
  if (src === "local" || src === "local-file") return;
  const key = audio.custom_id || audio.name || "";
  if (!key || autoCachePending[key] || localMusicMatchCache[audio.custom_id])
    return;

  autoCachePending[key] = true;
  setTimeout(() => autoCacheTrack(audio, key), 2000);
}

function scheduleAutoCacheMatch(audio, key, attempt = 0) {
  const delays = [1500, 3500, 6500];
  const delay = delays[attempt];
  if (!audio.custom_id || delay === undefined) {
    delete autoCachePending[key];
    return;
  }

  setTimeout(async () => {
    await batchMatchLocalMusic();
    if (localMusicMatchCache[audio.custom_id]) {
      delete autoCachePending[key];
      return;
    }
    scheduleAutoCacheMatch(audio, key, attempt + 1);
  }, delay);
}

async function autoCacheTrack(
  audio,
  key = audio.custom_id || audio.name || "",
) {
  if (
    !isAutoCacheOnPlayEnabled() ||
    !key ||
    localMusicMatchCache[audio.custom_id]
  ) {
    delete autoCachePending[key];
    return;
  }

  try {
    const resp = await fetch(API_ROOT + "/local_music/auto_cache", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify({
        id: audio.custom_id || "",
        source: audio.source || "",
        name: audio.name || "",
        artist: audio.artist || "",
        album: audio.album || "",
        cover: audio.cover || "",
        extra: audio.extra || {},
      }),
    });
    if (!resp.ok) return;
    const data = await resp.json();
    if (data.status === "started" || data.status === "in_progress") {
      scheduleAutoCacheMatch(audio, key);
      return;
    }
  } catch (_) {}
  delete autoCachePending[key];
}

function scheduleBatchLocalMusicMatch() {
  // 只对搜索结果页做匹配（本地音乐页不需要）
  if (isLocalMusicPageActive()) return;
  if (batchMatchTimer) clearTimeout(batchMatchTimer);
  batchMatchTimer = setTimeout(batchMatchLocalMusic, 300);
}

async function batchMatchLocalMusic() {
  const cards = Array.from(document.querySelectorAll(".song-card"));
  const onlineCards = cards.filter((card) => {
    const src = card.dataset.source || "";
    return src !== "local" && src !== "local-file";
  });
  if (onlineCards.length === 0) return;

  const queries = onlineCards.map((card) => ({
    name: card.dataset.name || "",
    artist: card.dataset.artist || "",
  }));

  try {
    const resp = await fetch(API_ROOT + "/local_music/batch_match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(queries),
    });
    if (!resp.ok) return;
    const data = await resp.json();
    if (!data.matches || data.matches.length === 0) return;

    for (const m of data.matches) {
      const card = onlineCards[m.qi];
      if (!card) continue;
      // 缓存匹配结果（key = 歌曲id）
      localMusicMatchCache[card.dataset.id] = m;
      // 添加 "本地已有" 标签
      addLocalMatchBadge(card, m);
    }
  } catch (_) {
    // 静默失败
  }
}

function addLocalMatchBadge(card, match) {
  // 避免重复添加
  if (card.querySelector(".tag-local-match")) return;
  const tagsEl = card.querySelector(".tags");
  if (!tagsEl) return;
  const badge = document.createElement("span");
  badge.className = "tag tag-local-match";
  badge.title = `本地已有: ${match.ext || "音频"} (${formatSizeBytes(match.size || 0)})，播放将优先使用本地文件`;
  badge.textContent = "本地已有";
  badge.style.cssText = "background:#e3f2fd;color:#3182ce;cursor:default;";
  // 插入到 source tag 后面
  const srcTag = tagsEl.querySelector(".tag-src");
  if (srcTag && srcTag.nextSibling) {
    tagsEl.insertBefore(badge, srcTag.nextSibling);
  } else {
    tagsEl.appendChild(badge);
  }
}

function formatSizeBytes(bytes) {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return bytes + "B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + "KB";
  return (bytes / 1048576).toFixed(1) + "MB";
}

function initializePageContent(root = document) {
  resetAutoSwitchInvalidState();
  bindSourceSelectorButtons(root);
  initSourceSelectorCollapse(root);
  applyStoredLazySourceOrder(root);
  bindSearchForm(root);
  bindSongSortControls(root);
  bindSongListTools(root);

  const initialTypeEl = root.querySelector('input[name="type"]:checked');
  if (initialTypeEl) {
    toggleSearchType(initialTypeEl.value);
  }

  refreshDownloadLinks(root);
  bindSongCardCovers(root);
  updateBatchToolbar();
  highlightCard(currentPlayingId);
  syncAllPlayButtons();
  syncMediaSession();
  initializeLocalMusicPage(root);
  scheduleBatchLocalMusicMatch();
  syncTVFocusableElements(root);
  scheduleTVInitialFocus();
}

function setSongListToolsOpen(tools, isOpen) {
  if (!tools) return;
  const trigger = tools.querySelector(".song-list-tools-trigger");
  const popover = tools.querySelector(".song-list-tools-popover");
  if (!trigger || !popover) return;
  popover.hidden = !isOpen;
  trigger.setAttribute("aria-expanded", isOpen ? "true" : "false");
}

function closeSongListTools() {
  document.querySelectorAll(".song-list-tools").forEach((tools) => {
    setSongListToolsOpen(tools, false);
  });
}

function toggleSongListTools(event) {
  event?.stopPropagation();
  const tools = event?.currentTarget?.closest(".song-list-tools");
  if (!tools) return;
  const popover = tools.querySelector(".song-list-tools-popover");
  const isOpen = popover ? !popover.hidden : false;
  closeSongListTools();
  setSongListToolsOpen(tools, !isOpen);
}

function bindSongListTools(root = document) {
  const scope = root && typeof root.querySelectorAll === "function" ? root : document;
  scope.querySelectorAll(".song-list-tools").forEach((tools) => {
    if (tools.dataset.bound === "1") return;
    tools.dataset.bound = "1";
    setSongListToolsOpen(tools, false);
  });
}

function shouldHandleInternalNavigation(link, event) {
  if (!link || event.defaultPrevented) return false;
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return false;
  }
  if (link.hasAttribute("download")) return false;

  const hrefAttr = String(link.getAttribute("href") || "").trim();
  if (
    !hrefAttr ||
    hrefAttr.startsWith("#") ||
    hrefAttr.startsWith("javascript:") ||
    hrefAttr.startsWith("mailto:") ||
    hrefAttr.startsWith("tel:")
  ) {
    return false;
  }

  const targetAttr = String(link.getAttribute("target") || "")
    .trim()
    .toLowerCase();
  if (targetAttr && targetAttr !== "_self") {
    return false;
  }

  if (
    link.classList.contains("btn-download") ||
    link.classList.contains("btn-lyric") ||
    link.classList.contains("btn-cover")
  ) {
    return false;
  }

  let targetURL;
  try {
    targetURL = new URL(hrefAttr, window.location.href);
  } catch (_) {
    return false;
  }

  return (
    targetURL.origin === window.location.origin &&
    isAppRoute(targetURL.pathname)
  );
}

function syncRightToolbar(nextDoc, currentContainer) {
  const currentToolbar = document.querySelector(".right-toolbar");
  const nextToolbar = nextDoc.querySelector(".right-toolbar");

  if (!nextToolbar) {
    if (currentToolbar) currentToolbar.remove();
    return;
  }

  // 分页区由服务端按当前结果页生成，Ajax 导航时必须整体替换，避免保留上一页的按钮状态。
  if (currentToolbar) {
    currentToolbar.replaceWith(nextToolbar.cloneNode(true));
  } else if (currentContainer) {
    currentContainer.before(nextToolbar.cloneNode(true));
  }
  initializeRightToolbar();
  bindAuthFloat();
  refreshAuthFloat();
  // 工具栏被整体替换后，重新补上「侧栏显示文字」的标签与主题按钮状态。
  if (typeof syncToolbarLabels === "function") {
    syncToolbarLabels(!!webSettings.showToolbarLabels);
  }
  if (typeof syncThemeQuickToggle === "function") {
    syncThemeQuickToggle();
  }
}

const RIGHT_TOOLBAR_STORAGE_KEY = "musicdl:rightToolbar";
const rightToolbarMobileMedia = window.matchMedia("(max-width: 768px)");

function readRightToolbarPreference() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(RIGHT_TOOLBAR_STORAGE_KEY) || "null",
    );
    return saved && typeof saved === "object" ? saved : {};
  } catch (_) {
    return {};
  }
}

function persistRightToolbarPreference(toolbar, patch = {}) {
  const previous = readRightToolbarPreference();
  const next = {
    ...previous,
    collapsed: toolbar.classList.contains("is-collapsed"),
    top: Number.parseFloat(toolbar.style.getPropertyValue("--rt-mobile-top")) || null,
    ...patch,
  };
  try {
    localStorage.setItem(RIGHT_TOOLBAR_STORAGE_KEY, JSON.stringify(next));
  } catch (_) {}
}

function setRightToolbarCollapsed(toolbar, collapsed) {
  if (!toolbar) return;
  toolbar.classList.toggle("is-collapsed", Boolean(collapsed));
  const toggle = toolbar.querySelector(".right-toolbar-toggle");
  if (!toggle) return;
  toggle.setAttribute("aria-expanded", String(!collapsed));
  const label = collapsed
    ? "展开侧边工具栏（可拖动调整位置）"
    : "折叠侧边工具栏（可拖动调整位置）";
  toggle.title = label;
  toggle.setAttribute("aria-label", label);
  const icon = toggle.querySelector("i");
  if (icon) {
    icon.classList.toggle("fa-chevron-left", Boolean(collapsed));
    icon.classList.toggle("fa-chevron-right", !collapsed);
  }
}

function clampRightToolbarTop(value) {
  const min = 84;
  const max = Math.max(min, window.innerHeight - 84);
  return Math.min(max, Math.max(min, Number(value) || window.innerHeight / 2));
}

function initializeRightToolbar() {
  const toolbar = document.querySelector(".right-toolbar");
  const toggle = toolbar?.querySelector(".right-toolbar-toggle");
  if (!toolbar || !toggle) return;

  const saved = readRightToolbarPreference();
  if (Number.isFinite(Number(saved.top))) {
    toolbar.style.setProperty(
      "--rt-mobile-top",
      String(clampRightToolbarTop(saved.top)) + "px",
    );
  }
  const collapsed = rightToolbarMobileMedia.matches
    ? typeof saved.collapsed === "boolean"
      ? saved.collapsed
      : true
    : false;
  setRightToolbarCollapsed(toolbar, collapsed);
  if (toggle.dataset.toolbarBound === "1") return;
  toggle.dataset.toolbarBound = "1";

  let drag = null;
  let suppressToggleClickUntil = 0;
  toggle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const rect = toolbar.getBoundingClientRect();
    drag = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startedTop: rect.top + rect.height / 2,
      moved: false,
    };
    toggle.setPointerCapture?.(event.pointerId);
    event.stopPropagation();
  });

  toggle.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const delta = event.clientY - drag.startY;
    if (!drag.moved && Math.abs(delta) < 5) return;
    drag.moved = true;
    event.preventDefault();
    toolbar.classList.add("is-dragging");
    toolbar.style.setProperty(
      "--rt-mobile-top",
      String(clampRightToolbarTop(drag.startedTop + delta)) + "px",
    );
  });

  const finishDrag = (event, cancelled = false) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const wasMoved = drag.moved;
    drag = null;
    toolbar.classList.remove("is-dragging");
    if (toggle.hasPointerCapture?.(event.pointerId)) {
      toggle.releasePointerCapture(event.pointerId);
    }
    if (!cancelled && wasMoved) {
      // Do not change layout during pointerup. On touch devices the browser can
      // retarget the compatibility click after the toolbar recenters, which
      // makes a collapse gesture activate whichever page button moves under it.
      suppressToggleClickUntil = performance.now() + 500;
    }
    persistRightToolbarPreference(toolbar);
  };

  toggle.addEventListener("pointerup", (event) => finishDrag(event));
  toggle.addEventListener("pointercancel", (event) =>
    finishDrag(event, true),
  );
  toggle.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (performance.now() < suppressToggleClickUntil) return;
    setRightToolbarCollapsed(
      toolbar,
      !toolbar.classList.contains("is-collapsed"),
    );
    persistRightToolbarPreference(toolbar);
  });
}

const handleRightToolbarViewportChange = () => {
  const toolbar = document.querySelector(".right-toolbar");
  if (!toolbar) return;
  if (!rightToolbarMobileMedia.matches) {
    setRightToolbarCollapsed(toolbar, false);
    return;
  }
  const saved = readRightToolbarPreference();
  setRightToolbarCollapsed(toolbar, saved.collapsed !== false);
};

if (typeof rightToolbarMobileMedia.addEventListener === "function") {
  rightToolbarMobileMedia.addEventListener(
    "change",
    handleRightToolbarViewportChange,
  );
} else {
  rightToolbarMobileMedia.addListener(handleRightToolbarViewportChange);
}

// 结果区顶部至少要有这么多像素可见，才认为用户已经能看到搜索结果。
const MIN_VISIBLE_RESULTS_PX = 120;

// 小屏（安卓 WebView）首屏几乎被搜索框与搜索源面板占满，搜索后若仍停在页面
// 顶部，结果列表会落在首屏之外，用户会误以为"搜索为空"。这里把结果区（无结果
// 时为空状态提示）滚到视口顶部。结果区已有足够高度可见时不滚动，避免桌面端
// 无谓跳动。只在搜索提交时调用，分页/播放列表等内部导航保持原行为。
function scrollToSearchResults() {
  const target =
    document.querySelector(".list-header") ||
    document.querySelector(".no-results");
  if (!target) {
    return;
  }

  const rect = target.getBoundingClientRect();
  if (rect.top >= 0 && window.innerHeight - rect.top >= MIN_VISIBLE_RESULTS_PX) {
    return;
  }

  window.scrollTo({
    top: Math.max(rect.top + window.scrollY - 12, 0),
    behavior: "auto",
  });
}

function navigateBack() {
  if (window.history.length > 1) {
    window.history.back();
    return;
  }
  void navigateTo(API_ROOT + "/");
}

let navProgressTimer = null;
function startNavProgress() {
  const bar = document.getElementById("nav-progress-bar");
  if (!bar) return;
  if (navProgressTimer) {
    clearTimeout(navProgressTimer);
    navProgressTimer = null;
  }
  bar.classList.remove("is-done");
  void bar.offsetWidth;
  bar.classList.add("is-active");
}
function finishNavProgress() {
  const bar = document.getElementById("nav-progress-bar");
  if (!bar) return;
  bar.classList.remove("is-active");
  bar.classList.add("is-done");
  navProgressTimer = setTimeout(() => {
    bar.classList.remove("is-done");
    navProgressTimer = null;
  }, 360);
}

async function navigateTo(url, options = {}) {
  let targetURL;
  try {
    targetURL = new URL(url, window.location.href);
  } catch (_) {
    return false;
  }

  if (
    targetURL.origin !== window.location.origin ||
    !isAppRoute(targetURL.pathname)
  ) {
    window.location.href = targetURL.toString();
    return false;
  }

  if (navigationAbortController) {
    navigationAbortController.abort();
  }

  const controller = new AbortController();
  navigationAbortController = controller;
  startNavProgress();

  try {
    const response = await fetch(targetURL.toString(), {
      headers: {
        "X-Requested-With": "XMLHttpRequest",
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();
    const parser = new DOMParser();
    const nextDoc = parser.parseFromString(html, "text/html");
    const nextContainer = nextDoc.querySelector(".container");
    const currentContainer = document.querySelector(".container");

    if (!nextContainer || !currentContainer) {
      throw new Error("missing container");
    }

    cancelPendingSongInspections();
    currentContainer.innerHTML = nextContainer.innerHTML;
    syncRightToolbar(nextDoc, currentContainer);
    defaultDocumentTitle = nextDoc.title || defaultDocumentTitle;
    document.title = defaultDocumentTitle;

    const renderedPage = nextContainer.querySelector(".page-summary");
    const renderedPageMatch = renderedPage
      ? renderedPage.textContent.match(/(\d+)\s*\/\s*(\d+)/)
      : null;
    if (renderedPageMatch && targetURL.searchParams.has("page")) {
      targetURL.searchParams.set("page", renderedPageMatch[1]);
    }

    const historyMode = options.historyMode || "push";
    if (historyMode === "replace") {
      window.history.replaceState(null, "", targetURL.toString());
    } else if (historyMode !== "none") {
      if (targetURL.toString() === window.location.href) {
        window.history.replaceState(null, "", targetURL.toString());
      } else {
        window.history.pushState(null, "", targetURL.toString());
      }
    }

    initializePageContent(currentContainer);
    updateFloatPageNav();

    if (options.scrollToResults) {
      scrollToSearchResults();
    } else if (options.scroll !== false) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }

    return true;
  } catch (error) {
    if (error && error.name === "AbortError") {
      return false;
    }
    // WebView 可能不把 console 输出到 logcat，SPA 回退时把错误经桥接回传，
    // 便于在壳层日志里定位是哪一步在安卓端失败。
    try {
      if (globalThis.callback && typeof globalThis.callback.musicDlAppState === "function") {
        globalThis.callback.musicDlAppState(
          "spa_error:" + (error && error.message ? error.message : String(error))
        );
      }
    } catch (_) {}
    window.location.href = targetURL.toString();
    return false;
  } finally {
    if (navigationAbortController === controller) {
      navigationAbortController = null;
      finishNavProgress();
    }
  }
}

function refreshCurrentPageContent(options = {}) {
  if (isLocalMusicPageActive()) {
    return loadLocalMusicPage(getCurrentLocalMusicPage(), {
      force: true,
      updateHistory: false,
      scroll: options.scroll,
    });
  }
  return navigateTo(window.location.href, {
    historyMode: "replace",
    scroll: false,
    ...options,
  });
}

function isEditableElement(element) {
  if (!(element instanceof Element)) return false;
  if (element.isContentEditable) return true;
  return !!element.closest(
    '[contenteditable=""], [contenteditable="true"], input, textarea, select',
  );
}

function hasVisibleModalOverlay() {
  if (document.querySelector("dialog[open]")) return true;
  return Array.from(document.querySelectorAll(".modal-overlay")).some(
    (overlay) => {
      return window.getComputedStyle(overlay).display !== "none";
    },
  );
}

function getActivePaginationState() {
  const paginationBar = Array.from(
    document.querySelectorAll(
      ".pagination-bar[data-current-page][data-total-pages]",
    ),
  ).find((bar) => bar.offsetParent !== null);
  if (!paginationBar) return null;

  const currentPage = parsePositiveInt(paginationBar.dataset.currentPage, 1);
  const totalPages = parsePositiveInt(paginationBar.dataset.totalPages, 1);
  if (totalPages <= 1) return null;

  return { currentPage, totalPages };
}

function handlePaginationShortcut(event) {
  if (event.defaultPrevented || event.isComposing) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (
    isEditableElement(event.target) ||
    isEditableElement(document.activeElement)
  )
    return;
  if (hasVisibleModalOverlay()) return;

  let delta = 0;
  if (event.key === "PageUp") {
    delta = -1;
  } else if (event.key === "PageDown") {
    delta = 1;
  }
  if (delta === 0) return;

  const state = getActivePaginationState();
  if (!state) return;

  const nextPage = state.currentPage + delta;
  if (nextPage < 1 || nextPage > state.totalPages) return;

  event.preventDefault();
  goToPage(nextPage);
}

function togglePlayback() {
  if (typeof ap === "undefined" || !ap || !ap.audio) return;
  if (!ap.list || !Array.isArray(ap.list.audios) || ap.list.audios.length === 0)
    return;
  if (ap.audio.paused) {
    ap.play();
  } else {
    ap.pause();
  }
}

function handlePlaybackShortcut(event) {
  if (event.defaultPrevented || event.isComposing) return;
  if (
    isEditableElement(event.target) ||
    isEditableElement(document.activeElement)
  )
    return;
  if (hasVisibleModalOverlay()) return;
  if (
    typeof ap === "undefined" ||
    !ap ||
    !ap.list ||
    !ap.list.audios ||
    ap.list.audios.length === 0
  )
    return;

  const binding = shortcutBindingFromKeyboardEvent(event);
  if (!binding) return;
  const actions = [
    [webSettings.shortcutPlayPause, togglePlayback],
    [webSettings.shortcutPrevious, () => switchTrackByOffset(-1)],
    [webSettings.shortcutNext, () => switchTrackByOffset(1)],
    [webSettings.shortcutSeekBack, () => adjustCurrentTrackPosition(-10)],
    [webSettings.shortcutSeekForward, () => adjustCurrentTrackPosition(10)],
  ];
  const action = actions.find(
    ([shortcut]) =>
      shortcut && normalizeShortcutBinding(shortcut) === binding,
  );
  if (!action) return;

  event.preventDefault();
  if (event.repeat && action[0] === webSettings.shortcutPlayPause) return;
  action[1]();
}

function bindPageNavigationEvents() {
  if (pageNavigationEventsBound) return;
  pageNavigationEventsBound = true;

  document.addEventListener("click", async function (event) {
    const link = event.target.closest(".btn-download");
    if (!link) return;
    event.preventDefault();
    await handleDownloadClick(link);
  });

  document.addEventListener("click", async function (event) {
    const link = event.target.closest(".btn-lyric");
    if (!link || !webSettings.downloadLyricsToLocal) return;
    event.preventDefault();
    await handleLyricLocalSave(link);
  });

  document.addEventListener("click", function (event) {
    if (!event.target.closest(".song-list-tools")) {
      closeSongListTools();
    }
  });

  document.addEventListener("click", function (event) {
    const menuAction = event.target.closest(
      ".action-more-menu a, .action-more-menu button",
    );
    if (menuAction) {
      window.setTimeout(() => closeSongActionMenus(), 0);
      return;
    }
    if (!event.target.closest(".action-more")) {
      closeSongActionMenus();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    const openButton = document.querySelector(
      '.action-more-toggle[aria-expanded="true"]',
    );
    if (!openButton) return;
    closeSongActionMenus();
    openButton.focus();
  });

  document.addEventListener(
    "click",
    function (event) {
      const link = event.target.closest("a");
      if (!shouldHandleInternalNavigation(link, event)) return;

      event.preventDefault();
      navigateTo(link.href);
    },
    true,
  );

  document.addEventListener("keydown", handlePaginationShortcut);
  document.addEventListener("keydown", handlePlaybackShortcut);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeSongListTools();
  });

  window.addEventListener("popstate", function () {
    navigateTo(window.location.href, {
      historyMode: "none",
      scroll: false,
    });
  });
}

const TV_UI_QUERY_PARAM = "tv";
const TV_FOCUSABLE_ATTRIBUTE = "data-tv-focusable";
const TV_FOCUSABLE_SELECTOR = '[data-tv-focusable="1"]';
const TV_INTERACTIVE_SELECTOR = [
  "a[href]",
  "button",
  "input:not([type='hidden'])",
  "select",
  "textarea",
  "summary",
  "[role='button']",
  "[role='tab']",
  "[role='link']",
  "[onclick]",
  ".type-option",
  ".source-option",
  ".playlist-card",
  ".song-card",
  ".setting-toggle",
  ".setting-link-row",
  ".collection-item",
  ".rt-btn",
  ".rt-page-num",
  ".aplayer-button",
  ".aplayer-list-toggle",
  ".vg-ctrl-icon",
  ".vg-close",
].join(",");

let tvUIEnabled = false;
let tvUIObserver = null;
let tvInitialFocusTimer = 0;
let tvActiveOverlay = null;
let tvRestoreFocusElement = null;
let tvKeyboardActive = false;

function detectTVUIMode() {
  const params = new URLSearchParams(window.location.search);
  const requested = String(params.get(TV_UI_QUERY_PARAM) || "").toLowerCase();
  if (requested === "1" || requested === "true" || requested === "yes") {
    return true;
  }
  if (requested === "0" || requested === "false" || requested === "no") {
    return false;
  }

  const ua = String(navigator.userAgent || "");
  if (
    /Android[ _-]?TV|Google[ _-]?TV|Fire[ _-]?TV|Smart[ _-]?TV|SMART-TV|BRAVIA|AFT[A-Z0-9]+|MiTV|MiBOX|NVIDIA[ _-]?SHIELD|Web0S|webOS\.TV/i.test(
      ua,
    )
  ) {
    return true;
  }

  try {
    return (
      window.matchMedia("(pointer: none)").matches &&
      window.matchMedia("(min-width: 900px)").matches
    );
  } catch (_) {
    return false;
  }
}

function tvElementVisible(element) {
  if (!element || !element.isConnected) return false;
  if (
    element.hidden ||
    element.matches(":disabled, [aria-disabled='true']") ||
    element.closest(
      "[hidden], [inert], [aria-hidden='true'], [aria-disabled='true']",
    )
  ) {
    return false;
  }
  if (
    element.matches(".source-option") &&
    element.querySelector(".source-checkbox:disabled")
  ) {
    return false;
  }

  const style = window.getComputedStyle(element);
  if (
    style.display === "none" ||
    style.visibility === "hidden" ||
    style.visibility === "collapse" ||
    style.pointerEvents === "none" ||
    Number(style.opacity) === 0
  ) {
    return false;
  }

  const rect = element.getBoundingClientRect();
  return rect.width > 1 && rect.height > 1;
}

function syncTVFocusableElements(root = document) {
  if (!tvUIEnabled || !root || typeof root.querySelectorAll !== "function") {
    return;
  }

  const elements = [];
  if (root.nodeType === Node.ELEMENT_NODE && root.matches(TV_INTERACTIVE_SELECTOR)) {
    elements.push(root);
  }
  root.querySelectorAll(TV_INTERACTIVE_SELECTOR).forEach((element) => {
    elements.push(element);
  });

  elements.forEach((element) => {
    if (
      element.matches("input[type='radio'], input[type='checkbox']") &&
      element.closest("label.type-option, label.setting-toggle")
    ) {
      return;
    }

    const forcedFocusTarget = element.matches("[data-settings-tab]");
    if (
      !forcedFocusTarget &&
      element.hasAttribute("tabindex") &&
      Number(element.getAttribute("tabindex")) < 0
    ) {
      return;
    }
    if (!element.hasAttribute("tabindex")) {
      element.tabIndex = 0;
    }
    element.setAttribute(TV_FOCUSABLE_ATTRIBUTE, "1");
  });
}

function visibleTVOverlays() {
  return Array.from(
    document.querySelectorAll(".modal-overlay, .vg-overlay"),
  ).filter(tvElementVisible);
}

function getActiveTVOverlay() {
  const overlays = visibleTVOverlays();
  return overlays.length ? overlays[overlays.length - 1] : null;
}

function getTVFocusCandidates() {
  syncTVFocusableElements(document);
  const overlay = getActiveTVOverlay();
  const scope = overlay || document;
  return Array.from(scope.querySelectorAll(TV_FOCUSABLE_SELECTOR)).filter(
    tvElementVisible,
  );
}

function activeTVFocusElement() {
  const active = document.activeElement;
  if (active && active.matches && active.matches(TV_FOCUSABLE_SELECTOR)) {
    return active;
  }
  if (active && active.closest) {
    return active.closest(TV_FOCUSABLE_SELECTOR);
  }
  return null;
}

function centerOfRect(rect) {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

function overlapLength(aStart, aEnd, bStart, bEnd) {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}

function bestTVFocusCandidate(direction, current, candidates) {
  const currentRect = current.getBoundingClientRect();
  const currentCenter = centerOfRect(currentRect);
  let best = null;
  let bestScore = Number.POSITIVE_INFINITY;

  candidates.forEach((candidate) => {
    if (candidate === current || !tvElementVisible(candidate)) return;
    const rect = candidate.getBoundingClientRect();
    const center = centerOfRect(rect);
    const dx = center.x - currentCenter.x;
    const dy = center.y - currentCenter.y;

    let primary = 0;
    let perpendicular = 0;
    let overlap = 0;
    if (direction === "left") {
      if (dx >= -4) return;
      primary = -dx;
      perpendicular = Math.abs(dy);
      overlap = overlapLength(currentRect.top, currentRect.bottom, rect.top, rect.bottom);
    } else if (direction === "right") {
      if (dx <= 4) return;
      primary = dx;
      perpendicular = Math.abs(dy);
      overlap = overlapLength(currentRect.top, currentRect.bottom, rect.top, rect.bottom);
    } else if (direction === "up") {
      if (dy >= -4) return;
      primary = -dy;
      perpendicular = Math.abs(dx);
      overlap = overlapLength(currentRect.left, currentRect.right, rect.left, rect.right);
    } else if (direction === "down") {
      if (dy <= 4) return;
      primary = dy;
      perpendicular = Math.abs(dx);
      overlap = overlapLength(currentRect.left, currentRect.right, rect.left, rect.right);
    } else {
      return;
    }

    let score = primary + perpendicular * 1.55 - overlap * 0.55;
    if (overlap <= 0) {
      score += 120;
    }
    if (primary < perpendicular * 0.22) {
      score += 240;
    }
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  });

  return best;
}

function scrollTVFocusIntoView(element) {
  if (!element || !tvElementVisible(element)) return;
  const rect = element.getBoundingClientRect();
  const topSafe = 54;
  const bottomSafe = Math.max(180, window.innerHeight - 170);
  if (rect.top >= topSafe && rect.bottom <= bottomSafe) {
    return;
  }
  try {
    element.scrollIntoView({
      block: "center",
      inline: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  } catch (_) {
    element.scrollIntoView();
  }
}

function markTVKeyboardNavigation() {
  tvKeyboardActive = true;
  document.body.classList.add("tv-keyboard-active");
}

function focusTVElement(element) {
  if (!element || !tvElementVisible(element)) return false;
  try {
    element.focus({ preventScroll: true });
  } catch (_) {
    element.focus();
  }
  markTVKeyboardNavigation();
  scrollTVFocusIntoView(element);
  return document.activeElement === element;
}

function navigateTVFocus(direction) {
  if (!tvUIEnabled) return false;
  const candidates = getTVFocusCandidates();
  if (!candidates.length) return false;

  const current = activeTVFocusElement();
  if (!current) {
    focusTVElement(defaultTVFocusTarget(candidates));
    return true;
  }
  const next = bestTVFocusCandidate(direction, current, candidates);
  if (!next) return false;
  return focusTVElement(next);
}

function firstTVFocusMatch(scope, selectors) {
  for (const selector of selectors) {
    const match = scope.querySelector(selector);
    if (match && tvElementVisible(match)) {
      return match;
    }
  }
  return null;
}

function defaultTVFocusTarget(candidates) {
  const overlay = getActiveTVOverlay();
  const preferred = overlay
    ? firstTVFocusMatch(overlay, [
        "[data-tv-autofocus]",
        ".settings-tab.is-active",
        ".modal-close",
        "button",
        "a[href]",
        "input:not([type='hidden'])",
        "select",
      ])
    : firstTVFocusMatch(document, [
        "[data-tv-default-focus]",
        ".type-option",
        ".source-option",
        "#search-keyword",
        "button",
        "a[href]",
      ]);
  if (preferred && candidates.includes(preferred)) {
    return preferred;
  }
  return candidates[0];
}

function scheduleTVInitialFocus() {
  if (!tvUIEnabled) return;
  window.clearTimeout(tvInitialFocusTimer);
  tvInitialFocusTimer = window.setTimeout(() => {
    syncTVFocusableElements(document);
    const overlay = getActiveTVOverlay();
    const active = activeTVFocusElement();
    const activeBelongsInScope =
      active && (!overlay || overlay.contains(active));
    if (!activeBelongsInScope) {
      focusTVElement(defaultTVFocusTarget(getTVFocusCandidates()));
    }
  }, 80);
}

function activateTVElement(element) {
  if (!element || !tvElementVisible(element)) return false;
  if (element.matches(".song-card")) {
    const playButton = element.querySelector(".btn-play");
    if (playButton) {
      playButton.click();
      return true;
    }
  }
  if (element.matches(".collection-item")) {
    const clickable = element.querySelector(".col-clickable-area");
    if (clickable) {
      clickable.click();
      return true;
    }
  }
  element.click();
  return true;
}

function closeTVTopLayer() {
  if (!tvUIEnabled) return false;

  const videoOverlay = document.getElementById("vg-modal");
  if (
    videoOverlay &&
    tvElementVisible(videoOverlay) &&
    window.VideoGen &&
    typeof window.VideoGen.close === "function"
  ) {
    window.VideoGen.close();
    return true;
  }

  const overlay = getActiveTVOverlay();
  if (overlay) {
    const closeButton = overlay.querySelector(
      "[data-tv-back], .modal-close, [onclick*='style.display = \"none\"'], [onclick*=\"style.display = 'none'\"]",
    );
    if (closeButton) {
      closeButton.click();
    } else {
      overlay.style.display = "none";
    }
    if (tvRestoreFocusElement && tvElementVisible(tvRestoreFocusElement)) {
      window.setTimeout(() => focusTVElement(tvRestoreFocusElement), 0);
    }
    return true;
  }

  const openTools = Array.from(
    document.querySelectorAll(".song-list-tools-popover"),
  ).find((popover) => !popover.hidden);
  if (openTools) {
    closeSongListTools();
    return true;
  }
  return false;
}

function handleTVMediaKey(key) {
  if (
    key === "MediaPlayPause" ||
    key === "PlayPause" ||
    key === "MediaPlay" ||
    key === "MediaPause"
  ) {
    togglePlayback();
    return true;
  }
  if (key === "MediaTrackNext" || key === "MediaFastForward") {
    switchTrackByOffset(1);
    return true;
  }
  if (key === "MediaTrackPrevious" || key === "MediaRewind") {
    switchTrackByOffset(-1);
    return true;
  }
  return false;
}

function handleTVNavigationAction(action) {
  if (!tvUIEnabled) return false;
  if (
    action === "up" ||
    action === "down" ||
    action === "left" ||
    action === "right"
  ) {
    return navigateTVFocus(action);
  }
  if (action === "enter") {
    return activateTVElement(document.activeElement);
  }
  if (action === "back") {
    return closeTVTopLayer();
  }
  if (handleTVMediaKey(action)) {
    return true;
  }
  return false;
}

function handleTVKeyboardEvent(event) {
  if (!tvUIEnabled || event.defaultPrevented || event.isComposing) return;
  if (event.altKey || event.ctrlKey || event.metaKey) return;

  const directionMap = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
  };
  const direction = directionMap[event.key];
  const current = document.activeElement;
  const currentTag = current ? String(current.tagName || "").toLowerCase() : "";
  const selectingControl =
    currentTag === "select" ||
    (current &&
      current.matches &&
      current.matches("input[type='range'], input[type='file']"));
  const editingText =
    current &&
    current.matches &&
    current.matches(
      "input:not([type='button']):not([type='submit']):not([type='checkbox']):not([type='radio']):not([type='range']), textarea, [contenteditable='true']",
    );

  if (direction) {
    if (
      selectingControl ||
      (editingText &&
        currentTag === "textarea" &&
        (direction === "up" || direction === "down" || direction === "left" || direction === "right")) ||
      (editingText &&
        currentTag === "input" &&
        (direction === "left" || direction === "right"))
    ) {
      return;
    }
    if (handleTVNavigationAction(direction)) {
      event.preventDefault();
      event.stopPropagation();
    }
    return;
  }

  if (event.key === "Enter" || event.key === "NumpadEnter") {
    if (editingText || selectingControl || currentTag === "textarea") {
      return;
    }
    if (handleTVNavigationAction("enter")) {
      event.preventDefault();
      event.stopPropagation();
    }
    return;
  }

  if (event.key === "Escape" || event.key === "BrowserBack") {
    if (handleTVNavigationAction("back")) {
      event.preventDefault();
      event.stopPropagation();
    }
    return;
  }

  if (handleTVMediaKey(event.key)) {
    event.preventDefault();
    event.stopPropagation();
  }
}

function initializeTVMode() {
  tvUIEnabled = detectTVUIMode();
  if (!tvUIEnabled) return;

  document.documentElement.classList.add("tv-ui");
  document.body.classList.add("tv-ui");
  syncTVFocusableElements(document);
  document.addEventListener("keydown", handleTVKeyboardEvent, true);
  document.addEventListener(
    "pointerdown",
    () => {
      tvKeyboardActive = false;
      document.body.classList.remove("tv-keyboard-active");
    },
    { passive: true },
  );
  tvUIObserver = new MutationObserver(() => {
    syncTVFocusableElements(document);
    const nextOverlay = getActiveTVOverlay();
    if (nextOverlay !== tvActiveOverlay) {
      if (nextOverlay && !tvActiveOverlay) {
        tvRestoreFocusElement = activeTVFocusElement();
      }
      tvActiveOverlay = nextOverlay;
      scheduleTVInitialFocus();
    }
  });
  tvUIObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "hidden", "style", "aria-hidden"],
  });

  window.__musicDlTVNavigate = navigateTVFocus;
  window.__musicDlTVHandleKey = handleTVNavigationAction;
  window.__musicDlHandleBack = closeTVTopLayer;
  scheduleTVInitialFocus();
}

document.addEventListener("DOMContentLoaded", function () {
  if (new URLSearchParams(window.location.search).get("guide") === "1") {
    openUsageGuide();
  } else {
    initUsageGuide();
  }
  initializeTVMode();
  loadWebSettingsFromCache();
  applyWebSettings(webSettings);
  initializeRightToolbar();
  bindSettingsTabs();
  bindAuthFloat();
  refreshAuthFloat();
  fetchWebSettings().finally(async () => {
    await syncAppVersionOnBoot();
    maybeAutoCheckUpdate();
    initUpdateStatusCard();
  });
  bindPageNavigationEvents();
  initializePageContent(document);
  scheduleStartupLazyMode();
  refreshUnmStatus();
  syncTVFocusableElements(document);
  scheduleTVInitialFocus();
  updateFloatPageNav();
  // 直接打开搜索结果链接，或 SPA 失败回退到整页加载时，同样把结果滚入视口。
  // 仅在 URL 带搜索词时触发，普通页面加载不受影响。
  if (new URLSearchParams(window.location.search).get("q")) {
    scrollToSearchResults();
  }
  if (
    new URLSearchParams(window.location.search).get(OPEN_CONFIG_QUERY) === "1"
  ) {
    const url = new URL(window.location.href);
    url.searchParams.delete(OPEN_CONFIG_QUERY);
    window.history.replaceState(null, "", url.toString());
    openSystemConfig();
  }
  return;
  /*

    const cards = document.querySelectorAll('.song-card');
    cards.forEach((card, index) => {
        queueInspectSong(card, index * INSPECT_REQUEST_DELAY_MS);
    });

    cards.forEach(card => {
        const coverWrap = card.querySelector('.cover-wrapper');
        if (!coverWrap) return;
        
        coverWrap.style.cursor = 'pointer';
        coverWrap.title = '点击生成视频';
        
        coverWrap.onclick = (e) => {
            e.stopPropagation();
            if (window.VideoGen) {
                const img = coverWrap.querySelector('img');
                const currentCover = img ? img.src : (card.dataset.cover || '');

                window.VideoGen.open({
                    id: card.dataset.id,
                    source: card.dataset.source,
                    name: card.dataset.name,
                    artist: card.dataset.artist,
                    cover: currentCover,
                    duration: parseInt(card.dataset.duration) || 0
                });
            } else {
                console.error("VideoGen library not loaded.");
                alert("视频生成组件加载失败，请刷新页面重试");
            }
        };
    });

    document.addEventListener('click', async function(event) {
        const link = event.target.closest('.btn-download');
        if (!link) return;
        // 直传模式（仅上传 WebDAV 不落本地）由后端队列分支处理，前端统一入队。
        event.preventDefault();
        await handleDownloadClick(link);
    });

    updateBatchToolbar();

    syncAllPlayButtons();
    */
});

function toggleSearchType(type) {
  const checkboxes = document.querySelectorAll(".source-checkbox");
  const initialSelection = activeSearchType === null;
  const sourceSelector = document.getElementById("source-selector");
  const explicitSelection =
    sourceSelector?.dataset.selectedSourcesExplicit === "true";
  const currentSelection = Array.from(checkboxes)
    .filter((checkbox) => checkbox.checked)
    .map((checkbox) => checkbox.value);
  if (activeSearchType && activeSearchType !== type) saveSelectedSources(activeSearchType);

  const searchInput = document.getElementById("search-keyword");
  const placeholders = {
    song: "搜索歌曲、歌手，或直接粘贴分享链接",
    playlist: "搜索歌单、创建者，或直接粘贴歌单链接",
    album: "搜索专辑、歌手，或直接粘贴专辑链接",
  };
  if (searchInput && placeholders[type]) searchInput.placeholder = placeholders[type];

  let restoredSelection = currentSelection;
  if (window.SourceSelection) {
    try {
      restoredSelection = window.SourceSelection.restore(
        type,
        checkboxes,
        window.localStorage,
        initialSelection,
        initialSelection && explicitSelection,
      );
    } catch (error) {
      console.warn("Failed to restore search source selection:", error);
    }
  }
  activeSearchType = type;

  // A bare /search URL has no sources for the server to use. If localStorage
  // has a different selection, reload once with explicit sources so the result
  // list and the restored checkboxes describe the same search.
  if (
    initialSelection &&
    !explicitSelection &&
    searchInput &&
    String(urlPathWithoutTrailingSlash(window.location.pathname)) ===
      `${urlPathWithoutTrailingSlash(API_ROOT)}/search` &&
    new URL(window.location.href).searchParams.get("q")
  ) {
    let stored = null;
    try {
      stored = window.localStorage.getItem(window.SourceSelection.key(type));
    } catch (_) {}
    if (stored !== null && !sameSourceSelection(currentSelection, restoredSelection)) {
      const url = new URL(window.location.href);
      url.searchParams.delete("sources");
      url.searchParams.set("sources_present", "1");
      for (const source of restoredSelection) {
        url.searchParams.append("sources", source);
      }
      window.location.replace(url.toString());
    }
  }
}

function sameSourceSelection(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) {
    return false;
  }
  const leftSorted = [...left].sort();
  const rightSorted = [...right].sort();
  return leftSorted.every((value, index) => value === rightSorted[index]);
}

function urlPathWithoutTrailingSlash(value) {
  return String(value || "").replace(/\/+$/, "");
}

function goToRecommend() {
  const supported = ["netease", "qq", "kugou", "kuwo"];
  const selected = [];
  document.querySelectorAll(".source-checkbox:checked").forEach((cb) => {
    if (supported.includes(cb.value)) {
      selected.push(cb.value);
    }
  });

  if (selected.length === 0) {
    navigateTo(API_ROOT + "/recommend?sources=" + supported.join("&sources="));
  } else {
    navigateTo(API_ROOT + "/recommend?sources=" + selected.join("&sources="));
  }
}

function switchCategorySource(tab) {
  if (!tab) return;
  const panelId = tab.getAttribute("data-target");
  if (!panelId) return;
  const scope = tab.closest(".category-panel") || document;
  scope.querySelectorAll(".category-source-tab").forEach(function (t) {
    t.classList.toggle("is-active", t === tab);
  });
  scope.querySelectorAll(".category-source-panel").forEach(function (p) {
    p.classList.toggle("is-active", p.id === panelId);
  });
}

function goToPlaylistCategories() {
  const selected = [];
  document.querySelectorAll(".source-checkbox:checked").forEach((cb) => {
    if (cb.dataset.categorySupported === "true") {
      selected.push(cb.value);
    }
  });

  if (selected.length === 0) {
    navigateTo(API_ROOT + "/playlist_categories");
  } else {
    navigateTo(
      API_ROOT +
        "/playlist_categories?sources=" +
        selected.map(encodeURIComponent).join("&sources="),
    );
  }
}

function goToUserPlaylists() {
  const selected = [];
  document.querySelectorAll(".source-checkbox:checked").forEach((cb) => {
    if (cb.dataset.userPlaylistSupported === "true") {
      selected.push(cb.value);
    }
  });

  if (selected.length === 0) {
    navigateTo(API_ROOT + "/user_playlists");
  } else {
    navigateTo(
      API_ROOT +
        "/user_playlists?sources=" +
        selected.map(encodeURIComponent).join("&sources="),
    );
  }
}

function goToTopLists() {
  const selected = [];
  document.querySelectorAll(".source-checkbox:checked").forEach((cb) => {
    if (cb.dataset.toplistSupported === "true") {
      selected.push(cb.value);
    }
  });

  if (selected.length === 0) {
    navigateTo(API_ROOT + "/toplists");
  } else {
    navigateTo(
      API_ROOT +
        "/toplists?sources=" +
        selected.map(encodeURIComponent).join("&sources="),
    );
  }
}

function submitPageJump(event, form, onPageChange = goToPage) {
  event.preventDefault();
  const input = form.querySelector("input");
  if (!input || !input.reportValidity()) return false;
  const page = Number(input.value);
  if (Number.isInteger(page) && page >= 1) onPageChange(page);
  return false;
}

function renderPageJump(page, totalPages, onPageChange = "goToPage") {
  return `<form class="page-jump" onsubmit="return submitPageJump(event,this,${onPageChange})"><label>跳至 <input type="number" min="1" max="${totalPages}" step="1" value="${page}" required aria-label="目标页码" inputmode="numeric"> 页</label><button type="submit" class="utility-modal-page-button" aria-label="跳转到指定页">跳转</button></form>`;
}

function goToPage(page, pageSize) {
  const target = parseInt(page, 10);
  if (!Number.isFinite(target) || target < 1) return;
  if (isLocalMusicPageActive()) {
    loadLocalMusicPage(target, {
      updateHistory: true,
      scroll: true,
    });
    return;
  }
  const url = new URL(window.location.href);
  url.searchParams.set("page", String(target));
  const ps = parseInt(pageSize, 10);
  if (Number.isFinite(ps) && ps > 0) {
    url.searchParams.set("page_size", String(ps));
  }
  navigateTo(url.toString());
}

function changePageSize(size) {
  // 同时更新隐藏的 form 输入和下拉框
  const hiddenInput = document.getElementById("page-size-hidden");
  if (hiddenInput) hiddenInput.value = String(size);

  const dropdown = document.getElementById("page-size-select");
  if (dropdown) dropdown.value = String(size);

  // 本地音乐页：走 AJAX 分页
  if (isLocalMusicPageActive()) {
    // 更新工具栏的 pageSize 数据
    const toolbar = document.getElementById("batch-toolbar");
    if (toolbar) toolbar.dataset.pageSize = String(size);
    // 也更新 webSettings 中的值
    webSettings.webPageSize = parseInt(size, 10);
    persistWebSettingsCache();
    void loadLocalMusicPage(1, { updateHistory: true, scroll: true });
    return;
  }

  // 其他页面：完整刷新
  const url = new URL(window.location.href);
  url.searchParams.set("page_size", String(size));
  url.searchParams.set("page", "1");
  window.location.href = url.toString();
}

function parsePositiveInt(value, fallbackValue) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallbackValue;
  }
  return parsed;
}

function parseSizeToBytes(value) {
  const raw = String(value || "")
    .trim()
    .toLowerCase();
  if (!raw || raw === "-" || raw === "无效" || raw === "检测失败") return 0;
  const match = raw.match(/([\d.]+)\s*([kmgt]?i?b|[kmgt])?/i);
  if (!match) return parsePositiveInt(raw, 0);
  const number = Number.parseFloat(match[1]);
  if (!Number.isFinite(number) || number <= 0) return 0;
  const unit = String(match[2] || "b").toLowerCase();
  const multipliers = {
    b: 1,
    k: 1024,
    kb: 1024,
    kib: 1024,
    m: 1024 ** 2,
    mb: 1024 ** 2,
    mib: 1024 ** 2,
    g: 1024 ** 3,
    gb: 1024 ** 3,
    gib: 1024 ** 3,
    t: 1024 ** 4,
    tb: 1024 ** 4,
    tib: 1024 ** 4,
  };
  return Math.round(number * (multipliers[unit] || 1));
}

function parseBitrateToKbps(value) {
  const raw = String(value || "")
    .trim()
    .toLowerCase();
  if (!raw || raw === "-") return 0;
  const match = raw.match(/([\d.]+)\s*(k|kbps|kbit\/s|m|mbps|mbit\/s)?/i);
  if (!match) return parsePositiveInt(raw, 0);
  const number = Number.parseFloat(match[1]);
  if (!Number.isFinite(number) || number <= 0) return 0;
  const unit = String(match[2] || "kbps").toLowerCase();
  return unit.startsWith("m") ? Math.round(number * 1000) : Math.round(number);
}

function ensureSongSortIndexes(root = document) {
  const scope =
    root && typeof root.querySelectorAll === "function" ? root : document;
  const cards = Array.from(
    scope.matches && scope.matches(".result-list")
      ? scope.querySelectorAll(".song-card")
      : scope.querySelectorAll(".result-list .song-card"),
  );
  cards.forEach((card, index) => {
    if (!card.dataset.sortIndex) {
      card.dataset.sortIndex = String(index);
    }
    const sortDuration = String(parsePositiveInt(card.dataset.duration, 0));
    if (card.dataset.sortDuration !== sortDuration) {
      card.dataset.sortDuration = sortDuration;
    }
    const sortSize = String(parseSizeToBytes(card.dataset.sortSize || ""));
    if (card.dataset.sortSize !== sortSize) {
      card.dataset.sortSize = sortSize;
    }
    const sortBitrate = String(
      parseBitrateToKbps(card.dataset.sortBitrate || ""),
    );
    if (card.dataset.sortBitrate !== sortBitrate) {
      card.dataset.sortBitrate = sortBitrate;
    }
  });
}

function songSortValue(card, mode) {
  switch (mode) {
    case "quality":
      return parsePositiveInt(card.dataset.sortBitrate, 0);
    case "size":
      return parsePositiveInt(card.dataset.sortSize, 0);
    case "duration":
      return parsePositiveInt(
        card.dataset.sortDuration || card.dataset.duration,
        0,
      );
    default:
      return parsePositiveInt(card.dataset.sortIndex, 0);
  }
}

function applySongSort(root = document) {
  const scope =
    root && typeof root.querySelector === "function" ? root : document;
  const list =
    scope.matches && scope.matches(".result-list")
      ? scope
      : scope.querySelector(".result-list") ||
        document.querySelector(".result-list");
  if (!list) return;
  ensureSongSortIndexes(list);

  const cards = Array.from(list.querySelectorAll(".song-card"));
  const direction = songSortDirection === "asc" ? 1 : -1;
  const sortedCards = cards.slice().sort((a, b) => {
    if (songSortMode === "default") {
      return (
        parsePositiveInt(a.dataset.sortIndex, 0) -
        parsePositiveInt(b.dataset.sortIndex, 0)
      );
    }
    const delta =
      songSortValue(a, songSortMode) - songSortValue(b, songSortMode);
    if (delta !== 0) return delta * direction;
    return (
      parsePositiveInt(a.dataset.sortIndex, 0) -
      parsePositiveInt(b.dataset.sortIndex, 0)
    );
  });
  if (cards.every((card, index) => card === sortedCards[index])) {
    return;
  }

  const fragment = document.createDocumentFragment();
  sortedCards.forEach((card) => fragment.appendChild(card));
  list.appendChild(fragment);
}

function syncSongSortControls(root = document) {
  const scope =
    root && typeof root.querySelector === "function" ? root : document;
  const select =
    scope.querySelector("#song-sort-select") ||
    document.getElementById("song-sort-select");
  if (select) select.value = songSortMode;

  const button =
    scope.querySelector("#song-sort-direction") ||
    document.getElementById("song-sort-direction");
  if (!button) return;
  const descending = songSortDirection !== "asc";
  button.title = descending ? "降序" : "升序";
  button.innerHTML = descending
    ? '<i class="fa-solid fa-arrow-down-wide-short"></i>'
    : '<i class="fa-solid fa-arrow-up-wide-short"></i>';
}

function setSongSortMode(mode) {
  songSortMode = ["default", "quality", "size", "duration"].includes(mode)
    ? mode
    : "default";
  syncSongSortControls();
  applySongSort();
}

function toggleSongSortDirection() {
  songSortDirection = songSortDirection === "asc" ? "desc" : "asc";
  syncSongSortControls();
  applySongSort();
}

function bindSongSortControls(root = document) {
  ensureSongSortIndexes(root);
  syncSongSortControls(root);
  applySongSort(root);
}

function isLocalMusicPageActive(root = document) {
  const scope =
    root && typeof root.querySelector === "function" ? root : document;
  return !!scope.querySelector(
    '#localMusicPageList[data-local-music-page="true"]',
  );
}

function getCurrentLocalMusicPage() {
  const bar = document.getElementById("localMusicPagePagination");
  if (bar) {
    return parsePositiveInt(bar.dataset.currentPage, 1);
  }
  try {
    return parsePositiveInt(
      new URL(window.location.href).searchParams.get("page"),
      1,
    );
  } catch (_) {
    return 1;
  }
}

function getLocalMusicPageSize() {
  return Math.min(
    parsePositiveInt(webSettings.webPageSize, DEFAULT_WEB_PAGE_SIZE),
    200,
  );
}

let queuedLocalMusicPageLoad = null;

function buildLocalMusicPageURL(params) {
  const apiRoot = String(window.API_ROOT || "").replace(/\/+$/, "");
  const url = new URL(`${apiRoot}/local_music`, window.location.origin);
  url.search = params.toString();
  return url.toString();
}

function shouldRetryLocalMusicPageRequest(error) {
  if (!error) return false;
  const message = String(error.message || "");
  return error.name === "TypeError" || /failed to fetch|network/i.test(message);
}

async function fetchLocalMusicPagePayload(params) {
  const requestURL = buildLocalMusicPageURL(params);
  let lastError = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(requestURL, {
        headers: { Accept: "application/json" },
        credentials: "same-origin",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload || payload.error) {
        throw new Error((payload && payload.error) || "加载本地音乐失败");
      }
      return payload;
    } catch (error) {
      lastError = error;
      if (attempt === 0 && shouldRetryLocalMusicPageRequest(error)) {
        await new Promise((resolve) => setTimeout(resolve, 180));
        continue;
      }
    }
  }

  if (shouldRetryLocalMusicPageRequest(lastError)) {
    console.warn("Local music page request failed", lastError);
    throw new Error("本地音乐列表连接失败，请稍后重试");
  }
  throw lastError || new Error("加载本地音乐失败");
}

function setLocalMusicPageHint(message, isError = false) {
  const hint = document.getElementById("localMusicPageHint");
  if (!hint) return;
  hint.textContent = message || "";
  hint.classList.toggle("error", !!isError);
  hint.style.display = message ? "block" : "none";
}

function normalizeSongExtra(extra) {
  if (!extra) return {};
  if (typeof extra === "object" && !Array.isArray(extra)) return extra;
  if (typeof extra === "string") {
    try {
      const parsed = JSON.parse(extra);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch (_) {}
  }
  return {};
}

function serializeSongExtra(extra) {
  return JSON.stringify(normalizeSongExtra(extra));
}

function localMusicSongFromTrack(track) {
  const extra = normalizeSongExtra(track?.extra);
  return {
    id: String(track?.id || ""),
    source: String(track?.source || LOCAL_MUSIC_SOURCE),
    name: String(track?.name || track?.filename || "未命名音乐"),
    artist: String(track?.artist || "未知歌手"),
    album: String(track?.album || ""),
    cover: String(track?.cover || ""),
    duration: parsePositiveInt(track?.duration, 0),
    extra,
  };
}

function renderLocalMusicPageCardBase(track, options = {}) {
  const song = localMusicSongFromTrack(track);
  const extraJSON = serializeSongExtra(song.extra);
  const album = song.album || "";
  const cover = song.cover || "";
  const revealButton = options.showReveal
    ? `<button type="button" class="btn-circle btn-dl btn-reveal-local" title="打开文件目录"
                        aria-label="打开文件目录：${escapeHTML(song.name)}" onclick="revealLocalMusicFileFromButton(this)">
                    <i class="fa-solid fa-folder-open"></i>
                </button>`
    : "";
  const coverHTML = cover
    ? `<img src="${escapeHTML(cover)}" alt="${escapeHTML(song.name)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 120 120%22%3E%3Crect width=%22120%22 height=%22120%22 rx=%2216%22 fill=%22%23eef2f5%22/%3E%3Ccircle cx=%2260%22 cy=%2260%22 r=%2234%22 fill=%22none%22 stroke=%22%23cbd5e1%22 stroke-width=%222%22/%3E%3Ccircle cx=%2260%22 cy=%2260%22 r=%2211%22 fill=%22%2310b981%22/%3E%3C/svg%3E'">`
    : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#ccc;font-size:24px;">♪</div>`;

  const lyricButton =
    song.extra && song.extra.lyric
      ? `<a href="${escapeHTML(lyricURLsForSong({ ...song, extra: extraJSON }).download)}" id="lrc-${escapeHTML(song.id)}" class="btn-circle btn-dl btn-lyric" title="下载歌词" target="_blank"><i class="fa-solid fa-file-lines"></i></a>`
      : "";
  const coverButton = cover
    ? `<a href="${escapeHTML(buildCoverDownloadURL({ ...song, extra: extraJSON }))}" class="btn-circle btn-dl btn-cover" title="下载封面" target="_blank"><i class="fa-regular fa-image"></i></a>`
    : "";

  return `
        <li class="song-card"
            data-id="${escapeHTML(song.id)}"
            data-source="${escapeHTML(song.source)}"
            data-album-id=""
            data-album="${escapeHTML(album)}"
            data-duration="${song.duration}"
            data-name="${escapeHTML(song.name)}"
            data-artist="${escapeHTML(song.artist)}"
            data-cover="${escapeHTML(cover)}"
            data-sort-size="${parsePositiveInt(track?.size, 0)}"
            data-sort-bitrate="${parsePositiveInt(song.extra?.bitrate, 0)}"
            data-extra='${escapeHTML(extraJSON)}'>
            <div class="checkbox-wrapper">
                <input type="checkbox" class="song-checkbox" onclick="event.stopPropagation(); updateBatchToolbar();">
            </div>
            <div class="cover-wrapper">${coverHTML}</div>
            <div class="song-info">
                <h3>${escapeHTML(song.name)}</h3>
                <div class="artist-line">${renderArtistLineHTML(song)}</div>
                <div class="tags">
                    <span class="tag tag-local">本地</span>
                    <span class="tag tag-duration">${formatDuration(song.duration)}</span>
                    <span class="tag tag-loading" id="size-${escapeHTML(song.id)}">-</span>
                    <span class="tag tag-loading" id="bitrate-${escapeHTML(song.id)}">-</span>
                </div>
            </div>
            <div class="actions">
                <button type="button" class="btn-circle btn-play" title="播放" onclick="playAllAndJumpTo(this)">
                    <i class="fa-solid fa-play"></i>
                </button>
                ${revealButton}
                <button type="button" class="btn-circle btn-fav" title="收藏到自制歌单" onclick="openAddToCollectionModal(this)">
                    <i class="fa-regular fa-heart"></i>
                </button>
                <div class="action-more">
                    <button type="button" class="btn-circle action-more-toggle" title="更多操作"
                            aria-label="更多本地歌曲操作" aria-haspopup="menu" aria-expanded="false"
                            onclick="toggleSongActionMenu(this, event)">
                        <i class="fa-solid fa-ellipsis" aria-hidden="true"></i>
                    </button>
                    <div class="action-more-menu" role="menu" hidden>
                        ${lyricButton || '<span class="btn-circle btn-dl btn-lyric is-disabled" title="暂无歌词" aria-disabled="true"><i class="fa-solid fa-file-lines"></i></span>'}
                        ${coverButton || '<span class="btn-circle btn-dl btn-cover is-disabled" title="暂无封面" aria-disabled="true"><i class="fa-regular fa-image"></i></span>'}
                        <button type="button" class="btn-circle btn-delete-local" title="删除本地音乐" onclick="deleteLocalMusicFromButton(this)">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </div>
            </div>
        </li>
    `;
}

function renderLocalMusicPageCard(track) {
  return renderLocalMusicPageCardBase(track, {showReveal: true});
}

function ensureLocalMusicPaginationBar() {
  let bar = document.getElementById("localMusicPagePagination");
  if (bar) return bar;
  const list = document.getElementById("localMusicPageList");
  if (!list) return null;
  bar = document.createElement("div");
  bar.id = "localMusicPagePagination";
  bar.className = "pagination-bar";
  bar.dataset.shortcutHint = "PgUp / PgDn";
  bar.title = "Shortcut: PgUp / PgDn";
  list.insertAdjacentElement("afterend", bar);
  return bar;
}

function renderLocalMusicPagePagination(page, totalPages) {
  const bar = ensureLocalMusicPaginationBar();
  if (!bar) return;
  if (totalPages <= 1) {
    bar.style.display = "none";
    bar.dataset.currentPage = String(page);
    bar.dataset.totalPages = String(totalPages);
    return;
  }

  bar.style.display = "flex";
  bar.dataset.currentPage = String(page);
  bar.dataset.totalPages = String(totalPages);
  bar.innerHTML = `
        <button type="button" class="ctrl-btn primary" onclick="goToPage(${page - 1})" ${page <= 1 ? "disabled" : ""}>
            <i class="fa-solid fa-chevron-left"></i> 上一页
        </button>
        <span class="pagination-text">第 ${page} / ${totalPages} 页</span>
        ${renderPageJump(page, totalPages)}
        <span class="pagination-shortcut-hint">PgUp / PgDn</span>
        <button type="button" class="ctrl-btn primary" onclick="goToPage(${page + 1})" ${page >= totalPages ? "disabled" : ""}>
            下一页 <i class="fa-solid fa-chevron-right"></i>
        </button>
    `;
}

function updateLocalMusicPageURL(page, replace = false) {
  const url = new URL(window.location.href);
  url.searchParams.set("page", String(page));
  if (replace) {
    window.history.replaceState(null, "", url.toString());
  } else {
    window.history.pushState(null, "", url.toString());
  }
}

async function loadLocalMusicPage(page = 1, options = {}) {
  const list = document.getElementById("localMusicPageList");
  if (!list) return false;
  if (list.dataset.loading === "1") {
    queuedLocalMusicPageLoad = { page, options: { ...options } };
    return false;
  }

  const targetPage = Math.max(1, parsePositiveInt(page, 1));
  const pageSize = getLocalMusicPageSize();
  const offset = (targetPage - 1) * pageSize;
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(pageSize),
  });
  if (options.force) {
    params.set("refresh", "1");
  }

  list.dataset.loading = "1";
  setLocalMusicPageHint("正在加载本地音乐...");
  try {
    const payload = await fetchLocalMusicPagePayload(params);

    const total = parsePositiveInt(payload.total, 0);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (total > 0 && targetPage > totalPages) {
      list.dataset.loading = "0";
      return loadLocalMusicPage(totalPages, {
        ...options,
        updateHistory: true,
        replaceHistory: true,
      });
    }

    const totalEl = document.getElementById("localMusicPageTotal");
    if (totalEl) totalEl.textContent = String(total);

    const toolbar = document.getElementById("batch-toolbar");
    if (toolbar && toolbar.dataset.localMusic === "true") {
      toolbar.dataset.currentPage = String(targetPage);
      toolbar.dataset.totalPages = String(totalPages);
      toolbar.dataset.totalCount = String(total);
      toolbar.dataset.pageSize = String(pageSize);
    }

    const tracks = Array.isArray(payload.tracks) ? payload.tracks : [];
    cancelPendingSongInspections();
    list.innerHTML = tracks.map(renderLocalMusicPageCard).join("");

    if (!payload.exists) {
      setLocalMusicPageHint("下载目录还不存在。上传音乐后会自动创建该目录。");
    } else if (total === 0) {
      setLocalMusicPageHint(
        "下载目录里还没有支持的音频文件，可上传 mp3、flac、m4a、ogg、wav、wma、aac。",
      );
    } else if (payload.refreshing) {
      setLocalMusicPageHint("正在后台刷新本地音乐列表，当前显示上次扫描结果。");
    } else {
      setLocalMusicPageHint("");
    }

    renderLocalMusicPagePagination(targetPage, totalPages);
    updateFloatPageNav();
    refreshDownloadLinks(list);
    bindSongSortControls(list);
    bindSongCardCovers(list);
    updateBatchToolbar();
    highlightCard(currentPlayingId);
    syncAllPlayButtons();
    syncMediaSession();

    if (options.updateHistory) {
      updateLocalMusicPageURL(targetPage, !!options.replaceHistory);
    }
    if (options.scroll) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    return true;
  } catch (error) {
    setLocalMusicPageHint(error.message || "加载本地音乐失败", true);
    return false;
  } finally {
    list.dataset.loading = "0";
    const queued = queuedLocalMusicPageLoad;
    queuedLocalMusicPageLoad = null;
    if (queued && list.isConnected) {
      setTimeout(() => {
        void loadLocalMusicPage(queued.page, queued.options);
      }, 0);
    }
  }
}

function initializeLocalMusicPage(root = document) {
  if (!isLocalMusicPageActive(root)) return;
  const list = document.getElementById("localMusicPageList");
  if (!list || list.dataset.initialized === "1") return;
  list.dataset.initialized = "1";
  loadLocalMusicPage(getCurrentLocalMusicPage(), {
    updateHistory: false,
  });
}

const DUPLICATE_GROUP_PAGE_SIZE = 10;
let activeDuplicatePage = 1;

async function checkDuplicateSongs(page = 1) {
  // 显示 loading 弹窗
  showDuplicateModal(null, true);
  try {
    const params = new URLSearchParams({
      page: String(Math.max(1, parsePositiveInt(page, 1))),
      page_size: String(DUPLICATE_GROUP_PAGE_SIZE),
    });
    const resp = await fetch(`${API_ROOT}/local_music/duplicates?${params}`);
    if (!resp.ok) throw new Error("API error");
    const data = await resp.json();
    activeDuplicatePage = Math.max(1, parsePositiveInt(data.page, 1));
    showDuplicateModal(data.groups || [], false, {
      page: activeDuplicatePage,
      total: Math.max(0, parsePositiveInt(data.total, 0)),
      totalPages: Math.max(1, parsePositiveInt(data.total_pages, 1)),
    });
  } catch (_) {
    showDuplicateModal([], false, { page: 1, total: 0, totalPages: 1 });
  }
}

async function refreshLocalMusicPageAfterMutation() {
  if (isLocalMusicPageActive()) {
    return loadLocalMusicPage(getCurrentLocalMusicPage(), {
      updateHistory: true,
      replaceHistory: true,
      scroll: false,
    });
  }
  return refreshCurrentPageContent({ scroll: false });
}

function showDuplicateModal(groups, loading, pagination = {}) {
  const old = document.getElementById("duplicate-modal-overlay");
  if (old) old.remove();

  const overlay = document.createElement("div");
  overlay.id = "duplicate-modal-overlay";
  overlay.className = "modal-overlay utility-modal-overlay is-open";
  overlay.onclick = (e) => {
    if (e.target === overlay) overlay.remove();
  };

  const modal = document.createElement("div");
  modal.className = "modal utility-modal duplicate-modal";
  const header = document.createElement("div");
  header.className = "modal-header";
  header.innerHTML = [
    '<div><h3><i class="fa-solid fa-triangle-exclamation"></i> 重复歌曲检测</h3><p class="utility-modal-subtitle">按歌曲名和歌手聚合本地音乐</p></div>',
    '<button type="button" class="modal-close" aria-label="关闭重复检测"><i class="fa-solid fa-xmark"></i></button>',
  ].join("");
  header.querySelector(".modal-close")?.addEventListener("click", () => overlay.remove());
  modal.appendChild(header);

  const body = document.createElement("div");
  body.className = "modal-body duplicate-content";

  if (loading) {
    body.innerHTML = '<div class="duplicate-state is-loading"><div><i class="fa-solid fa-spinner fa-spin"></i><br>正在扫描本地音乐...</div></div>';
  } else if (!groups || groups.length === 0) {
    body.innerHTML = '<div class="duplicate-state is-clean"><div><i class="fa-solid fa-circle-check"></i><br>未发现重复歌曲</div></div>';
  } else {
    groups.forEach((g, gi) => {
      const gp = document.createElement("div");
      gp.className = "duplicate-group";
      const firstNumber = ((pagination.page || 1) - 1) * DUPLICATE_GROUP_PAGE_SIZE + gi + 1;
      gp.innerHTML = `<div class="duplicate-group-title">${firstNumber}. ${escapeHTML(g.name)} · ${escapeHTML(g.artist)}</div>`;

      g.songs.forEach((s) => {
        const sizeStr = s.size ? (s.size / 1048576).toFixed(1) + "MB" : "?";
        const durStr = s.duration
          ? Math.floor(s.duration / 60) +
            ":" +
            String(s.duration % 60).padStart(2, "0")
          : "?";
        const row = document.createElement("div");
        row.className = "duplicate-row";
        row.innerHTML = `<span class="duplicate-meta">${escapeHTML(s.ext || "?")} · ${sizeStr} · ${durStr}</span><span class="duplicate-actions"></span>`;
        const actions = row.querySelector(".duplicate-actions");

        const playBtn = document.createElement("button");
        playBtn.type = "button";
        playBtn.className = "btn-pill btn-pill-primary";
        playBtn.innerHTML = '<i class="fa-solid fa-play"></i> 播放';
        playBtn.onclick = () => {
          ap.list.clear();
          ap.list.add([
            {
              name: s.name,
              artist: s.artist,
              url: buildStreamURL(s.id, "local", s.name, s.artist, "", "", ""),
              cover: "",
              lrc: "",
              theme: webSettings.accentColor,
              custom_id: s.id,
              source: "local",
              duration: s.duration || 0,
            },
          ]);
          ap.play();
        };

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn-pill btn-pill-danger";
        delBtn.innerHTML = '<i class="fa-solid fa-trash"></i> 删除';
        delBtn.onclick = async () => {
          if (!confirm(`确定删除 "${s.name}"?`)) return;
          const originalHTML = delBtn.innerHTML;
          delBtn.disabled = true;
          delBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
          try {
            await deleteLocalMusic(s.id);
            stopDeletedLocalMusicPlayback(new Set([s.id]));
            await refreshLocalMusicPageAfterMutation();
            await checkDuplicateSongs(activeDuplicatePage);
          } catch (error) {
            alert(error.message || "删除失败");
          } finally {
            if (delBtn.isConnected) {
              delBtn.innerHTML = originalHTML;
              delBtn.disabled = false;
            }
          }
        };

        actions.appendChild(playBtn);
        actions.appendChild(delBtn);
        gp.appendChild(row);
      });
      body.appendChild(gp);
    });
    body.insertAdjacentHTML(
      "beforeend",
      renderUtilityModalPagination(
        pagination.page || 1,
        pagination.totalPages || 1,
        "checkDuplicateSongs",
      ),
    );
  }

  modal.appendChild(body);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}

function songFromCard(card) {
  if (!card) return null;
  const ds = card.dataset;
  if (!ds.id || !ds.source) return null;

  let coverUrl = ds.cover || "";
  const imgEl = card.querySelector(".cover-wrapper img");
  if (imgEl && imgEl.src) {
    coverUrl = imgEl.src;
  }

  return {
    id: ds.id,
    source: ds.source,
    name: ds.name || "",
    artist: ds.artist || "",
    album: ds.album || "",
    duration: parsePositiveInt(ds.duration, 0),
    cover: coverUrl,
    extra: ds.extra || "",
  };
}

function setSongInspectLoading(card, loading) {
  if (!card) return;
  const sizeTag =
    document.getElementById(`size-${card.dataset.id}`) ||
    card.querySelector('[id^="size-"]');
  const bitrateTag =
    document.getElementById(`bitrate-${card.dataset.id}`) ||
    card.querySelector('[id^="bitrate-"]');

  if (loading) {
    if (sizeTag) {
      sizeTag.className = "tag tag-loading";
      sizeTag.innerHTML = '<i class="fa fa-spinner fa-spin"></i>';
    }
    if (bitrateTag) {
      bitrateTag.className = "tag tag-loading";
      bitrateTag.innerHTML = '<i class="fa fa-circle-notch fa-spin"></i>';
    }
    return;
  }

  if (sizeTag?.querySelector(".fa-spin")) {
    sizeTag.textContent = "-";
    sizeTag.className = "tag";
  }
  if (bitrateTag?.querySelector(".fa-spin")) {
    bitrateTag.textContent = "-";
    bitrateTag.className = "tag";
  }
}

async function inspectSong(card, controller = null) {
  if (!card) return;
  const signal = controller ? controller.signal : undefined;
  const id = card.dataset.id;
  const source = card.dataset.source;
  const duration = card.dataset.duration;
  const extra = card.dataset.extra || "";
  const requestInspectKey = card.dataset.inspectKey || "";
  let retryDelay = 0;

  const params = new URLSearchParams({
    id: String(id || ""),
    source: String(source || ""),
    duration: String(duration || ""),
  });
  if (extra !== "" && extra !== "{}" && extra !== "null") {
    params.set("extra", extra);
  }

  try {
    const response = await fetch(`${API_ROOT}/inspect?${params.toString()}`, {
      signal,
    });
    if (signal && signal.aborted) return;
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status}`);
      error.httpStatus = response.status;
      error.retryAfterMs = parseInspectRetryAfter(
        response.headers.get("Retry-After"),
      );
      throw error;
    }

    const data = await response.json();
    if (
      (signal && signal.aborted) ||
      !card.isConnected ||
      card.dataset.inspectKey !== requestInspectKey ||
      !data ||
      typeof data !== "object"
    ) {
      return;
    }
    if (typeof data.valid !== "boolean") {
      throw new Error("invalid inspect response");
    }

    if (data.song && typeof data.song === "object") {
      updateCardWithSong(card, data.song, { inspect: false });
    }

    const currentId = card.dataset.id || id;
    const sizeTag =
      document.getElementById(`size-${currentId}`) ||
      card.querySelector('[id^="size-"]');
    const bitrateTag =
      document.getElementById(`bitrate-${currentId}`) ||
      card.querySelector('[id^="bitrate-"]');

    if (data.valid) {
      const previewOnly = data.preview_only === true;
      inspectRetryCounts.delete(card);
      delete card.dataset.inspectRetryable;
      delete card.dataset.autoSwitchRetryable;
      card.dataset.inspectCompleted = "1";
      if (previewOnly) {
        card.dataset.previewOnly = "1";
      } else {
        delete card.dataset.previewOnly;
      }
      if (sizeTag) {
        sizeTag.textContent = previewOnly
          ? `${data.size || "-"} · 试听`
          : data.size;
        sizeTag.className = previewOnly
          ? "tag tag-success tag-preview"
          : "tag tag-success";
        if (previewOnly) {
          sizeTag.title = "Spotify 仅提供试听片段";
        } else {
          sizeTag.removeAttribute("title");
        }
      }
      if (bitrateTag) {
        bitrateTag.textContent = previewOnly ? "试听" : data.bitrate;
        bitrateTag.className = previewOnly ? "tag tag-preview" : "tag";
        if (previewOnly) {
          bitrateTag.title = "试听可用，不会自动换源";
        } else {
          bitrateTag.removeAttribute("title");
        }
      }
      card.dataset.sortSize = String(parseSizeToBytes(data.size));
      card.dataset.sortBitrate = String(parseBitrateToKbps(data.bitrate));
      if (data.duration) {
        card.dataset.sortDuration = String(
          parsePositiveInt(
            data.duration,
            parsePositiveInt(card.dataset.duration, 0),
          ),
        );
      }
      recordInspectSourceSuccess(source);
    } else if (data.retryable === true || data.status === "retryable") {
      delete card.dataset.previewOnly;
      const suggestedDelay = Math.max(
        parsePositiveInt(data.retry_after_ms, 0),
        parseInspectRetryAfter(response.headers.get("Retry-After")),
      );
      retryDelay = recordInspectSourcePressure(source, suggestedDelay);
      card.dataset.inspectRetryable = "1";
      const retryReason = String(data.reason || "").toLowerCase();
      if (retryReason === "rate_limited") {
        delete card.dataset.autoSwitchRetryable;
      } else {
        card.dataset.autoSwitchRetryable = "1";
      }
      if (sizeTag) {
        sizeTag.textContent = "稍后重试";
        sizeTag.className = "tag tag-loading";
        sizeTag.title = data.reason
          ? `平台暂不可用：${data.reason}`
          : "平台暂不可用";
      }
      if (bitrateTag) {
        bitrateTag.textContent = "-";
        bitrateTag.className = "tag";
      }
    } else {
      delete card.dataset.previewOnly;
      inspectRetryCounts.delete(card);
      delete card.dataset.inspectRetryable;
      delete card.dataset.autoSwitchRetryable;
      card.dataset.inspectCompleted = "1";
      if (sizeTag) {
        sizeTag.textContent = "无效";
        sizeTag.className = "tag tag-fail";
      }
      if (bitrateTag) {
        bitrateTag.textContent = "-";
        bitrateTag.className = "tag";
      }
      card.dataset.sortSize = "0";
      card.dataset.sortBitrate = "0";
    }
    if (songSortMode !== "default") {
      applySongSort();
    }
  } catch (error) {
    if (
      error &&
      (error.name === "AbortError" || signal?.aborted || !card.isConnected)
    ) {
      return;
    }
    if (card.dataset.inspectKey !== requestInspectKey) {
      return;
    }
    retryDelay = recordInspectSourcePressure(
      source,
      parsePositiveInt(error?.retryAfterMs, 0),
    );
    delete card.dataset.previewOnly;
    const el = card.querySelector('[id^="size-"]');
    if (el) el.textContent = "检测失败";
  } finally {
    setSongInspectLoading(card, false);
    delete card.dataset.inspectPending;
    if (
      retryDelay > 0 &&
      card.isConnected &&
      (!signal || !signal.aborted)
    ) {
      const preparedRetryDelay = prepareInspectRetry(card, retryDelay);
      if (preparedRetryDelay > 0) {
        scheduleInspectRetry(card, preparedRetryDelay);
      } else if (card.dataset.inspectRetryable === "1") {
        card.dataset.autoSwitchRetryable = "1";
      }
    }
    if (controller) {
      finishInspectSong(controller);
    }
    const requestIsStale =
      card.isConnected && card.dataset.inspectKey !== requestInspectKey;
    if (
      requestIsStale &&
      (!signal || !signal.aborted) &&
      card.dataset.inspectCompleted !== "1"
    ) {
      queueInspectSong(card, 0);
    }
    if (
      card.isConnected &&
      (!signal || !signal.aborted) &&
      card.dataset.inspectKey === requestInspectKey &&
      (document.querySelector(".tag-fail") ||
        card.dataset.autoSwitchRetryable === "1")
    ) {
      scheduleAutoSwitchInvalidSources();
    }
  }
}

const inspectReadyQueue = [];
const inspectPendingTimers = new Set();
const inspectPendingCards = new Set();
const inspectActiveRequests = new Map();
const inspectSourceStates = new Map();
let inspectRetryCounts = new WeakMap();
let inspectPumpTimer = 0;
let inspectPumpAt = 0;

function inspectNow() {
  return window.performance && typeof window.performance.now === "function"
    ? window.performance.now()
    : Date.now();
}

function parseInspectRetryAfter(value) {
  if (value === null || value === undefined || value === "") return 0;
  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.min(INSPECT_RETRY_MAX_DELAY_MS, Math.round(numeric * 1000));
  }
  const timestamp = Date.parse(String(value));
  if (!Number.isFinite(timestamp)) return 0;
  return Math.max(
    0,
    Math.min(INSPECT_RETRY_MAX_DELAY_MS, timestamp - Date.now()),
  );
}

function getInspectSourceState(source) {
  const key = String(source || "unknown");
  let state = inspectSourceStates.get(key);
  if (!state) {
    const local = isLocalMusicSourceValue(key);
    state = {
      active: 0,
      maxConcurrency: local
        ? INSPECT_MAX_CONCURRENCY
        : INSPECT_SOURCE_MAX_CONCURRENCY,
      nextAvailableAt: 0,
      cooldownUntil: 0,
      successStreak: 0,
      failureCount: 0,
    };
    inspectSourceStates.set(key, state);
  }
  return state;
}

function recordInspectSourceSuccess(source) {
  const state = getInspectSourceState(source);
  state.failureCount = 0;
  state.successStreak++;
  if (
    !isLocalMusicSourceValue(source) &&
    state.maxConcurrency < INSPECT_SOURCE_MAX_CONCURRENCY &&
    state.successStreak >= 5
  ) {
    state.maxConcurrency++;
    state.successStreak = 0;
  }
}

function recordInspectSourcePressure(source, requestedDelay = 0) {
  if (isLocalMusicSourceValue(source)) return 0;
  const state = getInspectSourceState(source);
  state.successStreak = 0;
  const now = inspectNow();
  if (now >= state.cooldownUntil) {
    state.failureCount = Math.min(5, state.failureCount + 1);
    state.maxConcurrency = Math.max(
      INSPECT_SOURCE_MIN_CONCURRENCY,
      Math.floor(state.maxConcurrency / 2),
    );
    const exponentialDelay = Math.min(
      INSPECT_RETRY_MAX_DELAY_MS,
      INSPECT_RETRY_BASE_DELAY_MS * 2 ** (state.failureCount - 1),
    );
    const delay = Math.max(
      parsePositiveInt(requestedDelay, 0),
      exponentialDelay + Math.floor(Math.random() * 350),
    );
    state.cooldownUntil = now + delay;
  } else if (requestedDelay > 0) {
    state.cooldownUntil = Math.max(
      state.cooldownUntil,
      now + parsePositiveInt(requestedDelay, 0),
    );
  }
  state.nextAvailableAt = Math.max(state.nextAvailableAt, state.cooldownUntil);
  return Math.max(0, state.cooldownUntil - now);
}

function prepareInspectRetry(card, requestedDelay) {
  if (!card || !card.isConnected) return 0;
  const retries = inspectRetryCounts.get(card) || 0;
  if (retries >= INSPECT_MAX_RETRIES) return 0;
  inspectRetryCounts.set(card, retries + 1);
  card.dataset.inspectRetryAttempt = String(retries + 1);
  return Math.min(
    INSPECT_RETRY_MAX_DELAY_MS,
    Math.max(
      parsePositiveInt(requestedDelay, 0),
      INSPECT_RETRY_BASE_DELAY_MS * 2 ** retries,
    ) + Math.floor(Math.random() * 350),
  );
}

function scheduleInspectRetry(card, delay) {
  if (!card || delay <= 0) return;
  const timer = window.setTimeout(() => {
    inspectPendingTimers.delete(timer);
    if (!card.isConnected) return;
    queueInspectSong(card, 0);
  }, delay);
  inspectPendingTimers.add(timer);
}

function pumpInspectQueue() {
  while (
    inspectActiveRequests.size < INSPECT_MAX_CONCURRENCY &&
    inspectReadyQueue.length > 0
  ) {
    const now = inspectNow();
    let selectedIndex = -1;
    let selectedSource = "";
    let earliestWait = Infinity;

    for (let index = 0; index < inspectReadyQueue.length; index++) {
      const candidate = inspectReadyQueue[index];
      if (!candidate?.isConnected) {
        if (candidate) {
          delete candidate.dataset.inspectPending;
          inspectPendingCards.delete(candidate);
        }
        inspectReadyQueue.splice(index, 1);
        index--;
        continue;
      }

      const source = candidate.dataset.source || "unknown";
      const state = getInspectSourceState(source);
      if (state.active >= state.maxConcurrency) continue;
      const availableAt = Math.max(
        state.cooldownUntil,
        state.nextAvailableAt,
      );
      if (availableAt > now) {
        earliestWait = Math.min(earliestWait, availableAt - now);
        continue;
      }
      selectedIndex = index;
      selectedSource = source;
      break;
    }

    if (selectedIndex < 0) {
      if (Number.isFinite(earliestWait)) {
        scheduleInspectPump(earliestWait);
      }
      return;
    }

    const card = inspectReadyQueue.splice(selectedIndex, 1)[0];
    const state = getInspectSourceState(selectedSource);
    const controller = new AbortController();
    inspectActiveRequests.set(controller, {
      card,
      source: selectedSource,
    });
    state.active++;
    state.nextAvailableAt = now + INSPECT_REQUEST_DELAY_MS;
    setSongInspectLoading(card, true);
    void inspectSong(card, controller);
  }
}

function scheduleInspectPump(delay = 0) {
  const now = inspectNow();
  const at = now + Math.max(0, delay);
  if (inspectPumpTimer && inspectPumpAt <= at) return;
  if (inspectPumpTimer) {
    window.clearTimeout(inspectPumpTimer);
  }
  inspectPumpAt = at;
  inspectPumpTimer = window.setTimeout(() => {
    inspectPumpTimer = 0;
    inspectPumpAt = 0;
    pumpInspectQueue();
  }, Math.max(0, delay));
}

function finishInspectSong(controller) {
  const task = inspectActiveRequests.get(controller);
  if (!task) return;
  inspectActiveRequests.delete(controller);
  inspectPendingCards.delete(task.card);
  const state = getInspectSourceState(task.source);
  state.active = Math.max(0, state.active - 1);
  pumpInspectQueue();
}

function cancelPendingSongInspections() {
  inspectPendingTimers.forEach((timer) => window.clearTimeout(timer));
  inspectPendingTimers.clear();

  inspectPendingCards.forEach((card) => {
    delete card.dataset.inspectPending;
  });
  inspectPendingCards.clear();
  inspectReadyQueue.length = 0;
  inspectRetryCounts = new WeakMap();

  if (inspectPumpTimer) {
    window.clearTimeout(inspectPumpTimer);
    inspectPumpTimer = 0;
    inspectPumpAt = 0;
  }

  inspectActiveRequests.forEach((task, controller) => {
    const card = task.card;
    delete card.dataset.inspectPending;
    setSongInspectLoading(card, false);
    controller.abort();
  });
  inspectActiveRequests.clear();
  inspectSourceStates.forEach((state) => {
    state.active = 0;
  });
}

function queueInspectSong(card, delay = 0) {
  if (
    !card ||
    !card.isConnected
  ) {
    return;
  }
  const inspectKey = [
    card.dataset.source || "",
    card.dataset.id || "",
    card.dataset.extra || "",
  ].join(":");
  if (card.dataset.inspectKey !== inspectKey) {
    card.dataset.inspectKey = inspectKey;
    delete card.dataset.inspectCompleted;
    delete card.dataset.inspectRetryable;
    delete card.dataset.autoSwitchRetryable;
    inspectRetryCounts.delete(card);
  }
  if (card.dataset.inspectPending === "1") return;
  if (card.dataset.inspectCompleted === "1") return;

  card.dataset.inspectPending = "1";
  inspectPendingCards.add(card);
  if (delay <= 0) {
    inspectReadyQueue.push(card);
    scheduleInspectPump(0);
    return;
  }
  const timer = window.setTimeout(() => {
    inspectPendingTimers.delete(timer);
    if (!card.isConnected) {
      inspectPendingCards.delete(card);
      delete card.dataset.inspectPending;
      return;
    }
    inspectReadyQueue.push(card);
    scheduleInspectPump(0);
  }, Math.max(0, delay));
  inspectPendingTimers.add(timer);
}

const QR_LOGIN_SOURCE_LABELS = {
  netease: "网易云音乐",
  qq: "QQ音乐",
  qq_wx: "QQ音乐微信",
  kugou: "酷狗音乐",
  bilibili: "Bilibili",
  soda: "汽水音乐",
};
const QR_LOGIN_COOKIE_SOURCES = {
  qq_wx: "qq",
};
const QR_LOGIN_POLL_INTERVAL_MS = {
  soda: 2000,
};

let qrLoginState = {
  source: "",
  key: "",
  baseKey: "",
  pollTimer: 0,
  pollBusy: false,
  smsBusy: false,
  sms: {
    encryptUID: "",
    verifyParams: "",
    codeSent: false,
    mode: "",
    upSMSMobile: "",
    upSMSContent: "",
  },
};

function qrLoginSourceLabel(source) {
  return QR_LOGIN_SOURCE_LABELS[source] || source;
}

function qrLoginCookieSource(source) {
  return QR_LOGIN_COOKIE_SOURCES[source] || source;
}

function clearQRLoginPoll() {
  if (qrLoginState.pollTimer) {
    window.clearInterval(qrLoginState.pollTimer);
    qrLoginState.pollTimer = 0;
  }
  qrLoginState.pollBusy = false;
}

function setQRLoginStatus(message, type = "") {
  const el = document.getElementById("qrLoginStatus");
  if (!el) return;
  el.textContent = message || "";
  el.className = "qr-login-status" + (type ? ` ${type}` : "");
}

function setQRLoginLoading(show, message = "正在生成二维码...") {
  const el = document.getElementById("qrLoginLoading");
  if (!el) return;
  el.textContent = message;
  el.style.display = show ? "flex" : "none";
}

function resetQRLoginSMSView() {
  const panel = document.getElementById("qrLoginSMSPanel");
  const input = document.getElementById("qrLoginSMSCode");
  const sendBtn = document.getElementById("qrLoginSendSMSBtn");
  const validateBtn = document.getElementById("qrLoginValidateSMSBtn");
  if (panel) panel.style.display = "none";
  if (input) {
    if (!input.dataset.qrSmsBound) {
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") validateSodaSMSCode();
      });
      input.dataset.qrSmsBound = "true";
    }
    input.value = "";
    input.disabled = false;
    input.style.display = "";
  }
  if (sendBtn) {
    sendBtn.disabled = false;
    sendBtn.textContent = "发送验证码";
  }
  if (validateBtn) {
    validateBtn.disabled = false;
    validateBtn.style.display = "";
    validateBtn.textContent = "确认登录";
  }
}

function qrLoginResultExtra(result) {
  const extra = result?.extra || result?.Extra || {};
  return extra && typeof extra === "object" ? extra : {};
}

function qrLoginExtraFlag(extra, key) {
  return String(extra?.[key] || "").toLowerCase() === "true";
}

function resetQRLoginView(source) {
  const title = document.getElementById("qrLoginTitle");
  const canvas = document.getElementById("qrLoginCanvas");
  const image = document.getElementById("qrLoginImage");
  if (title) title.textContent = `${qrLoginSourceLabel(source)}扫码登录`;
  if (canvas) canvas.style.display = "none";
  if (image) {
    image.style.display = "none";
    image.removeAttribute("src");
  }
  setQRLoginLoading(true);
  setQRLoginStatus(
    source === "qq_wx" ? "请使用微信扫码登录" : "请使用对应音乐 App 扫码登录",
  );
  resetQRLoginSMSView();
}

function closeQRLoginModal() {
  clearQRLoginPoll();
  resetQRLoginSMSView();
  const modal = document.getElementById("qrLoginModal");
  if (modal) modal.style.display = "none";
}

function restartQRLogin() {
  if (!qrLoginState.source) return;
  startQRLogin(qrLoginState.source);
}

function startQRLogin(source) {
  source = String(source || "").trim();
  if (!QR_LOGIN_SOURCE_LABELS[source]) {
    showToast(
      "扫码登录不可用",
      `${source || "当前平台"}暂不支持扫码登录`,
      "warning",
    );
    return;
  }

  clearQRLoginPoll();
  qrLoginState = {
    source,
    key: "",
    baseKey: "",
    pollTimer: 0,
    pollBusy: false,
    smsBusy: false,
    sms: {
      encryptUID: "",
      verifyParams: "",
      codeSent: false,
      mode: "",
      upSMSMobile: "",
      upSMSContent: "",
    },
  };
  const modal = document.getElementById("qrLoginModal");
  if (modal) modal.style.display = "flex";
  resetQRLoginView(source);

  fetch(`${API_ROOT}/qr_login/${encodeURIComponent(source)}`, {
    method: "POST",
  })
    .then(async (response) => {
      const data = await response.json().catch(() => null);
      if (handleConfigAuthResponse(response, data)) {
        return null;
      }
      if (!response.ok || !data) {
        throw new Error((data && data.error) || "二维码创建失败");
      }
      return data;
    })
    .then((session) => {
      if (!session) return;
      qrLoginState.key = String(session.key || "");
      qrLoginState.baseKey = qrLoginState.key;
      renderQRLoginSession(session);
      setQRLoginStatus(
        source === "qq_wx"
          ? "二维码已生成，请打开微信扫码"
          : "二维码已生成，请打开 App 扫码",
      );
      const pollInterval = QR_LOGIN_POLL_INTERVAL_MS[source] || 2200;
      pollQRLogin();
      qrLoginState.pollTimer = window.setInterval(pollQRLogin, pollInterval);
    })
    .catch((error) => {
      setQRLoginLoading(false);
      setQRLoginStatus(error.message || "二维码创建失败", "error");
      showToast("二维码创建失败", error.message || "请稍后重试", "error");
    });
}

function renderQRLoginSession(session) {
  const canvas = document.getElementById("qrLoginCanvas");
  const image = document.getElementById("qrLoginImage");
  const imageURL = String(session.image_url || session.imageURL || "").trim();
  const loginURL = String(session.url || session.URL || "").trim();

  if (imageURL && image) {
    image.src = imageURL;
    image.style.display = "block";
    if (canvas) canvas.style.display = "none";
    setQRLoginLoading(false);
    return;
  }

  if (!loginURL || !canvas) {
    throw new Error("二维码内容为空");
  }

  drawQRCodeToCanvas(loginURL, canvas);
  canvas.style.display = "block";
  if (image) image.style.display = "none";
  setQRLoginLoading(false);
}

function cookieFromQRLoginResult(result) {
  const direct = String(result?.cookie || "").trim();
  if (direct) return direct;
  const cookies = result?.cookies;
  if (!cookies || typeof cookies !== "object") return "";
  return Object.keys(cookies)
    .filter(
      (key) => String(key || "").trim() && String(cookies[key] || "").trim(),
    )
    .sort()
    .map((key) => `${key}=${cookies[key]}`)
    .join("; ");
}

function handleQRLoginSuccess(result) {
  clearQRLoginPoll();
  const cookie = cookieFromQRLoginResult(result);
  const input = document.getElementById(
    `cookie-${qrLoginCookieSource(qrLoginState.source)}`,
  );
  if (input && cookie) input.value = cookie;
  setQRLoginStatus("登录成功，Cookie 已保存", "success");
  showToast(
    "扫码登录成功",
    `${qrLoginSourceLabel(qrLoginState.source)} Cookie 已保存`,
    "success",
  );
  window.setTimeout(closeQRLoginModal, 900);
}

function showSodaSMSLogin(result) {
  clearQRLoginPoll();
  const extra = qrLoginResultExtra(result);
  const upSMSMobile = String(extra.up_sms_mobile || "").trim();
  const upSMSContent = String(extra.up_sms_content || "").trim();
  const smsMode =
    qrLoginExtraFlag(extra, "need_user_sms") ||
    String(extra.sms_mode || "").toLowerCase() === "up"
      ? "up"
      : "";
  qrLoginState.sms = {
    encryptUID: String(extra.encrypt_uid || qrLoginState.sms.encryptUID || ""),
    verifyParams: String(
      extra.verify_params || qrLoginState.sms.verifyParams || "",
    ),
    codeSent:
      qrLoginExtraFlag(extra, "need_sms_code") || qrLoginState.sms.codeSent,
    mode: smsMode || qrLoginState.sms.mode || "",
    upSMSMobile: upSMSMobile || qrLoginState.sms.upSMSMobile || "",
    upSMSContent: upSMSContent || qrLoginState.sms.upSMSContent || "",
  };
  const panel = document.getElementById("qrLoginSMSPanel");
  const input = document.getElementById("qrLoginSMSCode");
  const sendBtn = document.getElementById("qrLoginSendSMSBtn");
  const validateBtn = document.getElementById("qrLoginValidateSMSBtn");
  if (panel) panel.style.display = "block";
  if (sendBtn) sendBtn.disabled = false;
  if (validateBtn) validateBtn.disabled = false;

  const mobile = String(extra.mobile || "").trim();
  if (qrLoginState.sms.mode === "up") {
    if (input) {
      input.value = "";
      input.disabled = true;
      input.style.display = "none";
    }
    if (validateBtn) validateBtn.style.display = "none";
    if (sendBtn) sendBtn.textContent = "我已发送";
    const target = qrLoginState.sms.upSMSMobile || "指定号码";
    const content = qrLoginState.sms.upSMSContent || "指定内容";
    const from = mobile ? `请使用绑定手机号 ${mobile} ` : "请使用绑定手机号 ";
    setQRLoginStatus(
      `${from}发送短信 ${content} 到 ${target}，发送后点击“我已发送”`,
      "warning",
    );
    return;
  }
  if (qrLoginState.sms.codeSent) {
    setQRLoginStatus(
      mobile
        ? `验证码已发送至 ${mobile}，请输入后确认`
        : "验证码已发送，请输入后确认",
      "warning",
    );
    if (input) input.focus();
    return;
  }

  setQRLoginStatus(
    mobile
      ? `扫码成功，请点击发送验证码到 ${mobile}`
      : "扫码成功，请点击发送验证码",
    "warning",
  );
}

function sodaSMSActionKey(action, code = "") {
  const token = String(qrLoginState.baseKey || qrLoginState.key || "").trim();
  const encryptUID = String(qrLoginState.sms.encryptUID || "").trim();
  const verifyParams = String(qrLoginState.sms.verifyParams || "").trim();
  if (!token || !encryptUID) return "";
  const parts = [token, action, encryptUID, verifyParams];
  if (action === "validate") parts.push(code);
  return parts.join("|");
}

function fetchQRLoginCheck(source, key) {
  return fetch(
    `${API_ROOT}/qr_login/${encodeURIComponent(source)}?key=${encodeURIComponent(key)}`,
  ).then(async (response) => {
    const data = await response.json().catch(() => null);
    if (handleConfigAuthResponse(response, data)) {
      return null;
    }
    if (!response.ok || !data) {
      throw new Error((data && data.error) || "登录状态检查失败");
    }
    return data;
  });
}

function sendSodaSMSCode() {
  if (qrLoginState.source !== "soda" || qrLoginState.smsBusy) return;
  const isUpSMS = qrLoginState.sms.mode === "up";
  const key = sodaSMSActionKey(isUpSMS ? "up_sms" : "send_code");
  if (!key) {
    setQRLoginStatus("缺少短信验证参数，请刷新二维码重试", "error");
    return;
  }

  qrLoginState.smsBusy = true;
  const sendBtn = document.getElementById("qrLoginSendSMSBtn");
  if (sendBtn) {
    sendBtn.disabled = true;
    sendBtn.textContent = isUpSMS ? "确认中..." : "发送中...";
  }
  setQRLoginStatus(isUpSMS ? "正在确认上行短信..." : "正在发送验证码...");

  fetchQRLoginCheck("soda", key)
    .then((result) => {
      if (!result) return;
      const status = String(result.status || "");
      if (status === "success") {
        handleQRLoginSuccess(result);
        return;
      }
      if (status === "failed") {
        setQRLoginStatus(
          String(result.message || "").trim() ||
            (isUpSMS ? "上行短信确认失败" : "验证码发送失败"),
          "error",
        );
        return;
      }
      showSodaSMSLogin(result);
    })
    .catch((error) => {
      setQRLoginStatus(
        error.message || (isUpSMS ? "上行短信确认失败" : "验证码发送失败"),
        "error",
      );
    })
    .finally(() => {
      qrLoginState.smsBusy = false;
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = isUpSMS ? "我已发送" : "重新发送";
      }
    });
}

function validateSodaSMSCode() {
  if (qrLoginState.source !== "soda" || qrLoginState.smsBusy) return;
  const input = document.getElementById("qrLoginSMSCode");
  const code = String(input?.value || "").trim();
  if (!code) {
    setQRLoginStatus("请输入验证码", "warning");
    if (input) input.focus();
    return;
  }
  const key = sodaSMSActionKey("validate", code);
  if (!key) {
    setQRLoginStatus("缺少短信验证参数，请刷新二维码重试", "error");
    return;
  }

  qrLoginState.smsBusy = true;
  const validateBtn = document.getElementById("qrLoginValidateSMSBtn");
  if (validateBtn) {
    validateBtn.disabled = true;
    validateBtn.textContent = "验证中...";
  }
  setQRLoginStatus("正在验证...");

  fetchQRLoginCheck("soda", key)
    .then((result) => {
      if (!result) return;
      const status = String(result.status || "");
      if (status === "success") {
        handleQRLoginSuccess(result);
        return;
      }
      setQRLoginStatus(
        String(result.message || "").trim() || "验证码错误，请重试",
        status === "failed" ? "error" : "warning",
      );
    })
    .catch((error) => {
      setQRLoginStatus(error.message || "验证码验证失败", "error");
    })
    .finally(() => {
      qrLoginState.smsBusy = false;
      if (validateBtn) {
        validateBtn.disabled = false;
        validateBtn.textContent = "确认登录";
      }
    });
}

function pollQRLogin() {
  if (!qrLoginState.source || !qrLoginState.key || qrLoginState.pollBusy)
    return;
  qrLoginState.pollBusy = true;

  fetchQRLoginCheck(qrLoginState.source, qrLoginState.key)
    .then((result) => {
      if (!result) return;
      const status = String(result.status || "");
      const message = String(result.message || "").trim();
      if (status === "success") {
        handleQRLoginSuccess(result);
        return;
      }
      if (status === "scanned") {
        const extra = qrLoginResultExtra(result);
        if (
          qrLoginState.source === "soda" &&
          qrLoginExtraFlag(extra, "need_sms")
        ) {
          showSodaSMSLogin(result);
          return;
        }
        setQRLoginStatus(message || "已扫码，请在手机上确认", "warning");
        return;
      }
      if (status === "waiting") {
        setQRLoginStatus(message || "等待扫码中");
        return;
      }
      if (status === "expired") {
        clearQRLoginPoll();
        setQRLoginStatus(message || "二维码已过期，请刷新", "warning");
        return;
      }
      clearQRLoginPoll();
      setQRLoginStatus(message || "登录失败，请刷新重试", "error");
    })
    .catch((error) => {
      clearQRLoginPoll();
      setQRLoginStatus(error.message || "登录状态检查失败", "error");
    })
    .finally(() => {
      qrLoginState.pollBusy = false;
    });
}

function qrUtf8Bytes(text) {
  if (window.TextEncoder) {
    return Array.from(new TextEncoder().encode(text));
  }
  return Array.from(unescape(encodeURIComponent(text)), (ch) =>
    ch.charCodeAt(0),
  );
}

function qrAppendBits(bits, value, length) {
  for (let i = length - 1; i >= 0; i--) {
    bits.push(((value >>> i) & 1) !== 0);
  }
}

const QR_VERSION_SPECS = [
  null,
  { data: 19, ecc: 7, blocks: 1, align: [] },
  { data: 34, ecc: 10, blocks: 1, align: [6, 18] },
  { data: 55, ecc: 15, blocks: 1, align: [6, 22] },
  { data: 80, ecc: 20, blocks: 1, align: [6, 26] },
  { data: 108, ecc: 26, blocks: 1, align: [6, 30] },
  { data: 136, ecc: 18, blocks: 2, align: [6, 34] },
];

function qrPickVersion(byteLength) {
  for (let version = 1; version < QR_VERSION_SPECS.length; version++) {
    if (
      byteLength <= Math.floor((QR_VERSION_SPECS[version].data * 8 - 12) / 8)
    ) {
      return version;
    }
  }
  throw new Error("二维码内容过长，请刷新重试");
}

function qrGfMul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = ((z << 1) ^ ((z >>> 7) * 0x11d)) & 0xff;
    if (((y >>> i) & 1) !== 0) z ^= x;
  }
  return z;
}

function qrRsGenerator(degree) {
  const result = new Array(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = qrGfMul(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = qrGfMul(root, 2);
  }
  return result;
}

function qrRsRemainder(data, generator) {
  const result = new Array(generator.length).fill(0);
  data.forEach((value) => {
    const factor = value ^ result.shift();
    result.push(0);
    for (let i = 0; i < result.length; i++) {
      result[i] ^= qrGfMul(generator[i], factor);
    }
  });
  return result;
}

function qrCodewords(text) {
  const bytes = qrUtf8Bytes(text);
  const version = qrPickVersion(bytes.length);
  const spec = QR_VERSION_SPECS[version];
  const bits = [];
  qrAppendBits(bits, 0x4, 4);
  qrAppendBits(bits, bytes.length, 8);
  bytes.forEach((value) => qrAppendBits(bits, value, 8));
  const maxBits = spec.data * 8;
  if (bits.length > maxBits) throw new Error("二维码内容过长");
  for (let i = 0, n = Math.min(4, maxBits - bits.length); i < n; i++)
    bits.push(false);
  while (bits.length % 8 !== 0) bits.push(false);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0;
    for (let j = 0; j < 8; j++) value = (value << 1) | (bits[i + j] ? 1 : 0);
    data.push(value);
  }
  for (let pad = 0xec; data.length < spec.data; pad ^= 0xfd) {
    data.push(pad);
  }

  const generator = qrRsGenerator(spec.ecc);
  const blockLen = spec.data / spec.blocks;
  const blocks = [];
  for (let i = 0; i < spec.blocks; i++) {
    const block = data.slice(i * blockLen, (i + 1) * blockLen);
    blocks.push({ data: block, ecc: qrRsRemainder(block, generator) });
  }

  const result = [];
  for (let i = 0; i < blockLen; i++) {
    blocks.forEach((block) => result.push(block.data[i]));
  }
  for (let i = 0; i < spec.ecc; i++) {
    blocks.forEach((block) => result.push(block.ecc[i]));
  }
  return { version, codewords: result };
}

function qrSetModule(qr, x, y, dark, fixed = false) {
  if (x < 0 || y < 0 || x >= qr.size || y >= qr.size) return;
  qr.modules[y][x] = !!dark;
  if (fixed) qr.fixed[y][x] = true;
}

function qrAddFinder(qr, cx, cy) {
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      qrSetModule(qr, cx + dx, cy + dy, dist !== 2 && dist !== 4, true);
    }
  }
}

function qrAddAlignment(qr, cx, cy) {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      qrSetModule(qr, cx + dx, cy + dy, dist === 0 || dist === 2, true);
    }
  }
}

function qrFormatBits(mask) {
  const data = (1 << 3) | mask;
  let bits = data << 10;
  for (let i = 14; i >= 10; i--) {
    if (((bits >>> i) & 1) !== 0) bits ^= 0x537 << (i - 10);
  }
  return ((data << 10) | (bits & 0x3ff)) ^ 0x5412;
}

function qrPlaceFormat(qr, mask) {
  const bits = qrFormatBits(mask);
  const n = qr.size;
  for (let i = 0; i <= 5; i++)
    qrSetModule(qr, 8, i, ((bits >>> i) & 1) !== 0, true);
  qrSetModule(qr, 8, 7, ((bits >>> 6) & 1) !== 0, true);
  qrSetModule(qr, 8, 8, ((bits >>> 7) & 1) !== 0, true);
  qrSetModule(qr, 7, 8, ((bits >>> 8) & 1) !== 0, true);
  for (let i = 9; i < 15; i++)
    qrSetModule(qr, 14 - i, 8, ((bits >>> i) & 1) !== 0, true);
  for (let i = 0; i < 8; i++)
    qrSetModule(qr, n - 1 - i, 8, ((bits >>> i) & 1) !== 0, true);
  for (let i = 8; i < 15; i++)
    qrSetModule(qr, 8, n - 15 + i, ((bits >>> i) & 1) !== 0, true);
  qrSetModule(qr, 8, n - 8, true, true);
}

function qrBuildMatrix(text) {
  const { version, codewords } = qrCodewords(text);
  const size = 17 + version * 4;
  const qr = {
    size,
    modules: Array.from({ length: size }, () => new Array(size).fill(false)),
    fixed: Array.from({ length: size }, () => new Array(size).fill(false)),
  };
  qrAddFinder(qr, 3, 3);
  qrAddFinder(qr, size - 4, 3);
  qrAddFinder(qr, 3, size - 4);
  for (let i = 8; i < size - 8; i++) {
    qrSetModule(qr, i, 6, i % 2 === 0, true);
    qrSetModule(qr, 6, i, i % 2 === 0, true);
  }
  QR_VERSION_SPECS[version].align.forEach((cy) => {
    QR_VERSION_SPECS[version].align.forEach((cx) => {
      if (!qr.fixed[cy][cx]) qrAddAlignment(qr, cx, cy);
    });
  });
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      qrSetModule(qr, 8, i, false, true);
      qrSetModule(qr, i, 8, false, true);
    }
  }
  for (let i = 0; i < 8; i++) qrSetModule(qr, size - 1 - i, 8, false, true);
  for (let i = 0; i < 7; i++) qrSetModule(qr, 8, size - 1 - i, false, true);
  qrSetModule(qr, 8, size - 8, true, true);

  const bits = [];
  codewords.forEach((value) => qrAppendBits(bits, value, 8));
  let bitIndex = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let vert = 0; vert < size; vert++) {
      const y = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        if (qr.fixed[y][x]) continue;
        let dark = bitIndex < bits.length ? bits[bitIndex] : false;
        bitIndex++;
        if ((x + y) % 2 === 0) dark = !dark;
        qrSetModule(qr, x, y, dark, false);
      }
    }
    upward = !upward;
  }
  qrPlaceFormat(qr, 0);
  return qr;
}

function drawQRCodeToCanvas(text, canvas) {
  const qr = qrBuildMatrix(text);
  const logicalSize = 260;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = logicalSize * dpr;
  canvas.height = logicalSize * dpr;
  canvas.style.width = `${logicalSize}px`;
  canvas.style.height = `${logicalSize}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, logicalSize, logicalSize);
  const border = 4;
  const scale = Math.max(1, Math.floor(logicalSize / (qr.size + border * 2)));
  const offset =
    Math.floor((logicalSize - (qr.size + border * 2) * scale) / 2) +
    border * scale;
  ctx.fillStyle = "#0f172a";
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.modules[y][x])
        ctx.fillRect(offset + x * scale, offset + y * scale, scale, scale);
    }
  }
}

async function checkAppUpdate(options = {}) {
  const status = document.getElementById("updateCheckStatus");
  const repoURL =
    options.repoURL || webSettings.updateRepoUrl || DEFAULT_UPDATE_REPO_URL;
  // 版本检测默认与镜像并发竞速，谁先返回用谁；不绑定下载侧的 webSettings.githubProxyEnabled。
  const proxyEnabled = options.proxyEnabled ?? true;
  const proxyURL =
    options.proxyURL || webSettings.githubProxyUrl || DEFAULT_GITHUB_PROXY_URL;
  const params = new URLSearchParams({
    repo: repoURL,
    use_proxy: proxyEnabled ? "1" : "0",
    proxy: proxyURL,
  });

  if (status) {
    status.textContent = "正在检查...";
    status.className = "setting-inline-status";
  }
  try {
    const response = await fetch(
      `${API_ROOT}/app_update/check?${params.toString()}`,
    );
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || payload.error) {
      throw new Error((payload && payload.error) || "检查更新失败");
    }
    if (status) {
      status.textContent = payload.status_text || (payload.update_available
        ? `发现新版本 v${payload.latest_version}`
        : `已是最新版本 v${payload.current_version}`);
      status.className = `setting-inline-status ${payload.update_available ? "success" : ""}`;
    }
    if (options.bannerOnly) {
      if (payload.update_available) showUpdateBanner(payload);
    } else if (payload.update_available || options.showNoUpdate) {
      openUpdateModal(payload);
    }
    return payload;
  } catch (error) {
    if (status) {
      status.textContent = error.message || "检查更新失败";
      status.className = "setting-inline-status error";
    }
    if (!options.silent) {
      showToast("检查更新失败", error.message || "检查更新失败", "error");
    }
    return null;
  }
}

const APP_VERSION_STORAGE_KEY = "musicdl:app_version";

// 版本号变了就刷新界面上的版本文案（关于面板标题、检查状态）。
function updateVersionLabels(version) {
  const label = version ? `v${version}` : "";
  if (!label) return;
  const title = document.getElementById("appUpdateTitle");
  if (title && /^关于 TvT Music/.test(title.textContent || "")) {
    title.textContent = `关于 TvT Music ${label}`;
  }
}

// 启动时比对「当前运行的版本」与「上次记录的版本」：
// 刚升级完（两者不同）就清掉旧的检查时间与忽略记录，重新去仓库拉一次版本，
// 避免升级后界面还停在旧版本、或还提示有新版本。
async function syncAppVersionOnBoot() {
  let running = "";
  try {
    const response = await fetch(`${API_ROOT}/app_version`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (response.ok) {
      const data = await response.json().catch(() => null);
      running = String((data && data.version) || "").replace(/^v/i, "");
    }
  } catch (_) {
    return;
  }
  if (!running) return;

  let previous = "";
  try {
    previous = localStorage.getItem(APP_VERSION_STORAGE_KEY) || "";
  } catch (_) {}

  if (previous && previous !== running) {
    try {
      localStorage.setItem("musicdl:update_checked_at", "0");
      localStorage.removeItem("musicdl:update_dismissed_version");
    } catch (_) {}
    const banner = document.getElementById("appUpdateBanner");
    if (banner) banner.remove();
    updateVersionLabels(running);
    showToast("已更新", `当前版本 v${running}`, "success", 4000);
  }

  try {
    localStorage.setItem(APP_VERSION_STORAGE_KEY, running);
  } catch (_) {}
}
async function maybeAutoCheckUpdate() {
  if (!webSettings.autoCheckUpdate) return;

  // 服务端每 6 小时查一次仓库并缓存。刚启动/刚升级时缓存可能还没建立，
  // 所以这里最多等约 18 秒，拿到结果再决定是否提醒，避免漏报。
  let cached = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    cached = await fetchCachedUpdate();
    if (cached) break;
    await new Promise(resolve => setTimeout(resolve, attempt === 0 ? 3000 : 5000));
    if (!webSettings.autoCheckUpdate) return;
  }
  if (cached && cached.update_available) {
    showUpdateBanner(cached);
    return;
  }

  const key = "musicdl:update_checked_at";
  const now = Date.now();
  try {
    const last = Number(localStorage.getItem(key) || "0");
    if (Number.isFinite(last) && now - last < 6 * 60 * 60 * 1000) {
      return;
    }
    localStorage.setItem(key, String(now));
  } catch (_) {}
  const payload = await checkAppUpdate({ silent: true, bannerOnly: true });
  if (payload && payload.update_available) showUpdateBanner(payload);
}

let updateRequestPromise = null;
async function fetchCachedUpdate() {
  if (updateRequestPromise) return updateRequestPromise;
  updateRequestPromise = (async () => {
    try {
      const response = await fetch(`${API_ROOT}/app_update/latest`, {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) return null;
      const payload = await response.json().catch(() => null);
      if (!payload || !payload.ready) return null;
      return payload;
    } catch (_) {
      return null;
    }
  })();
  return updateRequestPromise;
}

function updateDismissedVersion() {
  try {
    return localStorage.getItem("musicdl:update_dismissed_version") || "";
  } catch (_) {
    return "";
  }
}

function showUpdateBanner(info) {
  if (!info || !info.update_available) return;
  const latest = String(info.latest_version || "");
  const current = String(info.current_version || "");
  if (!latest || latest === updateDismissedVersion()) return;
  const previous = document.getElementById("appUpdateBanner");
  if (previous) previous.remove();

  const banner = document.createElement("div");
  banner.id = "appUpdateBanner";
  banner.className = "app-update-toast";
  banner.setAttribute("role", "status");

  const dot = document.createElement("span");
  dot.className = "app-update-toast-dot";

  const body = document.createElement("div");
  body.className = "app-update-toast-body";
  const title = document.createElement("div");
  title.className = "app-update-toast-title";
  title.textContent = `有新版本 v${latest}`;
  const desc = document.createElement("div");
  desc.className = "app-update-toast-desc";
  desc.textContent = `当前 v${current || "-"} · 可直接升级`;
  body.append(title, desc);

  const actions = document.createElement("div");
  actions.className = "app-update-toast-actions";

  const later = document.createElement("button");
  later.type = "button";
  later.className = "app-update-toast-btn ghost";
  later.textContent = "稍后";
  later.addEventListener("click", () => banner.remove());

  const upgrade = document.createElement("button");
  upgrade.type = "button";
  upgrade.className = "app-update-toast-btn primary";
  upgrade.textContent = "升级";
  upgrade.addEventListener("click", () => {
    banner.remove();
    openUpdateModal(info);
  });

  actions.append(later, upgrade);
  banner.append(dot, body, actions);
  document.body.appendChild(banner);
}
// 把发布说明里的 Markdown 粗文本渲染成简洁条目：## 作为分组标题，- 作为列表项。
function renderUpdateNotes(rawBody) {
  const box = document.getElementById("appUpdateNotes");
  if (!box) return;
  const text = String(rawBody || "").replace(/\r\n/g, "\n").trim();
  box.replaceChildren();
  if (!text) {
    box.hidden = true;
    return;
  }
  let list = null;
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      const heading = document.createElement("div");
      heading.className = "app-update-notes-heading";
      heading.textContent = line.replace(/^#+\s*/, "");
      box.appendChild(heading);
      list = null;
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      if (!list) {
        list = document.createElement("ul");
        box.appendChild(list);
      }
      const item = document.createElement("li");
      item.textContent = line.replace(/^[-*]\s+/, "").replace(/`/g, "");
      list.appendChild(item);
      continue;
    }
    const para = document.createElement("p");
    para.textContent = line.replace(/`/g, "");
    box.appendChild(para);
    list = null;
  }
  box.hidden = box.childElementCount === 0;
}

function openUpdateModal(updateInfo = null) {
  const modal = document.getElementById("appUpdateModal");
  if (!modal) return;

  if (updateInfo) {
    modal.dataset.rawDownloadUrl =
      updateInfo.download_url || updateInfo.release_url || "";
    modal.dataset.downloadUrl =
      updateInfo.proxied_url ||
      updateInfo.download_url ||
      updateInfo.release_url ||
      "";
    modal.dataset.releaseUrl = updateInfo.release_url || "";
    const title = document.getElementById("appUpdateTitle");
    const summary = document.getElementById("appUpdateSummary");
    if (title) {
      title.textContent = `关于 TvT Music v${updateInfo.current_version || "-"}`;
    }
    if (summary) {
      summary.textContent = `当前版本 v${updateInfo.current_version || "-"}，GitHub 最新版本 v${updateInfo.latest_version || "-"}`;
    }
    renderUpdateNotes(updateInfo.body);
  }

  modal.style.display = "flex";
}

async function openAboutAppModal() {
  const title = document.getElementById("appUpdateTitle");
  if (title) title.textContent = "关于 TvT Music";
  const summary = document.getElementById("appUpdateSummary");
  if (summary) summary.textContent = "正在读取 GitHub 版本信息...";
  openUpdateModal();
  await checkAppUpdate({ showNoUpdate: true, silent: true });
}

function closeUpdateModal() {
  const modal = document.getElementById("appUpdateModal");
  if (modal) modal.style.display = "none";
}

// ==========================================
// 下载记录
// ==========================================

let downloadQueuePage = 1;
let downloadQueueLoading = false;
let downloadQueueLastPoll = 0;
let downloadQueueRenderKey = "";
let downloadQueueFilter = "";
let downloadManagerTab = "queue";

function createDownloadRequestID() {
  const cryptoAPI = globalThis.crypto;
  if (typeof cryptoAPI?.randomUUID === "function") return cryptoAPI.randomUUID();

  const bytes = new Uint8Array(16);
  if (typeof cryptoAPI?.getRandomValues === "function") {
    cryptoAPI.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function enqueueDownloadURLs(urls) {
  const songs = urls.map(raw => {
    const params = new URL(raw, window.location.href).searchParams;
    return Object.fromEntries(["id", "source", "name", "artist", "album", "cover", "extra"].map(key => [key, params.get(key) || ""]).concat([["embed", params.get("embed") === "1"]]));
  });
  const response = await fetch(`${API_ROOT}/api/downloads/queue`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
    body: JSON.stringify({ request_id: createDownloadRequestID(), songs }),
  });
  const data = await response.json().catch(() => null);
  if (handleLocalDownloadAuthResponse(response, data)) {
    throw new Error((data && data.error) || "请先登录后再下载到本地目录");
  }
  if (!response.ok || !data || data.error) throw new Error((data && data.error) || "加入队列失败");
  void loadDownloadQueue();
  return data;
}

async function switchDownloadManagerTab(tab) {
  downloadManagerTab = tab;
  document.getElementById("download-queue-panel").hidden = tab !== "queue";
  document.getElementById("download-history-panel").hidden = tab !== "history";
  document.querySelectorAll("[data-download-tab]").forEach(button => {
    button.setAttribute("aria-selected", String(button.dataset.downloadTab === tab));
  });
  if (tab === "queue") await loadDownloadQueue();
  else await loadDownloadRecordsPage(1);
}

async function loadDownloadQueue(page = downloadQueuePage) {
  if (downloadQueueLoading) return;
  downloadQueueLoading = true;
  downloadQueueLastPoll = Date.now();
  const list = document.getElementById("download-queue-list");
  const summary = document.getElementById("download-queue-summary");
  try {
    const params = new URLSearchParams({page: String(page), status: downloadQueueFilter});
    const response = await fetch(`${API_ROOT}/api/downloads/queue?${params}`, {cache:"no-store"});
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error || "读取队列失败");
    downloadQueuePage = data.page;
    const c = data.counts || {};
    const active = (c.waiting || 0) + (c.downloading || 0);
    const finished = (c.success || 0) + (c.skipped || 0) + (c.failed || 0) + (c.canceled || 0);
    const total = active + finished;
    setDownloadRecordsButtonState(active ? "downloading" : "idle");
    const badge = document.getElementById("download-queue-badge");
    if (badge) { badge.textContent = active > 999 ? "999+" : active; badge.hidden = !active; }
    if (summary) summary.innerHTML = `<div class="queue-overview"><strong>${finished}<small> / ${total} 已处理</small></strong><span>下载中 ${c.downloading || 0} · 等待 ${c.waiting || 0}</span></div><progress max="${total || 1}" value="${finished}" aria-label="队列总体进度"></progress><div class="queue-outcomes">成功 ${c.success || 0} · 跳过 ${c.skipped || 0} · 失败 ${c.failed || 0} · 已取消 ${c.canceled || 0}</div>`;
    const renderKey = JSON.stringify([data.page, downloadQueueFilter, data.tasks]);
    if (list && renderKey !== downloadQueueRenderKey) {
      downloadQueueRenderKey = renderKey;
      const labels = {waiting:"等待下载", downloading:"正在下载", success:"下载成功", skipped:"已下载，跳过", failed:"下载失败", canceled:"已取消"};
      const errorKinds = {network:"网络异常", timeout:"请求超时", rate:"上游限流", auth:"登录态失效", copyright:"版权缺失", not_found:"资源不存在", disk:"磁盘写入失败", ffmpeg:"缺少外部工具", unknown:"未知错误"};
      list.innerHTML = (data.tasks || []).map(task => {
        // 本地文件已保存仍可能伴随 WebDAV 或元数据失败，不能显示无条件成功。
        const hasWarning = task.Status === "success" && !!String(task.Warning || "").trim();
        const statusClass = hasWarning ? "warning" : task.Status;
        const retrying = task.Status === "waiting" && !!task.NextAttemptAt;
        const statusLabel = hasWarning ? "下载完成，有警告" : retrying ? "等待自动重试" : labels[task.Status] || "未知状态";
        const action = task.Status === "waiting" ? `<button type="button" class="btn-pill queue-secondary-action" onclick="downloadQueueAction(${task.ID},'cancel')">取消</button>` : ["failed","canceled"].includes(task.Status) ? `<button type="button" class="btn-pill queue-secondary-action" onclick="downloadQueueAction(${task.ID},'retry')">重试</button>` : "";
        // reveal 按钮只在任务保存了真实本地路径时可用；直传任务 Path 为空、只有 RemotePath。
        const hasLocalPath = ["success","skipped"].includes(task.Status) && !!String(task.Path || "").trim() && !String(task.Path).startsWith("WebDAV:");
        const reveal = hasLocalPath ? `<button type="button" class="btn-pill queue-reveal-button" data-reveal-download-queue="${task.ID}" onclick="revealDownloadFile('queue',${task.ID})" title="打开文件目录" aria-label="打开文件目录：${escapeHtml(task.Name || "未知歌曲")}"><i class="fa-solid fa-folder-open" aria-hidden="true"></i><span class="download-action-label">打开文件目录</span></button>` : "";
        // 路径展示：本地与云端并存时两行分别展示（RemotePath 为云端，Path 为本地）
        const pathParts = [];
        if (String(task.RemotePath || "").trim() !== "") pathParts.push(task.RemotePath);
        if (String(task.Path || "").trim() !== "") pathParts.push(task.Path);
        const detail = task.Error || task.Warning || (pathParts.join(" | ") || (task.Status === "downloading"
          ? (webSettings.webdavEnabled && webSettings.webdavDirectOnly && (webSettings.webdavUrl || "").trim() !== ""
            ? "WebDAV:" + (webSettings.webdavDir || "") + "/…"
            : (task.Directory || "") + "/…")
          : task.Directory || ""));
        const errorKind = errorKinds[task.ErrorKind] || "";
        const detailHTML = (errorKind ? `<strong class="queue-error-kind">${errorKind}</strong> ` : "") + String(detail).split(" | ").map((s) => escapeHtml(s)).join("<br>");
        return `<article class="queue-task"><div class="queue-task-main"><strong>${escapeHtml(task.Name || "未知歌曲")}</strong><span>${escapeHtml(task.Artist || "未知歌手")} · ${escapeHtml(task.Source)}</span><small>${detailHTML}</small></div><div class="queue-task-action"><span class="queue-status queue-status-${escapeHtml(statusClass)}">${statusLabel}</span><div class="queue-task-buttons">${reveal}${action}<button type="button" class="queue-delete-button" onclick="removeDownloadQueueTask(${task.ID})" title="删除任务" aria-label="删除任务：${escapeHtml(task.Name || "未知歌曲")}"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button></div></div></article>`;
      }).join("") || '<div class="download-records-empty">暂无任务。选择歌曲后点击“批量下载”即可加入队列。</div>';
    }
    const pagination = document.getElementById("download-queue-pagination");
    if (pagination) pagination.innerHTML = renderUtilityModalPagination(data.page, Math.max(1,data.total_pages), "loadDownloadQueue");
    // Status changes may empty the last page of a filter. Move back on the next poll.
    if (data.page > Math.max(1,data.total_pages)) downloadQueuePage = Math.max(1,data.total_pages);
    const error = document.getElementById("download-queue-error");
    if (error) error.textContent = "";
  } catch (error) {
    const el = document.getElementById("download-queue-error");
    if (el) el.textContent = `队列暂不可读取：${error.message}。将自动重试，已保存任务不会被清空。`;
  } finally {
    downloadQueueLoading = false;
  }
}

async function retryFailedDownloads() {
  const button = document.getElementById("downloadRetryFailedBtn");
  if (button?.disabled) return;
  if (button) button.disabled = true;
  try {
    const response = await fetch(`${API_ROOT}/api/downloads/queue/retry-failed`, {method:"POST", headers:{"X-Requested-With":"XMLHttpRequest"}});
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.error) throw new Error(data.error || "重试失败");
    downloadQueueRenderKey = "";
    await loadDownloadQueue(1);
    showToast("已重新排队", `重新加入 ${data.retried || 0} 个失败任务，会从第一首继续下载`, "success");
  } catch (error) {
    showToast("重试失败", error.message || String(error), "error");
  } finally {
    if (button) button.disabled = false;
  }
}

async function downloadQueueAction(id, action) {
  try {
    const response = await fetch(`${API_ROOT}/api/downloads/queue/${id}/${action}`, {method:"POST", headers:{"X-Requested-With":"XMLHttpRequest"}});
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error || "操作失败");
    await loadDownloadQueue();
  } catch (error) { showToast("队列操作失败", error.message, "error", downloadNoticeDuration()); }
}

async function revealDownloadFile(kind, id) {
  const numericID = Number(id);
  if (!Number.isInteger(numericID) || numericID <= 0) return;
  const endpoints = {
    queue: `${API_ROOT}/api/downloads/queue/${numericID}/reveal`,
    record: `${API_ROOT}/api/downloads/records/${numericID}/reveal`,
  };
  const url = endpoints[kind];
  if (!url) return;

  const button = document.querySelector(`[data-reveal-download-${kind}="${numericID}"]`);
  if (button?.disabled) return;
  if (button) {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  }
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: "{}",
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) {
      throw new Error(payload.error || "当前环境无法定位下载文件");
    }
    showToast("已在文件管理器中定位", payload.path || "下载文件", "success", 3500);
  } catch (error) {
    showToast(
      "无法打开文件目录",
      String(error?.message || error),
      "error",
      6000,
    );
  } finally {
    if (button) {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  }
}

async function revealLocalMusicFileFromButton(button) {
  const card = button?.closest(".song-card");
  const id = String(card?.dataset.id || "").trim();
  if (!id || button?.disabled) return;

  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try {
    const response = await fetch(
      `${API_ROOT}/local_music/reveal?id=${encodeURIComponent(id)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: "{}",
      },
    );
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) {
      throw new Error(payload.error || "当前环境无法定位本地音乐文件");
    }
    showToast(
      "已在文件管理器中定位",
      payload.path || card?.dataset.name || "本地音乐",
      "success",
      3500,
    );
  } catch (error) {
    showToast(
      "无法打开文件目录",
      String(error?.message || error),
      "error",
      6000,
    );
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
}

async function removeDownloadQueueTask(id) {
  await deleteDownloadQueue(`${API_ROOT}/api/downloads/queue/${id}`);
}

async function clearDownloadQueue() {
  if (!(await confirmAppAction({title:"清空下载队列", message:"确定清空全部任务？等待任务将停止排队；正在下载的一首会完成写入。已下载文件和下载记录会保留。", confirmLabel:"清空队列", destructive:true}))) return;
  await deleteDownloadQueue(`${API_ROOT}/api/downloads/queue`);
}

async function deleteDownloadQueue(url) {
  try {
    const response = await fetch(url, {method:"DELETE", headers:{"X-Requested-With":"XMLHttpRequest"}});
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error || "删除失败");
    downloadQueuePage = 1;
    downloadQueueRenderKey = "";
    await loadDownloadQueue(1);
  } catch (error) { showToast("队列操作失败", error.message, "error", downloadNoticeDuration()); }
}

window.setInterval(() => {
  if (document.hidden) return;
  const modal = document.getElementById("downloadRecordsModal");
  if ((modal && modal.style.display === "flex" && downloadManagerTab === "queue") || Date.now() - downloadQueueLastPoll >= 10000) void loadDownloadQueue();
}, 2000);
document.addEventListener("DOMContentLoaded", () => { void loadDownloadQueue(); });

const DOWNLOAD_RECORDS_PAGE_SIZE = 20;
let activeDownloadRecordsPage = 1;

function renderUtilityModalPagination(page, totalPages, onPageChange) {
  if (totalPages <= 1) return "";
  return `<button type="button" class="utility-modal-page-button" onclick="${onPageChange}(${page - 1})" ${page <= 1 ? "disabled" : ""} aria-label="上一页"><i class="fa-solid fa-chevron-left"></i></button>
    <span class="utility-modal-page-status">第 ${page} / ${totalPages} 页</span>
    <button type="button" class="utility-modal-page-button" onclick="${onPageChange}(${page + 1})" ${page >= totalPages ? "disabled" : ""} aria-label="下一页"><i class="fa-solid fa-chevron-right"></i></button>${renderPageJump(page, totalPages, onPageChange)}`;
}

async function openDownloadRecordsModal() {
  const modal = document.getElementById("downloadRecordsModal");
  if (!modal) return;
  setDownloadRecordsButtonState("idle");
  modal.style.display = "flex";

  await switchDownloadManagerTab("queue");
}

function setDownloadRecordsButtonState(state = "idle") {
  const button = document.getElementById("download-records-button");
  if (!button) return;

  const downloading = state === "downloading";
  const updated = state === "updated";
  button.classList.toggle("is-downloading", downloading);
  button.classList.toggle("has-download-updates", updated);

  const label = downloading
    ? "下载管理，队列执行中"
    : updated
      ? "下载管理，有新的下载结果"
      : "下载管理";
  button.title = label;
  button.setAttribute("aria-label", label);
}

async function refreshOpenDownloadRecords() {
  const modal = document.getElementById("downloadRecordsModal");
  if (!modal || modal.style.display !== "flex") return false;
  await loadDownloadRecordsPage(1);
  return true;
}

async function loadDownloadRecordsPage(page = 1) {
  const countEl = document.getElementById("download-records-count");
  const listEl = document.getElementById("download-records-list");
  const paginationEl = document.getElementById("download-records-pagination");
  if (countEl) countEl.textContent = "加载中...";
  if (listEl) listEl.innerHTML = "";
  if (paginationEl) paginationEl.innerHTML = "";

  const params = new URLSearchParams({
    page: String(Math.max(1, parsePositiveInt(page, 1))),
    page_size: String(DOWNLOAD_RECORDS_PAGE_SIZE),
  });

  try {
    const resp = await fetch(`${API_ROOT}/api/downloads/records?${params}`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const records = data.records || [];
    activeDownloadRecordsPage = Math.max(1, parsePositiveInt(data.page, 1));
    const total = Math.max(0, parsePositiveInt(data.total, 0));
    const totalPages = Math.max(1, parsePositiveInt(data.total_pages, 1));

    if (countEl) {
      const success = records.filter(r => r.Status === "success").length;
      const skipped = records.filter(r => r.Status === "skipped").length;
      const failed = records.filter(r => r.Status === "failed").length;
      countEl.textContent = `共 ${total} 条  ·  本页成功 ${success}  ·  跳过 ${skipped}  ·  失败 ${failed}`;
    }

    if (records.length === 0) {
      if (listEl) listEl.innerHTML = '<div class="download-records-empty"><div><i class="fa-solid fa-download"></i><br>暂无下载记录</div></div>';
      return;
    }

    let html = `<table class="download-records-table">
      <thead><tr>
        <th>歌曲</th>
        <th>歌手</th>
        <th>来源</th>
        <th>状态</th>
        <th>时间</th>
        <th class="download-record-actions-col">操作</th>
      </tr></thead><tbody>`;

    for (const r of records) {
      const status = r.Status === "success"
        ? { className: "is-success", icon: "fa-check", label: "成功" }
        : r.Status === "skipped"
          ? { className: "is-skipped", icon: "fa-forward", label: "跳过" }
          : { className: "is-failed", icon: "fa-xmark", label: "失败" };
      const errHint = r.Error ? ` title="${escapeHtml(r.Error)}"` : "";
      const time = r.CreatedAt ? new Date(r.CreatedAt).toLocaleString() : "";
      // 直传 WebDAV 的记录没有本地文件路径，不显示「打开文件目录」
      const reveal = ["success","skipped"].includes(r.Status) && r.LocalRevealable !== false && (String(r.RelPath || "").trim() !== "" || r.LocalRevealable === true)
        ? `<button type="button" class="download-record-reveal" data-reveal-download-record="${r.ID}" onclick="revealDownloadFile('record',${r.ID})" title="打开文件目录" aria-label="打开文件目录：${escapeHtml(r.Name || "")}"><i class="fa-solid fa-folder-open" aria-hidden="true"></i><span class="download-action-label">打开文件目录</span></button>`
        : '<span class="download-record-unavailable" title="没有可定位的下载文件">-</span>';
      html += `<tr${errHint}>
        <td><div class="download-record-name" title="${escapeHtml(r.Name || "")}">${escapeHtml(r.Name || "")}</div></td>
        <td><div class="download-record-artist" title="${escapeHtml(r.Artist || "")}">${escapeHtml(r.Artist || "")}</div></td>
        <td><span class="download-record-source" title="${escapeHtml(r.Source || "")}">${escapeHtml(r.Source || "")}</span></td>
        <td><span class="download-record-status ${status.className}"><i class="fa-solid ${status.icon}"></i>${status.label}</span></td>
        <td class="download-record-time" title="${escapeHtml(time)}">${escapeHtml(time)}</td>
        <td class="download-record-actions-col">${reveal}</td>
      </tr>`;
    }

    html += "</tbody></table>";
    if (listEl) listEl.innerHTML = html;
    if (paginationEl) {
      paginationEl.innerHTML = renderUtilityModalPagination(
        activeDownloadRecordsPage,
        totalPages,
        "loadDownloadRecordsPage",
      );
    }
  } catch (err) {
    if (countEl) countEl.textContent = "加载失败";
    if (listEl) listEl.innerHTML = `<div class="download-records-error">加载失败: ${escapeHtml(err.message)}</div>`;
  }
}

function closeDownloadRecordsModal() {
  const modal = document.getElementById("downloadRecordsModal");
  if (modal) modal.style.display = "none";
}

async function clearDownloadRecords() {
  if (!confirm("确定清空所有下载记录？此操作不可撤销。")) return;

  try {
    const resp = await fetch(`${API_ROOT}/api/downloads/records`, { method: "DELETE" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const countEl = document.getElementById("download-records-count");
    const listEl = document.getElementById("download-records-list");
    const paginationEl = document.getElementById("download-records-pagination");
    if (countEl) countEl.textContent = "已清空";
    if (listEl) listEl.innerHTML = '<div class="download-records-empty"><div><i class="fa-solid fa-download"></i><br>暂无下载记录</div></div>';
    if (paginationEl) paginationEl.innerHTML = "";
    activeDownloadRecordsPage = 1;
  } catch (err) {
    alert("清空失败: " + err.message);
  }
}

const PLAYBACK_HISTORY_STORAGE_KEY = "musicdl:playback-history";
const PLAYBACK_HISTORY_LIMIT = 100;
const PLAYBACK_HISTORY_PAGE_SIZE = 10;
let activePlaybackHistoryEntries = [];
let activePlaybackHistoryPage = 1;
let lastPlaybackHistoryKey = "";
let lastPlaybackHistoryAt = 0;

function readPlaybackHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PLAYBACK_HISTORY_STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry) => entry && entry.name && entry.source && entry.id)
      .slice(0, PLAYBACK_HISTORY_LIMIT);
  } catch (_) {
    return [];
  }
}

function writePlaybackHistory(entries) {
  try {
    localStorage.setItem(
      PLAYBACK_HISTORY_STORAGE_KEY,
      JSON.stringify(entries.slice(0, PLAYBACK_HISTORY_LIMIT)),
    );
  } catch (_) {
    // 本地存储不可用时，播放本身不受影响。
  }
}

function playbackHistoryKey(entry) {
  return `${entry.source}\u0000${entry.id}`;
}

function rememberPlaybackHistory(audio) {
  const id = String(getPlaybackCardID(audio) || "").trim();
  const source = String(audio?.source || "").trim();
  const name = String(audio?.name || "").trim();
  if (!id || !source || !name) return;

  const now = Date.now();
  const entry = {
    id,
    source,
    name,
    artist: String(audio?.artist || "").trim(),
    album: String(audio?.album || "").trim(),
    cover: String(audio?.cover || "").trim(),
    duration: Number(audio?.duration || 0) || 0,
    extra: typeof audio?.extra === "string" ? audio.extra : serializeSongExtra(audio?.extra),
    playedAt: now,
  };
  const key = playbackHistoryKey(entry);
  if (key === lastPlaybackHistoryKey && now - lastPlaybackHistoryAt < 10_000) {
    return;
  }
  lastPlaybackHistoryKey = key;
  lastPlaybackHistoryAt = now;

  const records = readPlaybackHistory().filter(
    (item) => playbackHistoryKey(item) !== key,
  );
  records.unshift(entry);
  writePlaybackHistory(records);
}

function formatPlaybackHistoryTime(value) {
  const date = new Date(Number(value || 0));
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString();
}

function renderPlaybackHistory(page = activePlaybackHistoryPage) {
  const countEl = document.getElementById("playback-history-count");
  const listEl = document.getElementById("playback-history-list");
  const paginationEl = document.getElementById("playback-history-pagination");
  if (!listEl) return;

  activePlaybackHistoryEntries = readPlaybackHistory();
  const total = activePlaybackHistoryEntries.length;
  const totalPages = Math.max(1, Math.ceil(total / PLAYBACK_HISTORY_PAGE_SIZE));
  activePlaybackHistoryPage = Math.min(
    Math.max(1, parsePositiveInt(page, 1)),
    totalPages,
  );
  if (countEl) {
    countEl.textContent = total
      ? `最近播放 ${total} 首`
      : "暂无播放记录";
  }

  if (total === 0) {
    listEl.innerHTML = '<div class="utility-empty-state"><div><i class="fa-regular fa-clock"></i><br>开始播放歌曲后，记录会显示在这里</div></div>';
    if (paginationEl) paginationEl.innerHTML = "";
    return;
  }

  const offset = (activePlaybackHistoryPage - 1) * PLAYBACK_HISTORY_PAGE_SIZE;
  const currentEntries = activePlaybackHistoryEntries.slice(
    offset,
    offset + PLAYBACK_HISTORY_PAGE_SIZE,
  );
  listEl.innerHTML = currentEntries
    .map((entry, index) => {
      const cover = entry.cover
        ? `<img src="${escapeHTML(entry.cover)}" alt="" loading="lazy" decoding="async">`
        : '<i class="fa-solid fa-music"></i>';
      const artist = escapeHTML(entry.artist || "未知歌手");
      return `<div class="playback-history-item">
        <div class="playback-history-cover">${cover}</div>
        <div class="playback-history-main">
          <div class="playback-history-name">${escapeHTML(entry.name)}</div>
          <div class="playback-history-meta">${artist}</div>
          <div class="playback-history-time">${escapeHTML(formatPlaybackHistoryTime(entry.playedAt))}</div>
        </div>
        <button type="button" class="playback-history-play" onclick="playPlaybackHistoryItem(${offset + index})"><i class="fa-solid fa-play"></i> 播放</button>
      </div>`;
    })
    .join("");
  if (paginationEl) {
    paginationEl.innerHTML = renderUtilityModalPagination(
      activePlaybackHistoryPage,
      totalPages,
      "renderPlaybackHistory",
    );
  }
}

function openPlaybackHistoryModal() {
  const modal = document.getElementById("playbackHistoryModal");
  if (!modal) return;
  renderPlaybackHistory(1);
  modal.style.display = "flex";
}

function closePlaybackHistoryModal() {
  const modal = document.getElementById("playbackHistoryModal");
  if (modal) modal.style.display = "none";
}

function clearPlaybackHistory() {
  if (!confirm("确定清空播放历史？")) return;
  try {
    localStorage.removeItem(PLAYBACK_HISTORY_STORAGE_KEY);
  } catch (_) {}
  activePlaybackHistoryEntries = [];
  activePlaybackHistoryPage = 1;
  renderPlaybackHistory(1);
}

function playPlaybackHistoryItem(index) {
  const entry = activePlaybackHistoryEntries[index];
  if (!entry || !ap?.list) return;

  const song = {
    id: entry.id,
    source: entry.source,
    name: entry.name,
    artist: entry.artist || "",
    album: entry.album || "",
    cover: entry.cover || "",
    duration: Number(entry.duration || 0) || 0,
    extra: entry.extra || "",
  };
  const lyricURLs = lyricURLsForPlayback(song);
  ap.list.clear();
  ap.list.add([{
    name: song.name,
    artist: song.artist,
    album: song.album,
    url: buildStreamURL(song.id, song.source, song.name, song.artist, song.album, song.cover, song.extra),
    cover: song.cover,
    lrc: lyricURLs.line,
    raw_lrc: lyricURLs.auto,
    theme: normalizeAccentColor(webSettings.accentColor, DEFAULT_ACCENT_COLOR),
    custom_id: song.id,
    source: song.source,
    duration: song.duration,
    extra: song.extra,
  }]);
  ap.play();
  closePlaybackHistoryModal();
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Native desktop selection returns an absolute path usable by the local server.
let pickDownloadFolderMissingAt = 0;

async function pickDownloadFolder() {
  const input = document.getElementById("setting-download-dir");
  if (!input) return;
  const applyPath = (path) => {
    if (!path) return;
    input.value = path;
    syncDownloadDirPresetFromInput();
    input.dispatchEvent(new Event("input", {bubbles:true}));
    input.focus();
  };
  try {
    if (typeof window.musicDlPickDownloadFolder === "function") {
      applyPath(await window.musicDlPickDownloadFolder());
      return;
    }
    // 桌面外壳没桥接时，让本机服务端弹系统目录选择框，浏览器访问也能用。
    const response = await fetch(`${API_ROOT}/pick_download_dir`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: "{}",
    });
    if (response.ok) {
      const data = await response.json().catch(() => ({}));
      if (data && (data.status === "cancelled" || data.status === "busy")) return;
      if (data && data.path) {
        applyPath(data.path);
        return;
      }
    }
    const now = Date.now();
    if (now - pickDownloadFolderMissingAt > 1500) {
      pickDownloadFolderMissingAt = now;
      input.focus();
      showToast("自定义下载目录", "当前环境无法打开系统目录选择框，请直接粘贴目录路径，例如 D:\\Music。", "info");
    }
  } catch (err) {
    showToast("选择目录失败", String(err.message || err), "error");
  }
}

let openDownloadDirectoryInFlight = false;

async function openDownloadDirectory() {
  if (openDownloadDirectoryInFlight) return;
  openDownloadDirectoryInFlight = true;
  const buttons = Array.from(
    document.querySelectorAll('[onclick="openDownloadDirectory()"]'),
  );
  buttons.forEach((button) => {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  });
  showToast("正在打开下载目录", "正在请求本机打开下载文件夹", "info", 1800);
  try {
    const response = await fetch(`${API_ROOT}/open_download_dir`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: "{}",
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error || "当前环境无法打开下载目录");
    }
    showToast(
      "已打开下载目录",
      payload.path || webSettings.downloadDir,
      "success",
      4000,
    );
  } catch (error) {
    showToast(
      "无法打开下载目录",
      String(error?.message || error),
      "error",
      6000,
    );
  } finally {
    openDownloadDirectoryInFlight = false;
    buttons.forEach((button) => {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    });
  }
}

function proxiedGithubURL(rawURL, proxyURL, enabled) {
  if (!enabled || !rawURL || !rawURL.startsWith("https://github.com/")) {
    return rawURL;
  }
  return `${(proxyURL || "").replace(/\/$/, "")}/${rawURL}`;
}

function desktopExternalOpenCallback() {
  try {
    if (
      typeof globalThis !== "undefined" &&
      globalThis.callback &&
      typeof globalThis.callback.musicDlOpenDownload === "function"
    ) {
      return globalThis.callback.musicDlOpenDownload;
    }
  } catch (_) {}
  return null;
}

function openClientExternalURL(url, popup = null) {
  const callback = desktopExternalOpenCallback();
  if (callback) {
    callback(url);
    if (popup && !popup.closed) {
      popup.close();
    }
    return true;
  }

  if (popup && !popup.closed) {
    try {
      popup.opener = null;
    } catch (_) {}
    popup.location.href = url;
    return true;
  }

  const opened = window.open(url, "_blank", "noopener,noreferrer");
  if (opened) {
    return true;
  }

  window.location.href = url;
  return false;
}

async function openLatestUpdatePage(target = "download") {
  const modal = document.getElementById("appUpdateModal");
  const repoURL = webSettings.updateRepoUrl || DEFAULT_UPDATE_REPO_URL;
  const proxyEnabled = !!webSettings.githubProxyEnabled;
  const proxyURL = webSettings.githubProxyUrl || DEFAULT_GITHUB_PROXY_URL;
  const callback = desktopExternalOpenCallback();
  const popup = callback ? null : window.open("about:blank", "_blank");

  let downloadURL = modal?.dataset.rawDownloadUrl || "";
  let releaseURL = modal?.dataset.releaseUrl || "";
  if (!downloadURL || !releaseURL) {
    const payload = await checkAppUpdate({
      repoURL,
      proxyEnabled,
      proxyURL,
      showNoUpdate: true,
      silent: true,
    });
    if (payload) {
      downloadURL = payload.download_url || payload.release_url || downloadURL;
      releaseURL = payload.release_url || releaseURL;
      if (modal) {
        modal.dataset.rawDownloadUrl = downloadURL;
        modal.dataset.releaseUrl = releaseURL;
      }
    }
  }

  let url =
    target === "release"
      ? releaseURL || downloadURL
      : downloadURL || releaseURL;
  if (!url) {
    if (popup && !popup.closed) {
      popup.close();
    }
    showToast("无法打开下载页", "没有可用的 GitHub 链接", "error");
    return;
  }
  url = proxiedGithubURL(url, proxyURL, proxyEnabled);
  openClientExternalURL(url, popup);
}

let systemConfigLoadSequence = 0;
let systemConfigLoadController = null;

function setSystemConfigLoading(loading, loadingText = "正在加载设置...") {
  const modal = document.getElementById("cookieModal");
  const saveButton = document.getElementById("settings-save-button");
  if (modal) {
    modal.setAttribute("aria-busy", String(loading));
  }
  if (loading) {
    setSettingsAutosaveStatus(loadingText || "正在加载设置…", "saving");
  } else if (!settingsAutoSaveSignature) {
    setSettingsAutosaveStatus("改动会自动保存", "idle");
  }
  if (!saveButton) return;
  saveButton.disabled = loading;
  saveButton.setAttribute("aria-busy", String(loading));
}

function syncSavedCookieBaselines(cookies = {}) {
  document.querySelectorAll('input[id^="cookie-"]').forEach((input) => {
    const source = String(input.id || "").replace(/^cookie-/, "");
    const value = Object.prototype.hasOwnProperty.call(cookies, source)
      ? String(cookies[source] ?? "")
      : "";
    input.value = value;
    input.dataset.savedCookie = value;
  });
}

function changedCookieAudioQualitySources(cookies = {}) {
  const changed = new Set();
  document.querySelectorAll('input[id^="cookie-"]').forEach((input) => {
    const source = String(input.id || "")
      .replace(/^cookie-/, "")
      .trim()
      .toLowerCase();
    const value = String(cookies[source] ?? "");
    const savedValue = String(input.dataset.savedCookie ?? "");
    if (source && value.trim() && value !== savedValue) {
      changed.add(source);
    }
  });
  return [...changed];
}

function closeSystemConfig() {
  systemConfigLoadController?.abort();
  systemConfigLoadController = null;
  systemConfigLoadSequence++;
  endAppearancePreview();
  const modal = document.getElementById("cookieModal");
  if (modal) modal.style.display = "none";
  setSystemConfigLoading(false);
}

async function openSystemConfig(initialTab = "general") {
  const modal = document.getElementById("cookieModal");
  const requestSequence = ++systemConfigLoadSequence;
  systemConfigLoadController?.abort();
  const controller = new AbortController();
  systemConfigLoadController = controller;

  // Open from the cached settings immediately. Auto source switching can keep
  // the same-origin request slots busy, but it must not delay this dialog.
  if (modal) modal.style.display = "flex";
  beginAppearancePreview(webSettings);
  bindSettingsTabs();
  setSettingsTab(initialTab);
  // 自定义背景模式下界面固定走深色，下拉框同步，避免和实际显示不一致
  if (document.documentElement.classList.contains("has-app-bg")) {
    setTimeout(() => {
      const themeSel = document.getElementById("setting-theme-mode");
      if (themeSel && themeSel.value !== "dark") themeSel.value = "dark";
    }, 0);
  }
  bindSettingsAutoSave();
  settingsAutoSaveSignature = settingsFormSignature();
  setSettingsAutosaveStatus("同步中…", "saving");

  try {
    const [cookiesResponse, settingsResponse] = await Promise.all([
      fetch(API_ROOT + "/cookies", {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      }),
      fetch(API_ROOT + "/settings", { signal: controller.signal }),
    ]);
    const cookies = await cookiesResponse.json().catch(() => null);
    const settings = await settingsResponse.json().catch(() => null);
    if (requestSequence !== systemConfigLoadSequence) return;
    if (handleConfigAuthResponse(cookiesResponse, cookies)) {
      closeSystemConfig();
      return;
    }
    if (!cookiesResponse.ok || !settingsResponse.ok) {
      throw new Error("加载系统配置失败");
    }
    applyWebSettings(settings);
    beginAppearancePreview(webSettings);
    syncSavedCookieBaselines(cookies || {});
    bindSettingsTabs();
    settingsAutoSaveSignature = settingsFormSignature();
    setAuthFloatLoggedIn(true);
  } catch (error) {
    if (
      requestSequence !== systemConfigLoadSequence ||
      error?.name === "AbortError"
    ) {
      return;
    }
    closeSystemConfig();
    showToast("系统配置加载失败", error.message || "请稍后重试", "error");
  } finally {
    if (requestSequence === systemConfigLoadSequence) {
      systemConfigLoadController = null;
      setSettingsAutosaveStatus("改动会自动保存", "saved");
    }
  }
}

function openCookieModal() {
  openSystemConfig();
}

// 文本类输入（目录、Cookie、URL）打字时等手停下来；开关/下拉/滑块立即生效。
const SETTINGS_AUTOSAVE_TYPING_DELAY = 250;
let settingsAutoSaveTimer = null;
let settingsAutoSaveRunning = false;
let settingsAutoSaveQueued = false;
let settingsAutoSaveSignature = "";
let settingsAutosaveBound = false;

const SETTINGS_AUTOSAVE_ICONS = {
  idle: "circle-check",
  saving: "spinner",
  saved: "circle-check",
  error: "triangle-exclamation",
};

function setSettingsAutosaveStatus(text, state = "idle") {
  const node = document.getElementById("settings-autosave-status");
  if (!node) return;
  if (node.dataset.state !== state || !node.firstElementChild) {
    node.replaceChildren();
    const icon = document.createElement("i");
    icon.className =
      "fa-solid fa-" + (SETTINGS_AUTOSAVE_ICONS[state] || "circle-check");
    if (state === "saving") icon.classList.add("fa-spin");
    icon.setAttribute("aria-hidden", "true");
    node.append(icon);
  }
  const label = node.querySelector("span");
  if (label) {
    label.textContent = text;
  } else {
    const span = document.createElement("span");
    span.textContent = text;
    node.append(span);
  }
  node.dataset.state = state;
}

function settingsFormSignature() {
  const modal = document.getElementById("cookieModal");
  if (!modal) return "";
  const parts = [];
  modal.querySelectorAll("input[id], select[id], textarea[id]").forEach((el) => {
    if (el.type === "checkbox") {
      parts.push(el.id + ":" + (el.checked ? 1 : 0));
      return;
    }
    if (el.type === "radio") {
      if (el.checked) parts.push(el.id + ":1");
      return;
    }
    parts.push(el.id + ":" + String(el.value ?? ""));
  });
  return parts.join("|");
}

function cookieInputsDirty() {
  let dirty = false;
  document.querySelectorAll('input[id^="cookie-"]').forEach((input) => {
    if (input.dataset.savedCookie === undefined) return;
    if (String(input.value ?? "") !== String(input.dataset.savedCookie ?? "")) {
      dirty = true;
    }
  });
  return dirty;
}

function isTypingField(target) {
  const tag = String(target?.tagName || "").toUpperCase();
  if (tag === "TEXTAREA") return true;
  if (tag !== "INPUT") return false;
  const type = String(target.type || "text").toLowerCase();
  return ["text", "search", "url", "email", "number", "tel", "password"].includes(
    type,
  );
}

// scheduleSettingsAutoSave 开关类改动立即落地，打字类改动等 350ms 手停。
function scheduleSettingsAutoSave(immediate = false) {
  setSettingsAutosaveStatus("正在保存…", "saving");
  if (settingsAutoSaveTimer) clearTimeout(settingsAutoSaveTimer);
  if (immediate) {
    settingsAutoSaveTimer = null;
    runSettingsAutoSave();
    return;
  }
  settingsAutoSaveTimer = setTimeout(() => {
    settingsAutoSaveTimer = null;
    runSettingsAutoSave();
  }, SETTINGS_AUTOSAVE_TYPING_DELAY);
}

async function runSettingsAutoSave() {
  const signature = settingsFormSignature();
  if (signature === settingsAutoSaveSignature) {
    setSettingsAutosaveStatus("已保存", "saved");
    return;
  }
  if (settingsAutoSaveRunning) {
    // 上一笔还在飞，只记最新状态，等它回来再一次性提交。
    settingsAutoSaveQueued = true;
    setSettingsAutosaveStatus("已保存", "saved");
    return;
  }
  settingsAutoSaveRunning = true;
  // 先给结果，再后台落地：界面零等待，只有真慢或失败时才改文案。
  setSettingsAutosaveStatus("已保存", "saved");
  let slowTimer = setTimeout(() => {
    if (settingsAutoSaveRunning) setSettingsAutosaveStatus("同步中…", "saving");
  }, 700);
  try {
    let result = await saveCookies({ silent: true });
    for (let attempt = 1; attempt <= 2 && result === "failed"; attempt++) {
      setSettingsAutosaveStatus("重试中…", "saving");
      await new Promise((resolve) =>
        setTimeout(resolve, attempt === 1 ? 600 : 1800),
      );
      result = await saveCookies({ silent: true });
    }
    if (result === "saved") {
      settingsAutoSaveSignature = signature;
      setSettingsAutosaveStatus("已保存", "saved");
    } else if (result === "login") {
      setSettingsAutosaveStatus("需登录后才能保存", "error");
    } else {
      setSettingsAutosaveStatus("保存失败，改动后自动重试", "error");
    }
  } finally {
    clearTimeout(slowTimer);
    slowTimer = null;
    settingsAutoSaveRunning = false;
    if (settingsAutoSaveQueued) {
      settingsAutoSaveQueued = false;
      if (settingsFormSignature() !== settingsAutoSaveSignature) {
        runSettingsAutoSave();
      }
    }
  }
}

function bindSettingsAutoSave() {
  const modal = document.getElementById("cookieModal");
  if (!modal || settingsAutosaveBound) return;
  settingsAutosaveBound = true;
  const handle = (immediatePreferred) => (event) => {
    const target = event.target;
    if (!target || target.id === "settings-autosave-status") return;
    if (target.tagName === "BUTTON") return;
    if (!target.id && !target.closest("label")) return;
    scheduleSettingsAutoSave(immediatePreferred && !isTypingField(target));
  };
  // change：开关、下拉、单选框一改就存；input：只有打字类才需要防抖。
  modal.addEventListener("change", handle(true), true);
  modal.addEventListener("input", handle(false), true);
  modal.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Enter" && event.target?.tagName === "INPUT") {
        event.preventDefault();
        event.target.blur();
      }
    },
    true,
  );
}

// saveCookies 返回 "saved" / "login" / "failed"，自动保存靠它判断结果。
async function saveCookies(options = {}) {
  const silent = options.silent === true;
  const webPageSizeInput = document.getElementById("setting-web-page-size");
  const cliPageSizeInput = document.getElementById("setting-cli-page-size");
  const previousSearchFilters = {
    filterVersionKeywords: webSettings.filterVersionKeywords,
    versionFilterKeywords: webSettings.versionFilterKeywords,
    filterShortTracks: webSettings.filterShortTracks,
  };

  let nextSettings;
  try {
    nextSettings = normalizeWebSettings({
      embedDownload: !!document.getElementById("setting-embed-download")
        ?.checked,
      downloadLyricsToLocal: !!document.getElementById(
        "setting-download-lyrics-to-local",
      )?.checked,
      webdavDirectOnly: !!document.getElementById("setting-webdav-direct-only")
        ?.checked,
      downloadDir: document.getElementById("setting-download-dir")?.value || "",
      downloadFilenameTemplate:
        document.getElementById("setting-download-filename-template")?.value ||
        "",
      downloadTipDuration: parsePositiveInt(
        document.getElementById("setting-download-tip-duration")?.value,
        DEFAULT_DOWNLOAD_TIP_DURATION,
      ),
      defaultAudioQuality: normalizeAudioQuality(webSettings.defaultAudioQuality),
      audioQualityDefaults: readAudioQualityDefaultsFromForm(),
      webdavEnabled: !!document.getElementById("setting-webdav-enabled")
        ?.checked,
      webdavUrl: document.getElementById("setting-webdav-url")?.value || "",
      webdavUsername:
        document.getElementById("setting-webdav-username")?.value || "",
      webdavPassword:
        document.getElementById("setting-webdav-password")?.value || "",
      webdavDir: document.getElementById("setting-webdav-dir")?.value || "",
      disableFloatingLyrics: !document.getElementById(
        "setting-floating-lyrics",
      )?.checked,
      bluetoothLyric: !!document.getElementById("setting-bluetooth-lyric")
        ?.checked,
      webPageSize: parsePositiveInt(
        webPageSizeInput?.value,
        DEFAULT_WEB_PAGE_SIZE,
      ),
      cliPageSize: parsePositiveInt(
        cliPageSizeInput?.value,
        DEFAULT_CLI_PAGE_SIZE,
      ),
      autoCheckUpdate: document.getElementById("setting-auto-check-update")
    ? !!document.getElementById("setting-auto-check-update").checked
    : webSettings.autoCheckUpdate,
      autoSwitchInvalidSources: !!document.getElementById(
        "setting-auto-switch-invalid-sources",
      )?.checked,
      autoCacheOnPlay: !!document.getElementById("setting-auto-cache-on-play")
        ?.checked,
      filterVersionKeywords: !!document.getElementById(
        "setting-filter-version-keywords",
      )?.checked,
      versionFilterKeywords:
        document.getElementById("setting-version-filter-keywords")?.value ||
        "Live, Remix, Demo",
      filterShortTracks: !!document.getElementById(
        "setting-filter-short-tracks",
      )?.checked,
      normalizeChineseVariants: !!document.getElementById(
        "setting-normalize-chinese-variants",
      )?.checked,
      updateRepoUrl: webSettings.updateRepoUrl || DEFAULT_UPDATE_REPO_URL,
      githubProxyEnabled: !!webSettings.githubProxyEnabled,
      githubProxyUrl: webSettings.githubProxyUrl || DEFAULT_GITHUB_PROXY_URL,
      sodaSignerUrl:
        document.getElementById("setting-soda-signer-url")?.value || "",
      sodaSignerToken:
        document.getElementById("setting-soda-signer-token")?.value || "",
      sodaClientDir:
        document.getElementById("setting-soda-client-dir")?.value || "",
      vgChangeCover: !!document.getElementById("setting-vg-change-cover")
        ?.checked,
      vgChangeAudio: !!document.getElementById("setting-vg-change-audio")
        ?.checked,
      vgChangeLyric: !!document.getElementById("setting-vg-change-lyric")
        ?.checked,
      vgExportVideo: !!document.getElementById("setting-vg-export-video")
        ?.checked,
      ...readPlaybackShortcutSettingsFromForm(),
      lyricFontFamily: normalizeLyricFontFamily(
        document.getElementById("setting-lyric-font-family")?.value,
      ),
      lyricFontSize: normalizeLyricFontSize(
        document.getElementById("setting-lyric-font-size")?.value,
      ),      lyricOffsetX: normalizeLyricOffsetX(
        document.getElementById("setting-lyric-offset-x")?.value ??
          webSettings.lyricOffsetX,
      ),      lyricOpacity: normalizeLyricOpacity(
        document.getElementById("setting-lyric-opacity")?.value ??
          webSettings.lyricOpacity,
      ),
      themeMode: normalizeThemeMode(
        document.getElementById("setting-theme-mode")?.value,
      ),
      backgroundImage: normalizeBackgroundImage(webSettings.backgroundImage),
      backgroundFollowDesktop: webSettings.backgroundFollowDesktop === true,
      backgroundOpacity: normalizeBackgroundOpacity(
        document.getElementById("setting-app-background-opacity")?.value ??
          webSettings.backgroundOpacity,
      ),
      themePack: normalizeThemePack(
        document.getElementById("setting-theme-pack")?.value,
      ),
      accentColor: normalizeAccentColor(
        document.getElementById("setting-accent-color")?.value,
        DEFAULT_ACCENT_COLOR,
      ),
      lyricHighlightColor: normalizeWebColor(
        document.getElementById("setting-lyric-highlight-color")?.value,
        DEFAULT_LYRIC_HIGHLIGHT_COLOR,
      ),
      closeToTray: document.getElementById("setting-close-to-tray")
        ? !!document.getElementById("setting-close-to-tray").checked
        : webSettings.closeToTray,
      autoStart: document.getElementById("setting-auto-start")
        ? !!document.getElementById("setting-auto-start").checked
        : webSettings.autoStart,
      startMinimized: document.getElementById("setting-start-minimized")
        ? !!document.getElementById("setting-start-minimized").checked
        : webSettings.startMinimized,
      lanControlEnabled: document.getElementById("setting-lan-control-enabled")
        ? !!document.getElementById("setting-lan-control-enabled").checked
        : webSettings.lanControlEnabled,
      normalizePlaybackVolume: document.getElementById(
        "setting-normalize-playback-volume",
      )
        ? !!document.getElementById("setting-normalize-playback-volume").checked
        : webSettings.normalizePlaybackVolume,
      uiScale: normalizeUiScale(
        document.getElementById("setting-ui-scale")?.value,
      ),
      showToolbarLabels: !!document.getElementById("setting-toolbar-labels")
        ?.checked,
      blurBehavior: normalizeBlurBehavior(
        document.getElementById("setting-blur-behavior")?.value,
      ),
      windowOpacity: normalizeWindowOpacity(
        document.getElementById("setting-window-opacity")?.value,
      ),
      lyricBarOffset: normalizeLyricBarOffset(
        document.getElementById("setting-lyric-bar-offset")?.value,
      ),
      lyricBarAlign: normalizeLyricBarAlign(
        document.getElementById("setting-lyric-bar-align")?.value,
      ),
    });
  } catch (error) {
    setSettingsAutosaveStatus(error.message || "设置无效", "error");
    setShortcutCaptureStatus(error.message, true);
    if (!silent) alert(error.message || "快捷键设置无效");
    return "failed";
  }

  const data = {};
  document.querySelectorAll('input[id^="cookie-"]').forEach((input) => {
    data[input.id.replace("cookie-", "")] = input.value;
  });
  const cookiesDirty = cookieInputsDirty();
  const changedCookieSources = changedCookieAudioQualitySources(data);

  // 自动保存时保留焦点与光标，避免回填把光标顶回去。
  const activeElement = silent ? document.activeElement : null;
  const activeId = activeElement?.id || "";
  let caret = null;
  try {
    caret = activeElement?.selectionStart ?? null;
  } catch (_error) {
    caret = null;
  }

  if (!silent) {
    setSystemConfigLoading(true, cookiesDirty ? "正在探测可用音质..." : "正在保存...");
  } else {
    setSettingsAutosaveStatus("正在保存…", "saving");
  }

  try {
    if (cookiesDirty) {
      const cookiesResponse = await fetch(API_ROOT + "/cookies", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(data),
      });
      const cookiesPayload = await cookiesResponse.json().catch(() => null);
      if (handleConfigAuthResponse(cookiesResponse, cookiesPayload)) {
        return "login";
      }
      if (!cookiesResponse.ok) {
        throw new Error(cookiesPayload?.error || "保存 Cookie 失败，请稍后重试");
      }

      // 只有 Cookie 变了才重探各平台可用音质，普通开关改动不付这个成本。
      const qualityResponse = await fetch(API_ROOT + "/settings", {
        headers: {Accept: "application/json"},
      });
      const qualityPayload = await qualityResponse.json().catch(() => null);
      if (!qualityResponse.ok) {
        throw new Error(qualityPayload?.error || "读取可用音质失败");
      }
      applyAudioQualityRuntimeOptions(qualityPayload);
      nextSettings.audioQualityDefaults =
        applyHighestAvailableAudioQualityDefaults(
          nextSettings.audioQualityDefaults,
          changedCookieSources,
        );
    }

    nextSettings.audioQualityDefaults = populateAudioQualityDefaults(
      nextSettings.audioQualityDefaults,
    );
    nextSettings = normalizeWebSettings(nextSettings);

    // 本地先落地：界面与缓存立刻生效，网络只负责持久化。
    if (silent) {
      webSettings = nextSettings;
      persistWebSettingsCache();
    }

    const settingsResponse = await fetch(API_ROOT + "/settings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(nextSettings),
    });
    const savedSettings = await settingsResponse.json().catch(() => null);
    if (handleConfigAuthResponse(settingsResponse, savedSettings)) return "login";
    if (!settingsResponse.ok) {
      throw new Error(savedSettings?.error || "保存失败，请稍后重试");
    }

    const savedNormalized = normalizeWebSettings(savedSettings || nextSettings);
    // 服务端回显偶尔还是上一次的值（缓存/并发写），配色主题以本次提交为准，
    // 免得刚选好的皮肤被旧值顶回默认。
    if (nextSettings && nextSettings.themePack) {
      savedNormalized.themePack = normalizeThemePack(nextSettings.themePack);
    }
    if (silent) {
      // 自动保存只更新内存与缓存，绝不回填表单：
      // 否则用户正在输入的值会被服务端规范化结果顶掉，光标也会跳位。
      webSettings = savedNormalized;
      persistWebSettingsCache();
      applySavedSettingsRuntime();
    } else {
      applyWebSettings(savedNormalized);
    }
    if (activeId) {
      const again = document.getElementById(activeId);
      if (again && document.activeElement !== again) {
        again.focus({preventScroll: true});
        if (caret !== null && typeof again.setSelectionRange === "function") {
          try {
            again.setSelectionRange(caret, caret);
          } catch (_error) {
            /* 非文本控件忽略 */
          }
        }
      }
    }

    const filtersChanged =
      previousSearchFilters.filterVersionKeywords !==
        webSettings.filterVersionKeywords ||
      previousSearchFilters.versionFilterKeywords !==
        webSettings.versionFilterKeywords ||
      previousSearchFilters.filterShortTracks !==
        webSettings.filterShortTracks;
    if (filtersChanged && document.querySelector(".container")) {
      await refreshCurrentPageContent({ scroll: false });
    }
    setAuthFloatLoggedIn(true);
    if (cookiesDirty) syncSavedCookieBaselines(data);

    const upgradedSourceLabels = changedCookieSources
      .filter(
        (source) =>
          Object.prototype.hasOwnProperty.call(audioQualityOptions, source) &&
          audioQualityOptions[source]?.length,
      )
      .map((source) => AUDIO_QUALITY_SOURCE_LABELS[source] || source);
    if (!silent) {
      showToast(
        "设置已保存",
        upgradedSourceLabels.length
          ? `已将 ${upgradedSourceLabels.join("、")} 的默认音质切换为当前可用最高档位。`
          : "Cookie 与设置已保存。",
        "success",
        5000,
      );
    }
    return "saved";
  } catch (error) {
    if (!silent) {
      showToast(
        "保存失败",
        error.message || "保存失败，请稍后重试",
        "error",
        6000,
      );
    }
    return "failed";
  } finally {
    if (!silent) setSystemConfigLoading(false);
  }
}


window.addEventListener("scroll", () => {
  const topBtn = document.getElementById("back-to-top");
  if (topBtn) {
    if (window.scrollY > 300) {
      topBtn.classList.add("show");
    } else {
      topBtn.classList.remove("show");
    }
  }
  syncCurrentTrackLocator();
});

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// 返回上一级：优先回浏览器上一页（详情页 → 搜索列表），没有历史就回首页。
function goBackLevel() {
  const referrer = document.referrer || "";
  let sameOrigin = false;
  try {
    sameOrigin = referrer ? new URL(referrer).origin === window.location.origin : false;
  } catch (_) {
    sameOrigin = false;
  }
  if (sameOrigin || window.history.length > 1) {
    window.history.back();
    return;
  }
  window.location.href = `${API_ROOT}/`;
}

function findSongCardById(songId) {
  if (!songId) return null;
  const targetId = String(songId);
  return (
    Array.from(document.querySelectorAll(".song-card")).find(
      (card) => card.dataset.id === targetId,
    ) || null
  );
}

function findCurrentPlayingCard() {
  return findSongCardById(currentPlayingId);
}

function syncCurrentTrackLocator() {
  const button = document.getElementById("locate-current-track");
  if (!button) return;
  // 常驻显示：这首不在当前页时点一下会提示，不再直接藏起来。
  button.hidden = false;
  const hasCard = Boolean(findCurrentPlayingCard());
  button.classList.toggle("is-idle", !hasCard);
  button.title = hasCard ? "定位当前播放歌曲" : "当前歌曲不在本页";
}

function scrollToCurrentPlaying() {
  const card = findCurrentPlayingCard();
  if (!card) {
    syncCurrentTrackLocator();
    showToast("当前播放歌曲不在本页", "可返回原列表或翻到歌曲所在页。", "info");
    return;
  }
  card.scrollIntoView({ behavior: "smooth", block: "center" });
  card.classList.add("locate-flash");
  window.setTimeout(() => card.classList.remove("locate-flash"), 900);
}

// ==========================================
// 浮动翻页键
// ==========================================

function updateFloatPageNav() {
  const numEl = document.getElementById("float-page-num");
  if (!numEl) return;

  // 本地音乐页
  if (isLocalMusicPageActive()) {
    const bar = document.getElementById("localMusicPagePagination");
    if (!bar) {
      setFloatPageNumber(numEl, 1);
      return;
    }
    const cur = parseInt(bar.dataset.currentPage, 10);
    if (Number.isFinite(cur)) setFloatPageNumber(numEl, cur);
    return;
  }

  const { current } = getRenderedSearchPageInfo();
  setFloatPageNumber(numEl, current);
}

function setFloatPageNumber(element, page) {
  if (element.tagName === "INPUT") {
    element.value = String(page);
  } else {
    element.textContent = String(page);
  }
}

function getRenderedSearchPageInfo() {
  const fallback = parseInt(new URLSearchParams(window.location.search).get("page"), 10) || 1;
  const summary = document.querySelector(".page-summary");
  const match = summary ? summary.textContent.match(/(\d+)\s*\/\s*(\d+)/) : null;
  if (!match) return { current: fallback, total: null };
  return {
    current: parseInt(match[1], 10) || fallback,
    total: parseInt(match[2], 10) || null,
  };
}

function floatPageUp() {
  if (isLocalMusicPageActive()) {
    const bar = document.getElementById("localMusicPagePagination");
    if (!bar) return;
    const cur = parseInt(bar.dataset.currentPage, 10);
    if (cur > 1) goToPage(cur - 1);
  } else {
    const { current } = getRenderedSearchPageInfo();
    if (current > 1) goToPage(current - 1);
  }
}

function floatPageDown() {
  if (isLocalMusicPageActive()) {
    const bar = document.getElementById("localMusicPagePagination");
    if (!bar) return;
    const cur = parseInt(bar.dataset.currentPage, 10);
    const total = parseInt(bar.dataset.totalPages, 10);
    if (cur < total) goToPage(cur + 1);
  } else {
    const { current, total } = getRenderedSearchPageInfo();
    if (total && current < total) goToPage(current + 1);
  }
}

// 点击页数 → 输入框 → Enter/blur 跳转
function floatPageNumClick() {
  const numEl = document.getElementById("float-page-num");
  if (!numEl) return;
  if (isLocalMusicPageActive()) {
    if (!document.getElementById("localMusicPagePagination")) return;
  } else if (!getRenderedSearchPageInfo().total) {
    return;
  }
  const currentVal = numEl.textContent.trim();
  // 如果已经是输入框则忽略
  if (numEl.tagName === "INPUT") return;

  const input = document.createElement("input");
  input.type = "number";
  input.min = "1";
  input.value = currentVal;
  input.className = numEl.className;
  input.id = numEl.id;
  input.style.width = "40px";
  input.style.height = "28px";
  input.style.textAlign = "center";
  input.style.fontSize = "13px";
  input.style.fontWeight = "700";
  input.style.color = webSettings.accentColor;
  input.style.border = `2px solid ${webSettings.accentColor}`;
  input.style.borderRadius = "6px";
  input.style.outline = "none";
  input.style.background = "white";

  let submitted = false;
  const restore = () => {
    if (input.parentNode) input.parentNode.replaceChild(numEl, input);
  };
  const jump = () => {
    if (submitted) return;
    submitted = true;
    const val = parseInt(input.value, 10);
    restore();
    if (Number.isFinite(val) && val > 0) goToPage(val);
  };

  input.onkeydown = function(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      jump();
    }
    if (e.key === "Escape") {
      submitted = true;
      restore();
    }
  };
  input.onblur = jump;

  numEl.parentNode.replaceChild(input, numEl);
  input.focus();
  input.select();
}

let defaultDocumentTitle = document.title;
let mediaSessionSyncTimer = 0;
let mediaSessionSyncVersion = 0;
let lastBluetoothLyricLine = "";
const mediaSessionCoverCache = new Map();

function mediaSessionControllerSupported() {
  return typeof navigator !== "undefined" && !!navigator.mediaSession;
}

function mediaSessionMetadataSupported() {
  return (
    mediaSessionControllerSupported() &&
    typeof window.MediaMetadata === "function"
  );
}

function getCurrentAPlayerAudio() {
  if (!ap || !ap.list || !Array.isArray(ap.list.audios)) return null;
  const index = ap.list.index;
  if (typeof index !== "number" || index < 0) return null;
  return ap.list.audios[index] || null;
}

function syncCurrentMediaDuration() {
  const playerAudio = getCurrentAPlayerAudio();
  const duration = Number(ap?.audio?.duration);
  if (
    !playerAudio ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > 24 * 60 * 60
  ) {
    return;
  }

  playerAudio.duration = duration;
  const card = findSongCardById(getPlaybackCardID(playerAudio));
  if (card) {
    card.dataset.duration = String(duration);
    card.dataset.sortDuration = String(Math.round(duration));
    const tag = card.querySelector(".tag-duration");
    if (tag) tag.textContent = formatDuration(duration);
  }
  if (
    window.VideoGen?.data &&
    window.VideoGen.data.id ===
      String(playerAudio.custom_id || playerAudio.original_id || "")
  ) {
    window.VideoGen.data.duration = duration;
  }
}

function getPlaybackCardID(audio) {
  return String(audio?.original_id || audio?.custom_id || "").trim();
}

function buildMediaSessionTrackKey(audio = getCurrentAPlayerAudio()) {
  if (!audio) return "";

  const customId = String(audio.custom_id || "").trim();
  if (customId) return customId;

  const source = String(audio.source || "").trim();
  const name = String(audio.name || "").trim();
  const artist = String(audio.artist || "").trim();
  if (!source && !name && !artist) return "";

  return `${source}::${name}::${artist}`;
}

function normalizeMediaSessionURL(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  try {
    return new URL(raw, window.location.href).toString();
  } catch (_) {
    return raw;
  }
}

function isTransientMediaSessionURL(value) {
  const lowered = String(value || "")
    .trim()
    .toLowerCase();
  return lowered.startsWith("data:") || lowered.startsWith("blob:");
}

function extractURLFromBackgroundImage(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  const match = raw.match(/^url\((['"]?)(.*)\1\)$/i);
  if (!match || !match[2]) return "";
  return match[2].trim();
}

function buildMediaSessionCoverURL(audio = getCurrentAPlayerAudio()) {
  const candidates = [];
  const trackKey = buildMediaSessionTrackKey(audio);

  if (audio) {
    candidates.push({
      url: audio.cover,
      source: audio.source || "",
    });
  }

  const currentId =
    getPlaybackCardID(audio) || String(currentPlayingId || "").trim();
  if (currentId) {
    const card = Array.from(document.querySelectorAll(".song-card")).find(
      (item) => item?.dataset?.id === currentId,
    );
    if (card) {
      const imgEl = card.querySelector(".cover-wrapper img");
      if (imgEl && imgEl.src) {
        candidates.unshift({
          url: imgEl.src,
          source: card.dataset.source || audio?.source || "",
        });
      }

      if (card.dataset.cover) {
        candidates.push({
          url: card.dataset.cover,
          source: card.dataset.source || audio?.source || "",
        });
      }
    }
  }

  const apPic = document.querySelector(".aplayer-pic");
  if (apPic?.style?.backgroundImage) {
    const playerCover = extractURLFromBackgroundImage(
      apPic.style.backgroundImage,
    );
    if (playerCover) {
      candidates.unshift({
        url: playerCover,
        source: audio?.source || "",
      });
    }
  }

  const fallbackCandidates = [];
  const seen = new Set();
  for (const candidate of candidates) {
    const normalized = normalizeMediaSessionURL(candidate?.url);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);

    if (isTransientMediaSessionURL(normalized)) {
      fallbackCandidates.push(normalized);
      continue;
    }

    try {
      const parsed = new URL(normalized, window.location.href);
      if (
        parsed.origin === window.location.origin &&
        parsed.pathname === `${API_ROOT}/cover_proxy`
      ) {
        const resolved = parsed.toString();
        if (trackKey) {
          mediaSessionCoverCache.set(trackKey, resolved);
        }
        return resolved;
      }

      const proxy = new URL(`${API_ROOT}/cover_proxy`, window.location.href);
      proxy.searchParams.set("url", parsed.toString());
      const sourceValue = String(candidate?.source || "").trim();
      if (sourceValue) {
        proxy.searchParams.set("source", sourceValue);
      }
      const resolved = proxy.toString();
      if (trackKey) {
        mediaSessionCoverCache.set(trackKey, resolved);
      }
      return resolved;
    } catch (_) {
      if (trackKey) {
        mediaSessionCoverCache.set(trackKey, normalized);
      }
      return normalized;
    }
  }

  if (trackKey) {
    const cached = mediaSessionCoverCache.get(trackKey);
    if (cached) {
      return cached;
    }
  }

  // Do not expose transient blob/data artwork URLs to MediaSession.
  // They often expire quickly and cause a visible "flash then disappear" effect on MPRIS clients.
  if (fallbackCandidates.length > 0 && trackKey) {
    const cached = mediaSessionCoverCache.get(trackKey);
    if (cached && !isTransientMediaSessionURL(cached)) {
      return cached;
    }
  }

  return "";
}

function buildMediaSessionArtwork(audio = getCurrentAPlayerAudio()) {
  const src = buildMediaSessionCoverURL(audio);
  if (!src) return [];

  return [{ src }];
}

function updateDocumentTitleForMedia(audio) {
  if (!audio || !audio.name) {
    document.title = defaultDocumentTitle;
    return;
  }

  const parts = [audio.name];
  if (audio.artist) {
    parts.push(audio.artist);
  }
  document.title = `${parts.join(" - ")} | music-dl`;
}

function shouldPreserveMediaSessionMetadata() {
  return !!ap?.list?.audios?.length;
}

// 车机蓝牙通常只读取系统媒体信息的 title/artist。开启后把当前歌词行放到
// title，原歌曲信息放到 artist；默认关闭，避免影响普通媒体通知。
function currentBluetoothLyricLine() {
  if (!webSettings.bluetoothLyric) return "";
  const node = document.querySelector(".aplayer-lrc-current");
  if (!node) return "";
  const text = String(node.textContent || "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 160 ? `${text.slice(0, 157)}...` : text;
}

function bluetoothLyricMediaArtist(audio) {
  const name = String(audio?.name || "").trim();
  const artist = String(audio?.artist || "").trim();
  if (!name) return artist;
  return artist ? `${name} - ${artist}` : name;
}

function syncBluetoothLyricMediaSession() {
  if (!webSettings.bluetoothLyric) return;
  const line = currentBluetoothLyricLine();
  if (line === lastBluetoothLyricLine) return;
  lastBluetoothLyricLine = line;
  syncMediaSession();
}

function updateMediaSessionMetadata(audio = getCurrentAPlayerAudio()) {
  if (!mediaSessionControllerSupported()) return;

  if (!audio) {
    if (shouldPreserveMediaSessionMetadata()) {
      return;
    }
    if (mediaSessionMetadataSupported()) {
      navigator.mediaSession.metadata = null;
    }
    updateDocumentTitleForMedia(null);
    return;
  }

  if (!mediaSessionMetadataSupported()) {
    updateDocumentTitleForMedia(audio);
    return;
  }

  const lyricLine = currentBluetoothLyricLine();
  const metadata = {
    title: lyricLine || audio.name || "music-dl",
    artist: lyricLine ? bluetoothLyricMediaArtist(audio) : audio.artist || "",
  };

  if (audio.album) {
    metadata.album = audio.album;
  }

  const artwork = buildMediaSessionArtwork(audio);
  if (artwork.length > 0) {
    metadata.artwork = artwork;
  }

  navigator.mediaSession.metadata = new MediaMetadata(metadata);
  updateDocumentTitleForMedia(audio);
}

function updateMediaSessionPlaybackState() {
  if (!mediaSessionControllerSupported()) return;

  const audio = getCurrentAPlayerAudio();
  if (!ap?.audio || !audio) {
    navigator.mediaSession.playbackState = "none";
    return;
  }

  navigator.mediaSession.playbackState = ap.audio.paused ? "paused" : "playing";
}

function updateMediaSessionPositionState() {
  if (!mediaSessionControllerSupported()) return;
  if (
    !ap?.audio ||
    typeof navigator.mediaSession.setPositionState !== "function"
  )
    return;

  const duration = Number(ap.audio.duration);
  const position = Number(ap.audio.currentTime);
  const playbackRate = Number(ap.audio.playbackRate) || 1;

  if (!Number.isFinite(duration) || duration <= 0) return;
  if (!Number.isFinite(position) || position < 0) return;

  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate,
      position: Math.min(position, duration),
    });
  } catch (_) {}
}

function syncMediaSession(audio = getCurrentAPlayerAudio()) {
  if (!mediaSessionControllerSupported()) return;
  updateMediaSessionMetadata(audio);
  updateMediaSessionPlaybackState();
  updateMediaSessionPositionState();
}

function scheduleMediaSessionSync(
  audio = getCurrentAPlayerAudio(),
  delayMs = 160,
) {
  if (!mediaSessionControllerSupported()) return;

  const expectedId = String(audio?.custom_id || "").trim();
  const syncVersion = ++mediaSessionSyncVersion;

  if (mediaSessionSyncTimer) {
    clearTimeout(mediaSessionSyncTimer);
  }

  mediaSessionSyncTimer = setTimeout(
    () => {
      if (syncVersion !== mediaSessionSyncVersion) return;

      const currentAudio = getCurrentAPlayerAudio();
      if (
        expectedId &&
        currentAudio &&
        String(currentAudio.custom_id || "").trim() !== expectedId
      ) {
        return;
      }

      syncMediaSession(currentAudio || audio);
    },
    Math.max(0, Number(delayMs) || 0),
  );
}

function clearMediaSession() {
  if (!mediaSessionControllerSupported()) return;
  mediaSessionSyncVersion++;
  if (mediaSessionSyncTimer) {
    clearTimeout(mediaSessionSyncTimer);
    mediaSessionSyncTimer = 0;
  }
  if (mediaSessionMetadataSupported()) {
    navigator.mediaSession.metadata = null;
  }
  navigator.mediaSession.playbackState = "none";
  updateDocumentTitleForMedia(null);
}

function switchTrackByOffset(offset) {
  if (!ap?.list?.audios?.length) return;

  const total = ap.list.audios.length;
  const currentIndex =
    typeof ap.list.index === "number" && ap.list.index >= 0 ? ap.list.index : 0;
  const nextIndex = (currentIndex + offset + total) % total;

  ap.list.switch(nextIndex);
  ap.play();
}

function seekCurrentTrack(position) {
  if (!ap?.audio) return;

  const duration = Number(ap.audio.duration);
  if (!Number.isFinite(duration) || duration <= 0) return;

  const target = Math.max(0, Math.min(duration, Number(position) || 0));
  try {
    if (typeof ap.audio.fastSeek === "function") {
      ap.audio.fastSeek(target);
    } else {
      ap.audio.currentTime = target;
    }
  } catch (_) {
    ap.audio.currentTime = target;
  }

  updateMediaSessionPositionState();
}

function adjustCurrentTrackPosition(offset) {
  if (!ap?.audio) return;
  seekCurrentTrack((Number(ap.audio.currentTime) || 0) + offset);
}

function registerMediaSessionAction(action, handler) {
  if (!mediaSessionControllerSupported()) return;
  try {
    navigator.mediaSession.setActionHandler(action, handler);
  } catch (_) {}
}

function bindMediaSessionAudioEvents() {
  if (!ap?.audio || ap.audio.dataset.mediaSessionBound === "1") return;

  ap.audio.dataset.mediaSessionBound = "1";
  const syncPosition = () => updateMediaSessionPositionState();
  const syncState = () => {
    updateMediaSessionPlaybackState();
    updateMediaSessionPositionState();
  };

  [
    "timeupdate",
    "durationchange",
    "loadedmetadata",
    "seeked",
    "ratechange",
  ].forEach((eventName) => {
    ap.audio.addEventListener(eventName, syncPosition);
  });
  ["play", "pause"].forEach((eventName) => {
    ap.audio.addEventListener(eventName, syncState);
  });
  ap.audio.addEventListener("timeupdate", syncBluetoothLyricMediaSession);
  ap.audio.addEventListener("loadedmetadata", () => {
    syncMediaSession();
    scheduleMediaSessionSync(getCurrentAPlayerAudio(), 180);
  });
}

function setupMediaSession() {
  if (!mediaSessionControllerSupported()) return;

  bindMediaSessionAudioEvents();

  registerMediaSessionAction("play", () => {
    if (!ap?.list?.audios?.length) return;
    resumeVideoGenAudioRouting();
    ap.play();
  });
  registerMediaSessionAction("pause", () => {
    ap?.pause();
  });
  registerMediaSessionAction("stop", () => {
    ap?.pause();
    seekCurrentTrack(0);
    syncMediaSession();
  });
  registerMediaSessionAction("previoustrack", () => {
    switchTrackByOffset(-1);
  });
  registerMediaSessionAction("nexttrack", () => {
    switchTrackByOffset(1);
  });
  registerMediaSessionAction("seekbackward", (details) => {
    adjustCurrentTrackPosition(-(Number(details?.seekOffset) || 10));
  });
  registerMediaSessionAction("seekforward", (details) => {
    adjustCurrentTrackPosition(Number(details?.seekOffset) || 10);
  });
  registerMediaSessionAction("seekto", (details) => {
    if (!details || typeof details.seekTime !== "number") return;
    seekCurrentTrack(details.seekTime);
  });

  bindMediaKeyFallback();
  syncMediaSession();
}

let mediaKeysBound = false;

// bindMediaKeyFallback 监听 WebView 经 DOM 下发的媒体键（部分车机/头机会把方向盘
// 媒体键作为 KeyboardEvent 送进网页），作为系统 MediaSession 之外的兜底切歌途径。
function bindMediaKeyFallback() {
  if (mediaKeysBound) return;
  mediaKeysBound = true;

  document.addEventListener("keydown", function (event) {
    if (event.defaultPrevented || event.isComposing) return;
    if (
      typeof ap === "undefined" ||
      !ap ||
      !ap.list ||
      !ap.list.audios ||
      ap.list.audios.length === 0
    )
      return;

    switch (event.key) {
      case "MediaTrackNext":
        event.preventDefault();
        switchTrackByOffset(1);
        break;
      case "MediaTrackPrevious":
        event.preventDefault();
        switchTrackByOffset(-1);
        break;
      case "MediaPlayPause":
        event.preventDefault();
        togglePlayback();
        break;
      case "MediaStop":
        event.preventDefault();
        if (ap.audio) ap.pause();
        break;
      default:
        break;
    }
  });
}

const KaraokeLyrics = (() => {
  const timeRe = /\[(\d+):(\d+)\.(\d{1,3})\]/g;
  const fallbackLineDuration = 1200;
  let container = null;
  let body = null;
  let currentKey = "";
  let groups = [];
  let activeIndex = -1;
  // 当前句子的字节点缓存，逐帧只改这几个节点。
  let activeWords = [];
  let visible = false;
  let animationFrame = 0;

  function getProgress(ms, start, end) {
    if (ms <= start) return 0;
    if (!Number.isFinite(end) || end <= start) return 1;
    return Math.max(0, Math.min(1, (ms - start) / (end - start)));
  }

  function getLyricHost() {
    return (
      document.querySelector(".aplayer.aplayer-fixed .aplayer-lrc") ||
      document.querySelector(".aplayer-lrc") ||
      document.querySelector(
        ".aplayer.aplayer-fixed .aplayer-lrc .aplayer-lrc-contents",
      ) ||
      document.querySelector(".aplayer-lrc .aplayer-lrc-contents") ||
      document.body
    );
  }

  function ensureContainer() {
    const host = getLyricHost();
    if (!container) {
      container = document.createElement("div");
      container.id = "karaoke-lyrics";
      container.className = "karaoke-lyrics";
      container.hidden = true;
      container.innerHTML = '<div class="karaoke-lyrics-body"></div>';
      body = container.querySelector(".karaoke-lyrics-body");
    }
    // 挂在 body 上，避免被播放器/歌词容器裁剪或被播放条盖住。
    if (container.parentElement !== document.body) {
      document.body.appendChild(container);
    }
    container.dataset.fallback = "true";
    return container;
  }

  function stopLoop() {
    if (animationFrame) {
      cancelAnimationFrame(animationFrame);
      animationFrame = 0;
    }
  }

  function animationTick() {
    animationFrame = 0;
    update();
    if (visible && ap?.audio && !ap.audio.paused) {
      animationFrame = requestAnimationFrame(animationTick);
    }
  }

  function startLoop() {
    if (animationFrame || !visible || !ap?.audio) return;
    if (ap.audio.paused) {
      update();
      return;
    }
    animationFrame = requestAnimationFrame(animationTick);
  }

  function timeToMs(parts) {
    const minute = Number(parts[1]) || 0;
    const second = Number(parts[2]) || 0;
    let ms = String(parts[3] || "0");
    if (ms.length === 1) ms += "00";
    if (ms.length === 2) ms += "0";
    return minute * 60000 + second * 1000 + Number(ms.slice(0, 3));
  }

  function parseLine(line) {
    timeRe.lastIndex = 0;
    const matches = Array.from(line.matchAll(timeRe));
    if (matches.length === 0) return null;
    const start = timeToMs(matches[0]);
    const words = [];
    for (let i = 0; i < matches.length; i++) {
      const textStart = matches[i].index + matches[i][0].length;
      const textEnd =
        i + 1 < matches.length ? matches[i + 1].index : line.length;
      const text = line.slice(textStart, textEnd);
      if (!text) continue;
      words.push({
        start: timeToMs(matches[i]),
        end: i + 1 < matches.length ? timeToMs(matches[i + 1]) : null,
        text,
      });
    }
    const text = line.replace(timeRe, "").trim();
    return { start, words, text, verbatim: matches.length > 1 };
  }

  function normalizeGroupWords(
    sourceWords,
    groupStart,
    groupEnd,
    fallbackText,
  ) {
    const words =
      Array.isArray(sourceWords) && sourceWords.length > 0
        ? sourceWords
        : [{ text: fallbackText || "", start: groupStart, end: groupEnd }];
    return words
      .map((word, index) => {
        const start = Number(word?.start);
        const nextStart =
          index + 1 < words.length ? Number(words[index + 1]?.start) : NaN;
        let end = Number(word?.end);
        const safeStart = Number.isFinite(start) ? start : groupStart;
        if (!Number.isFinite(end) || end <= safeStart) {
          end =
            Number.isFinite(nextStart) && nextStart > safeStart
              ? nextStart
              : groupEnd;
        }
        return {
          text: String(word?.text || ""),
          start: safeStart,
          end,
        };
      })
      .filter((word) => word.text !== "");
  }

  function normalizeGroups(rawGroups) {
    return (rawGroups || [])
      .map((group, index, list) => {
        const start = Number(group?.start || 0);
        const nextStart =
          index + 1 < list.length ? Number(list[index + 1]?.start || 0) : 0;
        const end =
          nextStart > start ? nextStart : start + fallbackLineDuration;
        const lines = (group?.lines || []).map((line) => ({
          ...line,
          text: String(line?.text || ""),
          words: normalizeGroupWords(line?.words, start, end, line?.text),
        }));
        return { start, end, lines };
      })
      .filter((group) => group.lines.some((line) => line.text));
  }

  function parse(raw) {
    const map = new Map();
    let hasVerbatim = false;
    String(raw || "")
      .split(/\r?\n/)
      .forEach((rawLine) => {
        const line = rawLine.trim();
        if (!line || /^\[[A-Za-z]+:[^\]]*\]$/.test(line)) return;
        const parsed = parseLine(line);
        if (!parsed || !parsed.text) return;
        hasVerbatim = hasVerbatim || parsed.verbatim;
        if (!map.has(parsed.start)) {
          map.set(parsed.start, { start: parsed.start, lines: [] });
        }
        map.get(parsed.start).lines.push(parsed);
      });
    const result = normalizeGroups(
      Array.from(map.values()).sort((a, b) => a.start - b.start),
    );
    const hasMultiLang = result.some((group) => group.lines.length > 1);
    return {
      type: hasVerbatim || hasMultiLang ? "karaoke" : "line",
      groups: result,
    };
  }

  function looksLikeRomajiLine(line) {
    const text = String(line?.text || "").trim();
    if (!text) return false;
    const latinCount = (text.match(/[A-Za-z]/g) || []).length;
    const cjkOrKanaCount = (text.match(/[\u3040-\u30ff\u3400-\u9fff]/g) || [])
      .length;
    return latinCount > 0 && latinCount >= cjkOrKanaCount;
  }

  function splitGroupLines(lines) {
    const [orig, ...extras] = lines || [];
    let roma = null;
    let trans = null;
    extras.forEach((line) => {
      if (!roma && looksLikeRomajiLine(line)) {
        roma = line;
        return;
      }
      if (!trans) {
        trans = line;
        return;
      }
      if (!roma) {
        roma = line;
      }
    });
    return { orig, roma, trans };
  }

  function renderGroup(group, index) {
    const { orig, roma, trans } = splitGroupLines(group.lines);
    const renderWords = (words, fallbackStart, fallbackEnd) =>
      (words || [])
        .map((word) =>
          [
            `<span class="karaoke-word" data-start="${word.start || fallbackStart}" data-end="${word.end || fallbackEnd}" style="--karaoke-progress:0%;">`,
            `<span class="karaoke-word-base">${escapeHTML(word.text)}</span>`,
            `<span class="karaoke-word-fill">${escapeHTML(word.text)}</span>`,
            "</span>",
          ].join(""),
        )
        .join("");
    const renderLine = (line, className, useWordProgress) => {
      if (!line?.text) return "";
      const content =
        useWordProgress && Array.isArray(line.words) && line.words.length > 0
          ? renderWords(line.words, group.start, group.end)
          : escapeHTML(line.text);
      return `<div class="${className}">${content}</div>`;
    };
    return [
      `<div class="karaoke-group" data-index="${index}" data-start="${group.start}">`,
      renderLine(orig, "karaoke-orig", true),
      renderLine(roma, "karaoke-roma", !!roma?.verbatim),
      renderLine(trans, "karaoke-trans", !!trans?.verbatim),
      "</div>",
    ].join("");
  }

  function show(nextGroups) {
    ensureContainer();
    groups = nextGroups || [];
    activeIndex = -1;
    body.innerHTML = groups.map(renderGroup).join("");
    visible = groups.length > 0;
    // 先隐藏：等 update() 定位到具体一句再显示，避免列表上方浮出一条空白磨砂。
    container.hidden = true;
    document.body.classList.toggle("karaoke-lyrics-active", visible);
    startLoop();
  }

  function hide() {
    ensureContainer();
    stopLoop();
    visible = false;
    groups = [];
    activeIndex = -1;
    body.innerHTML = "";
    container.hidden = true;
    document.body.classList.remove("karaoke-lyrics-active");
  }

  async function load(audio) {
    ensureContainer();
    if (!floatingLyricsEnabled()) {
      currentKey = "";
      hide();
      return;
    }
    const key = `${audio?.source || ""}:${audio?.custom_id || ""}:${audio?.raw_lrc || audio?.lrc || ""}`;
    if (!audio || !key.trim()) {
      currentKey = "";
      hide();
      return;
    }
    if (key === currentKey) {
      update();
      return;
    }
    currentKey = key;
    hide();

    const url = audio.raw_lrc || audio.lrc;
    if (!url) return;
    try {
      const response = await fetch(url);
      if (!response.ok) return;
      const raw = await response.text();
      if (key !== currentKey) return;
      if (!floatingLyricsEnabled()) {
        currentKey = "";
        hide();
        return;
      }
      const parsed = parse(raw);
      if (parsed.type !== "karaoke") {
        hide();
        return;
      }
      show(parsed.groups);
      update();
      startLoop();
    } catch (_) {
      hide();
    }
  }

  function update() {
    if (!floatingLyricsEnabled()) return;
    if (!visible || !ap?.audio || groups.length === 0) return;
    const ms = Math.max(0, (Number(ap.audio.currentTime) || 0) * 1000);
    let nextIndex = -1;
    for (let i = 0; i < groups.length; i++) {
      if (ms >= groups[i].start) nextIndex = i;
      else break;
    }
    if (nextIndex < 0) {
      container.hidden = true;
      return;
    }

    const active = body.querySelector(
      `.karaoke-group[data-index="${nextIndex}"]`,
    );
    if (!active) return;
    container.hidden = false;
    if (nextIndex !== activeIndex) {
      // 三行视图：上一句 + 这一句 + 下一句，切换时整体向上一行滑动
      const oldActive = body.querySelector(".karaoke-group.active");
      const shift = oldActive ? oldActive.offsetHeight : 0;
      body.querySelectorAll(".karaoke-group").forEach((el) => {
        el.classList.remove("active", "karaoke-prev", "karaoke-next", "karaoke-visible", "leaving");
      });
      active.classList.add("active", "karaoke-visible");
      const prevLine = body.querySelector(
        `.karaoke-group[data-index="${nextIndex - 1}"]`,
      );
      const nextLine = body.querySelector(
        `.karaoke-group[data-index="${nextIndex + 1}"]`,
      );
      if (prevLine) prevLine.classList.add("karaoke-prev", "karaoke-visible");
      if (nextLine) nextLine.classList.add("karaoke-next", "karaoke-visible");

      if (shift > 0 && !container.hidden) {
        body.style.transition = "none";
        body.style.transform = `translateY(${shift}px)`;
        requestAnimationFrame(() => {
          body.style.transition =
            "transform 0.34s cubic-bezier(0.2, 0.8, 0.2, 1)";
          body.style.transform = "translateY(0)";
        });
      } else {
        body.style.transform = "translateY(0)";
      }
      activeIndex = nextIndex;
      // 只缓存当前这一句的字节点，逐帧时不必再扫描整页歌词。
      activeWords = Array.from(active.querySelectorAll(".karaoke-word")).map(
        (word) => ({
          el: word,
          start: Number(word.dataset.start || 0),
          end: Number(word.dataset.end || 0) || 0,
          lastValue: "",
          lastActive: null,
        }),
      );
    }
    for (const word of activeWords) {
      const end = word.end || word.start + fallbackLineDuration;
      const progress = getProgress(ms, word.start, end);
      // 核心修复：100% 进度时直接加上安全距离，防止强迫症切缝
      const value =
        progress === 1 ? "calc(100% + 8px)" : `${(progress * 100).toFixed(3)}%`;
      if (value !== word.lastValue) {
        word.lastValue = value;
        word.el.style.setProperty("--karaoke-progress", value);
      }
      const isActive = progress > 0 && progress < 1;
      if (isActive !== word.lastActive) {
        word.lastActive = isActive;
        word.el.classList.toggle("is-active", isActive);
      }
    }
  }

  function handlePlayStateChange(isPlaying) {
    if (!floatingLyricsEnabled()) {
      hide();
      return;
    }
    if (isPlaying) {
      startLoop();
      return;
    }
    update();
    stopLoop();
  }

  return { load, update, hide, parse, handlePlayStateChange };
})();

window.KaraokeLyrics = KaraokeLyrics;

// APlayer Config. APlayer is bundled with the app. Guard initialization so
// a player failure cannot interrupt the rest of the page.
let ap = null;
try {
  if (typeof APlayer === "undefined") {
    throw new Error("APlayer 资源未加载");
  }
  ap = new APlayer({
    container: document.getElementById("aplayer"),
    fixed: true,
    autoplay: false,
    theme: webSettings.accentColor,
    loop: "all",
    order: "list",
    preload: "metadata",
    volume: 0.7,
    listFolded: false,
    lrcType: 3,
    audio: [],
  });
} catch (error) {
  console.warn("[music-dl] APlayer 初始化失败，播放器功能不可用:", error);
}

window.ap = ap;

let scheduledPlayback = null;
let scheduledPlaybackTimer = null;
let scheduledPlaybackTicker = null;
let scheduledPlaybackTriggering = false;
let scheduledPlaybackPresetNextAt = 0;
let scheduledPlaybackEditingPresetMinutes = 0;
let scheduledPlaybackWaitingForTrackEnd = false;
let scheduledPlaybackWaitingEndedHandler = null;
let scheduledPlaybackWaitingTargetAt = 0;

function parseScheduledPlaybackTime(value) {
  const match = String(value || "")
    .trim()
    .match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return {
    hour,
    minute,
    time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
  };
}

function nextScheduledPlaybackTimestamp(timeValue, from = Date.now()) {
  const parsed = parseScheduledPlaybackTime(timeValue);
  if (!parsed) return 0;
  const candidate = new Date(from);
  candidate.setHours(parsed.hour, parsed.minute, 0, 0);
  if (candidate.getTime() <= from) {
    candidate.setDate(candidate.getDate() + 1);
  }
  return candidate.getTime();
}

function normalizeScheduledPlayback(raw, now = Date.now()) {
  if (!raw || typeof raw !== "object") return null;
  const parsed = parseScheduledPlaybackTime(raw.time);
  if (!parsed) return null;
  const nextAt = Number(raw.nextAt);
  if (!Number.isFinite(nextAt) || nextAt <= now) return null;
  const presetMinutes = Number(raw.presetMinutes);
  return {
    time: parsed.time,
    nextAt,
    ...([5, 15, 30, 60].includes(presetMinutes) ? { presetMinutes } : {}),
  };
}

function readScheduledPlayback() {
  let raw = null;
  try {
    raw = JSON.parse(
      localStorage.getItem(SCHEDULED_PLAYBACK_STORAGE_KEY) || "null",
    );
  } catch (_) {
    return null;
  }
  if (!raw) return null;
  const normalized = normalizeScheduledPlayback(raw);
  if (!normalized) {
    try {
      localStorage.removeItem(SCHEDULED_PLAYBACK_STORAGE_KEY);
    } catch (_) {
      // Ignore storage cleanup failures; the invalid schedule is already inactive.
    }
  }
  return normalized;
}

function persistScheduledPlayback() {
  try {
    if (scheduledPlayback) {
      localStorage.setItem(
        SCHEDULED_PLAYBACK_STORAGE_KEY,
        JSON.stringify(scheduledPlayback),
      );
    } else {
      localStorage.removeItem(SCHEDULED_PLAYBACK_STORAGE_KEY);
    }
  } catch (error) {
    console.warn("[music-dl] 无法保存定时停止设置:", error);
  }
}

function formatScheduledPlaybackDate(timestamp) {
  const target = new Date(timestamp);
  const now = new Date();
  const time = `${String(target.getHours()).padStart(2, "0")}:${String(
    target.getMinutes(),
  ).padStart(2, "0")}`;
  const targetDay = Date.UTC(
    target.getFullYear(),
    target.getMonth(),
    target.getDate(),
  );
  const nowDay = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const dayOffset = Math.round((targetDay - nowDay) / 86400000);
  if (dayOffset === 0) return `今天 ${time}`;
  if (dayOffset === 1) return `明天 ${time}`;
  return `${target.getMonth() + 1}月${target.getDate()}日 ${time}`;
}

function formatScheduledPlaybackCountdown(timestamp) {
  const totalSeconds = Math.max(0, Math.ceil((timestamp - Date.now()) / 1000));
  if (totalSeconds >= 3600) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    return `${hours} 小时 ${minutes} 分钟`;
  }
  if (totalSeconds >= 60) {
    const minutes = Math.floor(totalSeconds / 60);
    return `${minutes} 分 ${totalSeconds % 60} 秒`;
  }
  return `${totalSeconds} 秒`;
}

function formatScheduledPlaybackBadge(timestamp) {
  const totalSeconds = Math.max(0, Math.ceil((timestamp - Date.now()) / 1000));
  if (totalSeconds >= 3600) return `${Math.ceil(totalSeconds / 3600)}h`;
  if (totalSeconds >= 60) return `${Math.ceil(totalSeconds / 60)}m`;
  return `${totalSeconds}s`;
}

function syncScheduledPlaybackPresetButtons() {
  const presetMinutes = Number(
    scheduledPlaybackEditingPresetMinutes ||
      scheduledPlayback?.presetMinutes ||
      0,
  );
  document
    .querySelectorAll("[data-scheduled-playback-minutes]")
    .forEach((button) => {
      const selected =
        Number(button.dataset.scheduledPlaybackMinutes) === presetMinutes;
      button.setAttribute("aria-pressed", String(selected));
    });
}

function updateScheduledPlaybackUI() {
  const waiting = scheduledPlaybackWaitingForTrackEnd;
  const active = Boolean(scheduledPlayback) || waiting;
  const button = document.getElementById("scheduled-playback-toolbar-button");
  const badge = document.getElementById("scheduled-playback-toolbar-badge");
  const status = document.querySelector(".scheduled-playback-status");
  const statusTitle = document.getElementById("scheduled-playback-status-title");
  const statusCopy = document.getElementById("scheduled-playback-status-copy");
  const activePanel = document.getElementById("scheduled-playback-active");
  const activeTarget = document.getElementById("scheduled-playback-active-target");
  const activeCountdown = document.getElementById(
    "scheduled-playback-active-countdown",
  );

  if (button) {
    button.classList.toggle("is-scheduled", active);
    button.classList.toggle("is-waiting", waiting);
    button.setAttribute("aria-pressed", String(active));
    const label = waiting
      ? "定时停止：等待当前歌曲播放结束后暂停"
      : active
        ? "定时停止：" +
          formatScheduledPlaybackDate(scheduledPlayback.nextAt) +
          "，还有 " +
          formatScheduledPlaybackCountdown(scheduledPlayback.nextAt)
        : "定时停止";
    button.title = label;
    button.setAttribute("aria-label", label);
  }
  if (badge) {
    badge.hidden = !active;
    badge.textContent = waiting
      ? "等待"
      : active
        ? formatScheduledPlaybackBadge(scheduledPlayback.nextAt)
        : "";
  }
  status?.classList.toggle("is-waiting", waiting);
  if (statusTitle && statusCopy) {
    statusTitle.textContent = waiting
      ? "等待当前歌曲结束"
      : active
        ? "已设置定时停止"
        : "尚未设置定时停止";
    statusCopy.textContent = waiting
      ? "定时时间已到；当前歌曲自然播放结束后将自动暂停。"
      : active
        ? formatScheduledPlaybackDate(scheduledPlayback.nextAt) +
          "到达后，当前歌曲播放完毕再暂停"
        : "选择时间后，到点时会等当前歌曲播放完毕再暂停，播放清单会保留。";
  }
  if (activePanel) activePanel.hidden = !active;
  if (activeTarget && activeCountdown && active) {
    if (waiting) {
      activeTarget.textContent = "等待当前歌曲播放结束";
      activeCountdown.textContent = scheduledPlaybackWaitingTargetAt
        ? "定时时间 " +
          formatScheduledPlaybackDate(scheduledPlaybackWaitingTargetAt) +
          " 已到"
        : "播放停止后，定时任务结束";
    } else {
      activeTarget.textContent = formatScheduledPlaybackDate(
        scheduledPlayback.nextAt,
      );
      activeCountdown.textContent =
        "还有 " +
        formatScheduledPlaybackCountdown(scheduledPlayback.nextAt);
    }
  }
  syncScheduledPlaybackPresetButtons();
}

function scheduleScheduledPlaybackWake() {
  if (scheduledPlaybackTimer) {
    clearTimeout(scheduledPlaybackTimer);
    scheduledPlaybackTimer = null;
  }
  if (!scheduledPlayback) return;
  const untilTrigger = Math.max(0, scheduledPlayback.nextAt - Date.now());
  const delay = Math.min(untilTrigger, SCHEDULED_PLAYBACK_WAKE_INTERVAL_MS);
  scheduledPlaybackTimer = window.setTimeout(() => {
    scheduledPlaybackTimer = null;
    checkScheduledPlayback();
  }, delay);
}

function checkScheduledPlayback() {
  if (!scheduledPlayback || scheduledPlaybackTriggering) return;
  if (Date.now() < scheduledPlayback.nextAt) {
    scheduleScheduledPlaybackWake();
    updateScheduledPlaybackUI();
    return;
  }
  void triggerScheduledPlayback();
}

function clearScheduledPlaybackWait() {
  if (scheduledPlaybackWaitingEndedHandler && ap?.audio) {
    ap.audio.removeEventListener(
      "ended",
      scheduledPlaybackWaitingEndedHandler,
      true,
    );
  }
  scheduledPlaybackWaitingEndedHandler = null;
  scheduledPlaybackWaitingForTrackEnd = false;
  scheduledPlaybackWaitingTargetAt = 0;
}

function triggerScheduledPlayback() {
  if (!scheduledPlayback || scheduledPlaybackTriggering) return;
  scheduledPlaybackTriggering = true;
  const scheduledTargetAt = scheduledPlayback.nextAt;
  scheduledPlayback = null;
  persistScheduledPlayback();
  scheduleScheduledPlaybackWake();
  updateScheduledPlaybackUI();

  try {
    if (!ap?.audio) {
      throw new Error("播放器尚未准备好");
    }
    const wasPlaying = !ap.audio.paused && !ap.audio.ended;
    if (wasPlaying) {
      clearScheduledPlaybackWait();
      scheduledPlaybackWaitingForTrackEnd = true;
      scheduledPlaybackWaitingTargetAt = scheduledTargetAt;
      const audio = ap.audio;
      const handleEnded = (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        audio.removeEventListener("ended", handleEnded, true);
        scheduledPlaybackWaitingEndedHandler = null;
        scheduledPlaybackWaitingForTrackEnd = false;
        scheduledPlaybackWaitingTargetAt = 0;
        try {
          ap.pause();
        } catch (_) {}
        currentPlayingId = null;
        window.currentPlayingId = null;
        highlightCard(null);
        syncAllPlayButtons();
        syncTaskbarPlaybackState();
        scheduleMediaSessionSync(getCurrentAPlayerAudio(), 180);
        KaraokeLyrics.hide();
        updateScheduledPlaybackUI();
        showToast(
          "定时停止已执行",
          "当前歌曲已经播放完毕，播放器已暂停，播放清单会保留。",
          "success",
          5000,
        );
      };
      scheduledPlaybackWaitingEndedHandler = handleEnded;
      audio.addEventListener("ended", handleEnded, {
        capture: true,
        once: true,
      });
      showToast(
        "等待当前歌曲结束",
        "定时时间已到；当前歌曲播放结束后会自动暂停。",
        "info",
        5000,
      );
    } else {
      ap.pause();
      showToast(
        "定时停止已触发",
        "播放器当前已经处于暂停状态。",
        "info",
        5000,
      );
    }
  } catch (error) {
    clearScheduledPlaybackWait();
    showToast(
      "定时停止失败",
      error?.message || "无法暂停播放器，请手动点击暂停按钮。",
      "error",
      9000,
    );
  } finally {
    scheduledPlaybackTriggering = false;
    scheduleScheduledPlaybackWake();
    updateScheduledPlaybackUI();
  }
}

function defaultScheduledPlaybackTime() {
  const target = new Date(Date.now() + 30 * 60 * 1000);
  return `${String(target.getHours()).padStart(2, "0")}:${String(
    target.getMinutes(),
  ).padStart(2, "0")}`;
}

function applyScheduledPlaybackPreset(minutes) {
  const duration = Math.min(
    24 * 60,
    Math.max(1, Number(minutes) || 0),
  );
  const target = new Date(Date.now() + duration * 60 * 1000);
  const input = document.getElementById("scheduled-playback-time");
  if (!input) return;
  scheduledPlaybackPresetNextAt = target.getTime();
  scheduledPlaybackEditingPresetMinutes = duration;
  input.value = `${String(target.getHours()).padStart(2, "0")}:${String(
    target.getMinutes(),
  ).padStart(2, "0")}`;
  document
    .querySelectorAll("[data-scheduled-playback-minutes]")
    .forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String(Number(button.dataset.scheduledPlaybackMinutes) === duration),
      );
    });
}

function openScheduledPlaybackModal() {
  const modal = document.getElementById("scheduledPlaybackModal");
  const timeInput = document.getElementById("scheduled-playback-time");
  scheduledPlaybackPresetNextAt = 0;
  scheduledPlaybackEditingPresetMinutes = 0;
  if (timeInput) {
    timeInput.value =
      scheduledPlayback?.time || timeInput.value || defaultScheduledPlaybackTime();
  }
  updateScheduledPlaybackUI();
  if (modal) modal.style.display = "flex";
  window.setTimeout(() => timeInput?.focus(), 0);
}

function closeScheduledPlaybackModal() {
  const modal = document.getElementById("scheduledPlaybackModal");
  if (modal) modal.style.display = "none";
}

function saveScheduledPlayback(event) {
  event?.preventDefault();
  const timeValue = document.getElementById("scheduled-playback-time")?.value;
  const parsed = parseScheduledPlaybackTime(timeValue);
  if (!parsed) {
    showToast("时间格式不正确", "请选择有效的停止时间。", "error");
    return false;
  }
  const nextAt =
    scheduledPlaybackPresetNextAt > Date.now()
      ? scheduledPlaybackPresetNextAt
      : nextScheduledPlaybackTimestamp(parsed.time);
  const selectedPreset = Array.from(
    document.querySelectorAll("[data-scheduled-playback-minutes]"),
  ).find((button) => button.getAttribute("aria-pressed") === "true");
  const presetMinutes =
    scheduledPlaybackPresetNextAt > Date.now() && selectedPreset
      ? Number(selectedPreset.dataset.scheduledPlaybackMinutes)
      : 0;
  scheduledPlayback = {
    time: parsed.time,
    nextAt,
    ...(presetMinutes > 0 ? { presetMinutes } : {}),
  };
  scheduledPlaybackPresetNextAt = 0;
  scheduledPlaybackEditingPresetMinutes = 0;
  persistScheduledPlayback();
  scheduleScheduledPlaybackWake();
  updateScheduledPlaybackUI();
  closeScheduledPlaybackModal();
  showToast(
    "定时停止已设置",
    formatScheduledPlaybackDate(scheduledPlayback.nextAt) +
      "到达后，当前歌曲播放完毕再暂停。请保持页面运行。",
    "success",
    5000,
  );
  return false;
}

function cancelScheduledPlayback(showFeedback = true) {
  clearScheduledPlaybackWait();
  scheduledPlayback = null;
  scheduledPlaybackPresetNextAt = 0;
  scheduledPlaybackEditingPresetMinutes = 0;
  persistScheduledPlayback();
  scheduleScheduledPlaybackWake();
  updateScheduledPlaybackUI();
  if (showFeedback) {
    showToast("定时停止已取消", "播放器不会再按原计划自动暂停。", "info", 3500);
  }
}

function initializeScheduledPlayback() {
  try {
    localStorage.removeItem(SCHEDULED_PLAYBACK_LEGACY_STORAGE_KEY);
  } catch (_) {
    // Legacy schedules are ignored even if local storage is unavailable.
  }
  scheduledPlayback = readScheduledPlayback();
  scheduleScheduledPlaybackWake();
  updateScheduledPlaybackUI();
  if (!scheduledPlaybackTicker) {
    scheduledPlaybackTicker = window.setInterval(updateScheduledPlaybackUI, 1000);
  }

  document
    .querySelectorAll("[data-scheduled-playback-minutes]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        applyScheduledPlaybackPreset(
          Number(button.dataset.scheduledPlaybackMinutes),
        );
      });
    });

  document
      .getElementById("scheduled-playback-time")
      ?.addEventListener("input", () => {
        scheduledPlaybackPresetNextAt = 0;
        scheduledPlaybackEditingPresetMinutes = 0;
        document
          .querySelectorAll("[data-scheduled-playback-minutes]")
          .forEach((button) => button.setAttribute("aria-pressed", "false"));
      });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkScheduledPlayback();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const modal = document.getElementById("scheduledPlaybackModal");
    if (!modal || window.getComputedStyle(modal).display === "none") return;
    event.preventDefault();
    closeScheduledPlaybackModal();
  });
  window.addEventListener("focus", checkScheduledPlayback);
  window.addEventListener("pageshow", checkScheduledPlayback);
}

window.musicDlScheduledStop = {
  open: openScheduledPlaybackModal,
  cancel: cancelScheduledPlayback,
  getState: () => ({
    schedule: scheduledPlayback ? { ...scheduledPlayback } : null,
    waitingForTrackEnd: scheduledPlaybackWaitingForTrackEnd,
  }),
};

initializeScheduledPlayback();

function resumeVideoGenAudioRouting() {
  const videoGen = window.VideoGen;
  if (videoGen && typeof videoGen.resumeAudioRouting === "function") {
    videoGen.resumeAudioRouting();
  }
}

// Resume the prepared Web Audio graph during the user's gesture, before
// APlayer starts playback. This avoids rerouting active audio when the user
// later opens the player-cover detail view.
document.addEventListener("pointerdown", resumeVideoGenAudioRouting, {
  capture: true,
  passive: true,
});
document.addEventListener("keydown", resumeVideoGenAudioRouting, {
  capture: true,
});

const VOLUME_NORM_TARGET_RMS = 0.16;
const VOLUME_NORM_SILENCE_RMS = 0.008;
const VOLUME_NORM_MIN_GAIN = 0.35;
const VOLUME_NORM_MAX_GAIN = 3.0;
const VOLUME_NORM_TICK_MS = 100;
const VOLUME_NORM_CACHE_LIMIT = 200;

let volumeNormTimer = null;
let volumeNormBuffer = null;
let volumeNormTrackKey = "";
let volumeNormEmaRms = 0;
let volumeNormSamples = 0;
let volumeNormCurrentGain = 1;
const volumeNormTrackGainCache = new Map();

function currentVolumeNormTrackKey() {
  const audio = getCurrentAPlayerAudio();
  if (!audio) return "";
  const id = String(audio.custom_id || audio.original_id || "").trim();
  const source = String(audio.source || audio.original_source || "").trim();
  if (id || source) return `${source}:${id}`;
  return String(audio.url || ap?.audio?.currentSrc || "").trim();
}

function resetVolumeNormalizerForTrack(trackKey) {
  volumeNormTrackKey = trackKey || "";
  volumeNormEmaRms = 0;
  volumeNormSamples = 0;
  const cached = trackKey ? volumeNormTrackGainCache.get(trackKey) : null;
  volumeNormCurrentGain =
    typeof cached === "number" && Number.isFinite(cached) ? cached : 1;
  if (
    webSettings.normalizePlaybackVolume &&
    window.VideoGen &&
    typeof window.VideoGen.setNormalizationGain === "function"
  ) {
    window.VideoGen.setNormalizationGain(volumeNormCurrentGain, 0.16);
  }
}

function rememberVolumeNormTrackGain(trackKey, gain) {
  if (!trackKey || !Number.isFinite(gain)) return;
  if (
    !volumeNormTrackGainCache.has(trackKey) &&
    volumeNormTrackGainCache.size >= VOLUME_NORM_CACHE_LIMIT
  ) {
    const oldest = volumeNormTrackGainCache.keys().next().value;
    if (oldest !== undefined) volumeNormTrackGainCache.delete(oldest);
  }
  volumeNormTrackGainCache.set(trackKey, gain);
}

function measureAnalyserRMS(analyser) {
  if (!analyser) return 0;
  const size = analyser.fftSize || 2048;
  if (!volumeNormBuffer || volumeNormBuffer.length !== size) {
    volumeNormBuffer = new Float32Array(size);
  }
  if (typeof analyser.getFloatTimeDomainData === "function") {
    analyser.getFloatTimeDomainData(volumeNormBuffer);
  } else {
    const bytes = new Uint8Array(size);
    analyser.getByteTimeDomainData(bytes);
    for (let i = 0; i < size; i++) {
      volumeNormBuffer[i] = (bytes[i] - 128) / 128;
    }
  }
  let sumSquares = 0;
  for (let i = 0; i < size; i++) {
    const sample = volumeNormBuffer[i];
    sumSquares += sample * sample;
  }
  return Math.sqrt(sumSquares / size);
}

function stepPlaybackVolumeNormalizer() {
  if (!webSettings.normalizePlaybackVolume) return;
  const videoGen = window.VideoGen;
  if (!videoGen || !ap?.audio || ap.audio.paused || ap.audio.ended) return;

  if (!videoGen._audioRoutingConnected && typeof videoGen.prepareAudioRouting === "function") {
    videoGen.prepareAudioRouting({ resume: true });
  }
  if (!videoGen.analyser || typeof videoGen.setNormalizationGain !== "function") {
    return;
  }

  const trackKey = currentVolumeNormTrackKey();
  if (trackKey !== volumeNormTrackKey) {
    resetVolumeNormalizerForTrack(trackKey);
  }

  const mediaVolume = ap.audio.muted ? 0 : Number(ap.audio.volume);
  if (!Number.isFinite(mediaVolume) || mediaVolume < 0.02) return;

  const measuredRms = measureAnalyserRMS(videoGen.analyser);
  const sourceRms = measuredRms / mediaVolume;
  if (!Number.isFinite(sourceRms) || sourceRms < VOLUME_NORM_SILENCE_RMS) {
    return;
  }

  volumeNormSamples += 1;
  const fastLock = volumeNormSamples <= 15;
  const alpha = fastLock ? 0.28 : 0.06;
  volumeNormEmaRms =
    volumeNormEmaRms > 0
      ? volumeNormEmaRms * (1 - alpha) + sourceRms * alpha
      : sourceRms;

  const desiredGain = Math.min(
    VOLUME_NORM_MAX_GAIN,
    Math.max(VOLUME_NORM_MIN_GAIN, VOLUME_NORM_TARGET_RMS / volumeNormEmaRms),
  );
  volumeNormCurrentGain = desiredGain;
  videoGen.setNormalizationGain(desiredGain, fastLock ? 0.25 : 0.85);
  if (volumeNormSamples >= 25 && trackKey) {
    rememberVolumeNormTrackGain(trackKey, desiredGain);
  }
}

function syncPlaybackVolumeNormalizer() {
  const enabled = !!webSettings.normalizePlaybackVolume;
  const videoGen = window.VideoGen;
  if (videoGen && typeof videoGen.setVolumeNormalizationEnabled === "function") {
    videoGen.setVolumeNormalizationEnabled(enabled);
  }
  if (enabled) {
    const trackKey = currentVolumeNormTrackKey();
    if (trackKey !== volumeNormTrackKey) {
      resetVolumeNormalizerForTrack(trackKey);
    } else if (
      videoGen &&
      typeof videoGen.setNormalizationGain === "function"
    ) {
      videoGen.setNormalizationGain(volumeNormCurrentGain, 0.2);
    }
    if (!volumeNormTimer) {
      volumeNormTimer = setInterval(
        stepPlaybackVolumeNormalizer,
        VOLUME_NORM_TICK_MS,
      );
    }
  } else {
    if (volumeNormTimer) {
      clearInterval(volumeNormTimer);
      volumeNormTimer = null;
    }
  }
}

if (ap?.audio) {
  ap.audio.addEventListener("loadedmetadata", () => {
    const trackKey = currentVolumeNormTrackKey();
    if (trackKey !== volumeNormTrackKey) {
      resetVolumeNormalizerForTrack(trackKey);
    }
  });
  ap.audio.addEventListener("play", () => {
    if (webSettings.normalizePlaybackVolume) {
      syncPlaybackVolumeNormalizer();
    }
  });
}
if (ap && typeof ap.on === "function") {
  ap.on("listswitch", () => {
    resetVolumeNormalizerForTrack(currentVolumeNormTrackKey());
  });
}
syncPlaybackVolumeNormalizer();

let lastTaskbarPlaybackState = "";

// 以 <audio> 的实际播放地址为准定位队列项：APlayer 切歌瞬间 list.index 可能已经变了、
// 但声音还是上一首，只有 src 能真实反映正在播放的是哪一条。
function resolveCurrentQueueAudio() {
  const audios = ap?.list?.audios;
  if (!Array.isArray(audios) || !audios.length) return null;
  const media = ap?.audio;
  const src = String(media?.currentSrc || media?.src || "");
  if (src && !src.startsWith("blob:")) {
    const matched = audios.find(
      (item) => item && item.url && (item.url === src || src.endsWith(item.url)),
    );
    if (matched) return matched;
  }
  const index = ap?.list?.index;
  return typeof index === "number" && index >= 0
    ? audios[index] || null
    : null;
}

function currentPlayerActionSong(audio = getCurrentAPlayerAudio()) {
  if (!audio) return null;
  const playbackSource = String(audio.source || "").trim();
  const originalSource = String(audio.original_source || "").trim();
  const preferOriginal =
    isLocalMusicSourceValue(playbackSource) &&
    originalSource &&
    !isLocalMusicSourceValue(originalSource);
  const id = String(
    preferOriginal
      ? audio.original_id || audio.custom_id || ""
      : audio.custom_id || audio.original_id || "",
  ).trim();
  const source = preferOriginal
    ? originalSource
    : playbackSource || originalSource;
  if (!id || !source) return null;

  return {
    id,
    source,
    name: audio.name || "",
    artist: audio.artist || "",
    album: audio.album || "",
    cover: audio.cover || "",
    duration: Number(audio.duration) || 0,
    extra: normalizeSongExtra(audio.extra),
  };
}

function ensurePlayerTrackActions(player) {
  let actions = player.querySelector(".player-track-actions");
  if (actions) return actions;

  actions = document.createElement("div");
  actions.className = "player-track-actions";

  const favorite = document.createElement("button");
  favorite.type = "button";
  favorite.className = "player-track-action player-track-favorite";
  favorite.title = "收藏当前歌曲";
  favorite.setAttribute("aria-label", "收藏当前歌曲");
  favorite.innerHTML = '<i class="fa-regular fa-heart" aria-hidden="true"></i>';
  favorite.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const song = currentPlayerActionSong();
    if (song) openAddToCollectionForSong(song);
  });

  const download = document.createElement("a");
  download.className = "player-track-action player-track-download btn-download";
  download.setAttribute("role", "button");
  download.innerHTML = '<i class="fa-solid fa-download" aria-hidden="true"></i>';
  // 点击瞬间重新解析正在播放的歌曲，再生成下载地址，避免点到上一首。
  download.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const song = currentPlayerActionSong(resolveCurrentQueueAudio());
    if (!song) {
      showToast("没有可下载的歌曲", "请先播放一首在线歌曲再点下载。", "info", 2600);
      return;
    }
    const url = buildDownloadURL(
      song.id,
      song.source,
      song.name,
      song.artist,
      song.album,
      song.cover,
      serializeSongExtra(song.extra),
    );
    // 和下载管理里的“下载队列”走同一条指令：加入队列，由服务端排队下载。
    download.disabled = true;
    enqueueDownloadURLs([url])
      .then(() => {
        showToast(
          "已加入下载队列",
          `《${song.name || "当前歌曲"}》已加入下载队列，可在下载管理中查看进度。`,
          "success",
          2400,
        );
      })
      .catch((error) => {
        showToast(
          "加入下载队列失败",
          (error && error.message) || "请稍后再试",
          "error",
          2800,
        );
      })
      .finally(() => {
        download.disabled = false;
      });
  });

  actions.append(favorite, download);
  (player.querySelector(".aplayer-body") || player).appendChild(actions);
  return actions;
}

function syncPlayerTrackActions(player) {
  const actions = ensurePlayerTrackActions(player);
  const favorite = actions.querySelector(".player-track-favorite");
  const download = actions.querySelector(".player-track-download");
  const song = currentPlayerActionSong(resolveCurrentQueueAudio());
  const canDownload = Boolean(song && !isLocalMusicSourceValue(song.source));

  favorite.disabled = !song;
  favorite.setAttribute("aria-disabled", String(!song));
  favorite.title = song ? "收藏当前歌曲" : "当前没有可收藏的歌曲";
  favorite.setAttribute("aria-label", favorite.title);

  if (canDownload) {
    download.dataset.downloadUrl = buildDownloadURL(
      song.id,
      song.source,
      song.name,
      song.artist,
      song.album,
      song.cover,
      serializeSongExtra(song.extra),
    );
    download.title = "下载当前歌曲";
    download.setAttribute("aria-label", "下载当前歌曲");
    download.setAttribute("aria-disabled", "false");
    download.removeAttribute("tabindex");
  } else {
    delete download.dataset.downloadUrl;
    download.title = song ? "本地歌曲无需下载" : "当前没有可下载的歌曲";
    download.setAttribute("aria-label", download.title);
    download.setAttribute("aria-disabled", "true");
    download.setAttribute("tabindex", "-1");
  }
}

function ensureAplayerVolumeTooltip(player) {
  const volumeWrap = player?.querySelector(".aplayer-volume-wrap");
  const barWrap = volumeWrap?.querySelector(".aplayer-volume-bar-wrap");
  const bar = barWrap?.querySelector(".aplayer-volume-bar");
  if (!volumeWrap || !barWrap || !bar) return;

  let tooltip = barWrap.querySelector(".aplayer-volume-tooltip");
  if (!tooltip) {
    tooltip = document.createElement("span");
    tooltip.className = "aplayer-volume-tooltip";
    tooltip.setAttribute("aria-hidden", "true");
    tooltip.textContent = Math.round((Number(ap?.audio?.volume) || 0) * 100) + "%";
    barWrap.appendChild(tooltip);
  }
  if (barWrap.dataset.volumeTooltipBound === "1") return;
  barWrap.dataset.volumeTooltipBound = "1";

  let pointerId = null;
  const updateTooltip = (event) => {
    const rect = bar.getBoundingClientRect();
    if (!rect.height) return;
    const ratio = Math.min(
      1,
      Math.max(0, 1 - (event.clientY - rect.top) / rect.height),
    );
    tooltip.textContent = Math.round(ratio * 100) + "%";
  };
  const finishVolumeDrag = (event) => {
    if (pointerId !== null && event.pointerId !== pointerId) return;
    if (barWrap.hasPointerCapture?.(event.pointerId)) {
      barWrap.releasePointerCapture(event.pointerId);
    }
    pointerId = null;
    volumeWrap.classList.remove("is-adjusting");
  };

  barWrap.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    pointerId = event.pointerId;
    volumeWrap.classList.add("is-adjusting");
    barWrap.setPointerCapture?.(event.pointerId);
    updateTooltip(event);
  });
  barWrap.addEventListener("pointermove", (event) => {
    if (pointerId === null || event.pointerId !== pointerId) return;
    updateTooltip(event);
  });
  barWrap.addEventListener("pointerup", finishVolumeDrag);
  barWrap.addEventListener("pointercancel", finishVolumeDrag);
  barWrap.addEventListener("lostpointercapture", finishVolumeDrag);
}

let lastTrackControlSignature = "";

function syncPlayerTrackControls(force) {
  const player = document.querySelector(".aplayer.aplayer-fixed");
  const hasTracks = Boolean(ap?.list?.audios?.length);
  // 播放器状态没变时直接跳过，避免每 500ms 重复扫描节点做无意义写入。
  const signature = `${hasTracks ? 1 : 0}|${ap?.list?.audios?.length || 0}|${ap?.audio ? (ap.audio.paused ? "p" : "r") : "n"}|${player ? 1 : 0}`;
  if (!force && signature === lastTrackControlSignature) return;
  lastTrackControlSignature = signature;
  player?.classList.toggle("is-empty", !hasTracks);
  if (!player) return;
  ensureAplayerVolumeTooltip(player);
  syncPlayerTrackActions(player);
  syncPlaybackQueueControls(player);

  const controls = [
    [".aplayer-icon-back", "上一首"],
    [".aplayer-icon-forward", "下一首"],
    [".aplayer-icon-order", "切换播放模式"],
    [".aplayer-icon-loop", "切换播放模式"],
    [".aplayer-icon-menu", "播放列表"],
    [".aplayer-icon-volume-down", "调整音量"],
    [".aplayer-icon-volume-up", "调整音量"],
    [".aplayer-icon-volume-off", "调整音量"],
    [".aplayer-icon-lrc", "显示或隐藏歌词"],
  ];
  controls.forEach(([selector, label]) => {
    const button = player.querySelector(selector);
    if (!button) return;
    button.title = label;
    button.setAttribute("aria-label", label);
  });

  const playButton = player.querySelector(".aplayer-icon-play");
  if (playButton) {
    const label = ap?.audio && !ap.audio.paused ? "暂停" : "播放";
    playButton.title = label;
    playButton.setAttribute("aria-label", label);
  }
}

function syncTaskbarPlaybackState() {
  if (document.hidden) return;
  const hasTracks = Boolean(ap?.list?.audios?.length);
  const isPlaying = Boolean(
    hasTracks && ap?.audio && !ap.audio.paused && !ap.audio.ended,
  );
  const nextState = `${hasTracks}:${isPlaying}`;
  if (nextState === lastTaskbarPlaybackState) return;
  if (typeof window.musicDlTaskbarState !== "function") return;

  lastTaskbarPlaybackState = nextState;
  Promise.resolve(window.musicDlTaskbarState(hasTracks, isPlaying)).catch(
    () => {
      lastTaskbarPlaybackState = "";
    },
  );
}

window.musicDlTaskbarControl = function (action, value) {
  switch (action) {
    case "previous":
      switchTrackByOffset(-1);
      return true;
    case "toggle":
      togglePlayback();
      return true;
    case "next":
      switchTrackByOffset(1);
      return true;
    case "play":
      if (!ap?.list?.audios?.length) return false;
      resumeVideoGenAudioRouting();
      ap.play();
      return true;
    case "pause":
      ap?.pause();
      return true;
    case "stop":
      ap?.pause();
      seekCurrentTrack(0);
      currentPlayingId = null;
      window.currentPlayingId = null;
      highlightCard(null);
      syncAllPlayButtons();
      return true;
    case "seek": {
      const positionSeconds = (Number(value) || 0) / 1000;
      seekCurrentTrack(positionSeconds);
      return true;
    }
    default:
      return false;
  }
};

const AI_PLAYER_PATH = `${API_ROOT}/api/ai/player`;
const AI_PLAYER_CLIENT_ID =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `player-${Date.now()}-${Math.random().toString(36).slice(2)}`;

let aiPlayerEventSource = null;
let aiPlayerStatePublishing = false;
let aiPlayerLastPlaybackError = "";

function aiPlayerCurrentSongPayload() {
  const song = currentPlayerActionSong();
  if (!song) return null;
  return {
    id: String(song.id || ""),
    source: String(song.source || ""),
    name: String(song.name || ""),
    artist: String(song.artist || ""),
    album: String(song.album || ""),
    duration: Number(song.duration) || 0,
    extra: normalizeSongExtra(song.extra),
  };
}

function aiPlayerStatePayload() {
  const audio = ap?.audio;
  const currentIndex = Number(ap?.list?.index);
  return {
    client_id: AI_PLAYER_CLIENT_ID,
    ready: Boolean(audio && ap?.list && Array.isArray(ap.list.audios)),
    playing: Boolean(audio && !audio.paused && !audio.ended),
    current: aiPlayerCurrentSongPayload(),
    position: Math.max(0, Number(audio?.currentTime) || 0),
    duration: Math.max(0, Number(audio?.duration) || 0),
    volume: Math.min(1, Math.max(0, Number(audio?.volume) || 0)),
    playback_rate: Number(audio?.playbackRate) || 1,
    queue_length: ap?.list?.audios?.length || 0,
    queue_index: Number.isInteger(currentIndex)
      ? currentIndex
      : ap?.list?.audios?.length
        ? 0
        : -1,
    page_visible: document.visibilityState !== "hidden",
    last_error: aiPlayerLastPlaybackError,
  };
}

let aiPlayerLastPublishedKey = "";
let aiPlayerLastPublishedAt = 0;

async function publishAIPlayerState(force) {
  if (aiPlayerStatePublishing) return;
  const payload = aiPlayerStatePayload();
  // 暂停或空转时状态没变化就不再发请求，只保留 15 秒心跳；
  // 播放中因为进度会变，仍按 2 秒上报，AI 控制拿到的位置才是实时的。
  const key = JSON.stringify({
    ...payload,
    position: payload.playing ? 0 : payload.position,
    duration: payload.playing ? 0 : payload.duration,
  });
  const changed = key !== aiPlayerLastPublishedKey;
  const heartbeatMs = payload.playing ? 4000 : 15000;
  if (!force && !changed && Date.now() - aiPlayerLastPublishedAt < heartbeatMs) {
    return;
  }
  aiPlayerLastPublishedKey = key;
  aiPlayerLastPublishedAt = Date.now();
  aiPlayerStatePublishing = true;
  try {
    await fetch(`${AI_PLAYER_PATH}/state`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
  } catch (_) {
    // The event stream will reconnect automatically when the server returns.
  } finally {
    aiPlayerStatePublishing = false;
  }
}

function requestAIPlayerPlayback() {
  if (!ap?.list?.audios?.length || !ap.audio) return false;
  aiPlayerLastPlaybackError = "";
  resumeVideoGenAudioRouting();
  try {
    const result = ap.play();
    if (result && typeof result.catch === "function") {
      result.catch((error) => {
        aiPlayerLastPlaybackError =
          error?.message || "browser blocked or failed playback";
        void publishAIPlayerState();
      });
    }
    return true;
  } catch (error) {
    aiPlayerLastPlaybackError = error?.message || "playback failed";
    return false;
  }
}

function playAIPlayerSong(song) {
  if (!ap?.list || !ap.audio || !song?.id || !song?.source) return false;
  const normalizedSong = {
    ...song,
    id: String(song.id),
    source: String(song.source),
    name: String(song.name || ""),
    artist: String(song.artist || ""),
    album: String(song.album || ""),
    duration: Number(song.duration) || 0,
    extra: serializeSongExtra(song.extra),
  };

  let index = ap.list.audios.findIndex(
    (audio) =>
      String(audio.original_id || audio.custom_id || "") === normalizedSong.id &&
      String(audio.original_source || audio.source || "") ===
        normalizedSong.source,
  );
  if (index < 0) {
    ap.list.add([playbackEntryFromSong(normalizedSong)]);
    index = ap.list.audios.findIndex(
      (audio) =>
        String(audio.original_id || audio.custom_id || "") ===
          normalizedSong.id &&
        String(audio.original_source || audio.source || "") ===
          normalizedSong.source,
    );
  }
  if (index < 0) return false;

  ap.list.switch(index);
  currentPlayingId = normalizedSong.id;
  highlightCard(currentPlayingId);
  syncAllPlayButtons();
  return requestAIPlayerPlayback();
}

window.musicDlAIPlayerControl = function (command) {
  const action = String(command?.action || "").toLowerCase();
  switch (action) {
    case "play_song":
      return playAIPlayerSong(command.song);
    case "play":
      return requestAIPlayerPlayback();
    case "pause":
      if (!ap?.audio) return false;
      ap.pause();
      return true;
    case "toggle":
      if (!ap?.audio || !ap.list?.audios?.length) return false;
      if (ap.audio.paused) return requestAIPlayerPlayback();
      ap.pause();
      return true;
    case "stop":
      if (!ap?.audio) return false;
      ap.pause();
      seekCurrentTrack(0);
      currentPlayingId = null;
      window.currentPlayingId = null;
      highlightCard(null);
      syncAllPlayButtons();
      return true;
    case "next":
      switchTrackByOffset(1);
      return Boolean(ap?.list?.audios?.length);
    case "previous":
      switchTrackByOffset(-1);
      return Boolean(ap?.list?.audios?.length);
    case "seek":
      if (!ap?.audio || !Number.isFinite(Number(command.position))) {
        return false;
      }
      seekCurrentTrack(Number(command.position));
      return true;
    case "volume": {
      const volume = Number(command.volume);
      if (!ap?.audio || !Number.isFinite(volume)) return false;
      const normalized = Math.min(1, Math.max(0, volume));
      if (typeof ap.volume === "function") ap.volume(normalized, true);
      else ap.audio.volume = normalized;
      return true;
    }
    case "rate": {
      const rate = Number(command.rate);
      if (!PLAYER_SPEEDS.includes(rate)) return false;
      setPlayerPlaybackRate(rate);
      return true;
    }
    default:
      return false;
  }
};

function handleAIPlayerCommand(command) {
  const target = String(command?.client_id || "").trim();
  if (target && target !== AI_PLAYER_CLIENT_ID) return;
  const handled = window.musicDlAIPlayerControl(command);
  if (!handled) {
    aiPlayerLastPlaybackError =
      `player command failed: ${String(command?.action || "unknown")}`;
  }
  void publishAIPlayerState();
  setTimeout(publishAIPlayerState, 350);
}

function connectAIPlayerEvents() {
  if (aiPlayerEventSource || typeof EventSource === "undefined") return;
  const source = new EventSource(
    `${AI_PLAYER_PATH}/events?client_id=${encodeURIComponent(AI_PLAYER_CLIENT_ID)}`,
  );
  aiPlayerEventSource = source;
  source.addEventListener("player_command", (event) => {
    try {
      handleAIPlayerCommand(JSON.parse(event.data));
    } catch (error) {
      aiPlayerLastPlaybackError =
        error?.message || "invalid player command payload";
      void publishAIPlayerState();
    }
  });
}

if (ap?.audio) {
  for (const eventName of [
    "play",
    "playing",
    "pause",
    "ended",
    "seeked",
    "volumechange",
    "ratechange",
    "loadedmetadata",
  ]) {
    ap.audio.addEventListener(eventName, () => {
      if (eventName === "playing") aiPlayerLastPlaybackError = "";
      setTimeout(publishAIPlayerState, 120);
    });
  }
  ap.audio.addEventListener("error", () => {
    aiPlayerLastPlaybackError = "audio stream failed to load or play";
    void publishAIPlayerState();
  });
}

setInterval(publishAIPlayerState, 4000);
connectAIPlayerEvents();
publishAIPlayerState();

setInterval(syncPlayerTrackControls, 1000);
setInterval(syncTaskbarPlaybackState, 500);
syncPlayerTrackControls();
syncTaskbarPlaybackState();

const PLAYER_SPEEDS = Object.freeze([
  0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3,
]);
const PLAYER_SPEED_MARKS = Object.freeze([0.5, 1, 1.5, 2, 2.5, 3]);
let playerSpeed = (() => {
  const saved = Number(localStorage.getItem("musicdl:playbackRate"));
  return PLAYER_SPEEDS.includes(saved) ? saved : 1;
})();

window.PLAYER_SPEEDS = PLAYER_SPEEDS;
window.PLAYER_SPEED_MARKS = PLAYER_SPEED_MARKS;
window.playerSpeed = playerSpeed;
window.getPlayerPlaybackRate = () => playerSpeed;

function playerSpeedProgress(rate) {
  const index = PLAYER_SPEEDS.indexOf(Number(rate));
  if (index < 0 || PLAYER_SPEEDS.length < 2) return 0;
  return (index / (PLAYER_SPEEDS.length - 1)) * 100;
}

function playerSpeedScaleMarkup(className) {
  const min = PLAYER_SPEEDS[0];
  const max = PLAYER_SPEEDS[PLAYER_SPEEDS.length - 1];
  const range = max - min;
  return (
    `<div class="${className}" aria-hidden="true">` +
    PLAYER_SPEED_MARKS.map((rate) => {
      const position = range > 0 ? ((rate - min) / range) * 100 : 0;
      return `<span style="--speed-position:${position}%">${rate}x</span>`;
    }).join("") +
    "</div>"
  );
}

window.playerSpeedScaleMarkup = playerSpeedScaleMarkup;

function applyPlayerPlaybackRate(rate) {
  const normalized = Number(rate) || 1;
  if (ap?.audio) {
    ap.audio.playbackRate = normalized;
  }
  if (window.VideoGen?.isLocalAudio && window.VideoGen?.localAudio) {
    window.VideoGen.localAudio.playbackRate = normalized;
  }
  const btn = document.querySelector(".player-speed-btn");
  if (btn) btn.textContent = `${normalized}x`;
  const speedIndex = Math.max(0, PLAYER_SPEEDS.indexOf(normalized));
  const speedProgress = playerSpeedProgress(normalized);
  document
    .querySelectorAll(".player-speed-slider, #vg-speed-slider")
    .forEach((slider) => {
      slider.value = String(speedIndex);
      slider.style.setProperty("--speed-progress", `${speedProgress}%`);
      slider.setAttribute("aria-valuetext", `${normalized}x`);
    });
  document
    .querySelectorAll(".player-speed-value, #vg-speed-value")
    .forEach((output) => {
      output.textContent = `${normalized}x`;
    });
  document.querySelectorAll(".player-speed-option").forEach((option) => {
    option.classList.toggle(
      "active",
      Number(option.dataset.rate) === normalized,
    );
  });
  const vgBtn = document.getElementById("vg-speed-button");
  if (vgBtn) vgBtn.textContent = `${normalized}x`;
  document.querySelectorAll("#vg-speed-menu .vg-speed-option").forEach(
    (option) => {
      option.classList.toggle(
        "active",
        Number(option.dataset.rate) === normalized,
      );
    },
  );
  if (ap?.audio) {
    syncMediaSession();
  }
}

function setPlayerPlaybackRate(rate) {
  const normalized = Number(rate);
  if (!PLAYER_SPEEDS.includes(normalized)) return;
  playerSpeed = normalized;
  window.playerSpeed = normalized;
  localStorage.setItem("musicdl:playbackRate", String(normalized));
  if (window.VideoGen) {
    window.VideoGen.playbackRate = normalized;
  }
  applyPlayerPlaybackRate(normalized);
}

window.setPlayerPlaybackRate = setPlayerPlaybackRate;
window.applyPlayerPlaybackRate = applyPlayerPlaybackRate;

(function initPlayerSpeedControl() {
  let attempts = 0;

  function tryInject() {
    attempts++;
    if (attempts > 30) return;

    const apFixed = document.querySelector(".aplayer.aplayer-fixed");
    if (!apFixed) {
      setTimeout(tryInject, 100);
      return;
    }
    if (document.querySelector(".player-speed-wrap")) return;

    const wrap = document.createElement("div");
    wrap.className = "player-speed-wrap";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "player-speed-btn";
    button.textContent = `${playerSpeed}x`;
    button.title = "播放速度";
    button.setAttribute("aria-label", "播放速度");
    button.setAttribute("aria-haspopup", "true");
    button.setAttribute("aria-expanded", "false");

    const menu = document.createElement("div");
    menu.className = "player-speed-menu";
    menu.hidden = true;
    menu.innerHTML =
      '<div class="player-speed-header"><span>播放速度</span>' +
      '<output class="player-speed-value">' +
      playerSpeed +
      'x</output></div>' +
      '<input class="player-speed-slider" type="range" min="0" max="' +
      (PLAYER_SPEEDS.length - 1) +
      '" step="1" value="' +
      Math.max(0, PLAYER_SPEEDS.indexOf(playerSpeed)) +
      '" aria-label="播放速度">' +
      playerSpeedScaleMarkup("player-speed-scale");

    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const nextHidden = !menu.hidden;
      menu.hidden = nextHidden;
      button.setAttribute("aria-expanded", String(!nextHidden));
      if (!nextHidden) {
        // 菜单贴着播放器按钮弹出，窗口变窄时把它推回视口内，避免左右溢出
        menu.style.transform = "";
        const rect = menu.getBoundingClientRect();
        const margin = 8;
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const shift = rect.left < margin
          ? margin - rect.left
          : (rect.right > vw - margin ? vw - margin - rect.right : 0);
        if (shift) menu.style.transform = `translateX(${shift}px)`;
      }
    });

    menu.addEventListener("click", (event) => {
      event.stopPropagation();
    });
    const slider = menu.querySelector(".player-speed-slider");
    slider?.addEventListener("input", () => {
      const rate = PLAYER_SPEEDS[Number(slider.value)];
      if (rate) setPlayerPlaybackRate(rate);
    });

    document.addEventListener("click", (event) => {
      if (!wrap.contains(event.target)) {
        menu.hidden = true;
        button.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !menu.hidden) {
        menu.hidden = true;
        button.setAttribute("aria-expanded", "false");
      }
    });

    wrap.append(button, menu);
    apFixed.appendChild(wrap);
    applyPlayerPlaybackRate(playerSpeed);
    syncPlayerTrackControls();
  }

  setTimeout(tryInject, 100);
})();

applyPlayerPlaybackRate(playerSpeed);

setupMediaSession();
if (ap?.audio) {
  ap.audio.addEventListener("timeupdate", () => KaraokeLyrics.update());
  ap.audio.addEventListener("seeked", () => KaraokeLyrics.update());
  ap.audio.addEventListener("loadedmetadata", () => {
    syncCurrentMediaDuration();
    KaraokeLyrics.load(getCurrentAPlayerAudio());
    applyPlayerPlaybackRate(playerSpeed);
  });
  ap.audio.addEventListener("durationchange", syncCurrentMediaDuration);
  ap.audio.addEventListener("emptied", () => {
    applyPlayerPlaybackRate(playerSpeed);
  });
  ap.audio.addEventListener("play", () =>
    KaraokeLyrics.handlePlayStateChange(true),
  );
  ap.audio.addEventListener("pause", () =>
    KaraokeLyrics.handlePlayStateChange(false),
  );
  ap.audio.addEventListener("ended", () =>
    KaraokeLyrics.handlePlayStateChange(false),
  );
}

// === 播放模式切换按钮 ===
(function initPlayModeToggle() {
  const MODES = [
    { order: "list", loop: "all", cls: "mode-order", label: "顺序播放" },
    { order: "random", loop: "all", cls: "mode-random", label: "随机播放" },
    { order: "list", loop: "one", cls: "mode-one", label: "单曲循环" },
  ];

  let modeIndex = parseInt(localStorage.getItem("musicdl:playmode") || "0", 10);
  if (![0, 1, 2].includes(modeIndex)) modeIndex = 0;

  function applyMode(idx) {
    const m = MODES[idx];
    if (ap && ap.options) {
      ap.options.order = m.order;
      ap.options.loop = m.loop;
    }
  }

  let attempts = 0;
  function tryInject() {
    attempts++;
    // 尝试注入，最多重试 30 次 (约 3 秒)
    if (attempts > 30) return;

    const apFixed = document.querySelector(".aplayer.aplayer-fixed");
    if (!apFixed) {
      setTimeout(tryInject, 100);
      return;
    }

    if (document.querySelector(".playmode-toggle-btn")) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "playmode-toggle-btn";

    function refresh() {
      const m = MODES[modeIndex];
      const icons = {
        "mode-order": "fa-list-ol",
        "mode-random": "fa-shuffle",
        "mode-one": "fa-repeat",
      };
      btn.innerHTML = `<i class="fa-solid ${icons[m.cls]}" aria-hidden="true"></i>`;
      btn.title = m.label;
      btn.setAttribute("aria-label", m.label);
    }

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      modeIndex = (modeIndex + 1) % MODES.length;
      localStorage.setItem("musicdl:playmode", modeIndex);
      applyMode(modeIndex);
      refresh();
    });

    apFixed.appendChild(btn);
    refresh();
    if (modeIndex !== 0) applyMode(modeIndex);
    syncPlayerTrackControls();
  }

  // 等 APlayer 渲染出来后再注入
  setTimeout(tryInject, 100);
})();

setTimeout(() => {
  const apPic = document.querySelector(".aplayer-pic");
  if (apPic) {
    apPic.style.cursor = "pointer";
    apPic.title = "点击打开详情/生成视频";

    apPic.addEventListener(
      "click",
      (e) => {
        if (
          e.target.closest(".aplayer-button") ||
          e.target.closest(".aplayer-play")
        ) {
          return;
        }
        e.stopPropagation();
        e.preventDefault();

        const idx = ap.list.index;
        const audio = ap.list.audios[idx];

        if (audio && audio.custom_id && window.VideoGen) {
          window.VideoGen.open({
            id: audio.custom_id,
            source: audio.source || "netease",
            name: audio.name,
            artist: audio.artist,
            album: audio.album || "",
            cover: audio.cover,
            duration: parseInt(audio.duration) || 0,
            extra: audio.extra || "",
          });
        }
      },
      true,
    );
  }
}, 800);

if (ap && typeof ap.on === "function") {
  ap.on("listswitch", (e) => {
    const index = e.index;
    applyPlayerPlaybackRate(playerSpeed);
    const newAudio = ap.list.audios[index];
    const playbackCardID = getPlaybackCardID(newAudio);
    if (playbackCardID) {
      currentPlayingId = playbackCardID;
      window.currentPlayingId = currentPlayingId;
      highlightCard(currentPlayingId);
      syncAllPlayButtons();

      const vgModal = document.getElementById("vg-modal");
      if (vgModal && vgModal.classList.contains("active") && window.VideoGen) {
        if (
          !window.VideoGen.data ||
          window.VideoGen.data.id !== newAudio.custom_id
        ) {
          window.VideoGen.open({
            id: newAudio.custom_id,
            source: newAudio.source || "netease",
            name: newAudio.name,
            artist: newAudio.artist,
            album: newAudio.album || "",
            cover: newAudio.cover,
            duration: parseInt(newAudio.duration) || 0,
            extra: newAudio.extra || "",
          });
        }
      }
    }
    if (
      newAudio &&
      newAudio.source !== "local" &&
      newAudio.source !== "local-file"
    ) {
      if (!restoringPlaybackSession) scheduleAutoCache(newAudio);
    }
    syncMediaSession(newAudio || getCurrentAPlayerAudio());
    scheduleMediaSessionSync(newAudio || getCurrentAPlayerAudio(), 180);
    KaraokeLyrics.load(newAudio || getCurrentAPlayerAudio());
  });

  ap.on("play", () => {
    resumeVideoGenAudioRouting();
    applyPlayerPlaybackRate(playerSpeed);
    syncTaskbarPlaybackState();
    const idx = ap?.list?.index;
    const audio = typeof idx === "number" ? ap.list.audios[idx] : null;
    rememberPlaybackHistory(audio);
    const playbackCardID = getPlaybackCardID(audio);
    if (playbackCardID) {
      currentPlayingId = playbackCardID;
      window.currentPlayingId = currentPlayingId;
      highlightCard(currentPlayingId);
    }
    syncAllPlayButtons();
    syncMediaSession(audio || getCurrentAPlayerAudio());
    scheduleMediaSessionSync(audio || getCurrentAPlayerAudio(), 180);
    KaraokeLyrics.load(audio || getCurrentAPlayerAudio());

    if (audio && audio.source !== "local" && audio.source !== "local-file") {
      scheduleAutoCache(audio);
    }

    if (window.VideoGen && window.VideoGen.updatePlayBtnState) {
      window.VideoGen.updatePlayBtnState(true);
    }
  });

  ap.on("pause", () => {
    syncTaskbarPlaybackState();
    syncAllPlayButtons();
    syncMediaSession();
    if (window.VideoGen && window.VideoGen.updatePlayBtnState) {
      window.VideoGen.updatePlayBtnState(false);
    }
  });

  ap.on("ended", () => {
    syncTaskbarPlaybackState();
    currentPlayingId = null;
    window.currentPlayingId = null;
    highlightCard(null);
    syncAllPlayButtons();
    scheduleMediaSessionSync(getCurrentAPlayerAudio(), 180);
    KaraokeLyrics.hide();
  });
}

function highlightCard(targetId) {
  document
    .querySelectorAll(".song-card")
    .forEach((c) => c.classList.remove("playing-active"));
  const target = findSongCardById(targetId);
  target?.classList.add("playing-active");
  syncCurrentTrackLocator();
}

function setPlayButtonState(card, isPlaying) {
  if (!card) return;
  const btn = card.querySelector(".btn-play");
  if (!btn) return;
  const icon = btn.querySelector("i");
  if (!icon) return;
  if (
    btn.classList.contains("is-stop") === isPlaying &&
    icon.classList.contains(isPlaying ? "fa-stop" : "fa-play")
  ) {
    return;
  }

  icon.classList.remove("fa-play", "fa-stop");
  icon.classList.add(isPlaying ? "fa-stop" : "fa-play");
  btn.title = isPlaying ? "停止" : "播放";
  btn.setAttribute("aria-label", isPlaying ? "停止" : "播放");
  btn.classList.toggle("is-stop", isPlaying);
}

function syncAllPlayButtons() {
  const isActuallyPlaying = ap?.audio && !ap.audio.paused;
  document.querySelectorAll(".song-card").forEach((card) => {
    const id = card.dataset.id;
    const active =
      isActuallyPlaying && currentPlayingId && id === currentPlayingId;
    setPlayButtonState(card, active);
  });
}

function formatDuration(seconds) {
  const s = Number(seconds || 0);
  if (!s || s <= 0) return "-";
  const min = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return char;
    }
  });
}

function containsEastAsianChar(value) {
  return /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/.test(
    String(value || ""),
  );
}

function trimArtistToken(value) {
  return String(value || "")
    .trim()
    .replace(/^[-_·|\\/,，、；;&\s]+|[-_·|\\/,，、；;&\s]+$/g, "")
    .trim();
}

function splitArtistTokens(artist) {
  const rawArtist = String(artist || "").trim();
  if (!rawArtist) return [];

  let normalized = rawArtist.replace(
    /\s+(feat(?:uring)?\.?|ft\.?|with|x)\s+/gi,
    "|",
  );
  normalized = normalized.replace(/[、，；;]/g, "|");

  if (containsEastAsianChar(rawArtist)) {
    normalized = normalized.replace(/[\/&]/g, "|");
  } else {
    normalized = normalized.replace(/\s+(?:\/|&|\+)\s+/g, "|");
  }

  const tokens = [];
  const seen = new Set();
  normalized.split("|").forEach((item) => {
    const token = trimArtistToken(item);
    const key = token.toLowerCase().replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    tokens.push(token);
  });

  return tokens.length > 0 ? tokens : [rawArtist];
}

function buildArtistSearchURL(source, artist) {
  const params = new URLSearchParams({
    q: String(artist || ""),
    type: "song",
    exact_artist: String(artist || ""),
    sources: String(source || ""),
  });
  return `${API_ROOT}/search?${params.toString()}`;
}

function buildAlbumDetailURL(source, albumId) {
  const params = new URLSearchParams({
    id: String(albumId || ""),
    source: String(source || ""),
  });
  return `${API_ROOT}/album?${params.toString()}`;
}

function buildAlbumJumpURL(source, album, artist) {
  const params = new URLSearchParams({
    name: String(album || ""),
    artist: String(artist || ""),
    source: String(source || ""),
  });
  return `${API_ROOT}/album_jump?${params.toString()}`;
}

function getSongAlbumId(song) {
  if (song && song.album_id) return String(song.album_id);
  if (song && song.albumId) return String(song.albumId);
  if (
    song &&
    song.extra &&
    typeof song.extra === "object" &&
    song.extra.album_id
  ) {
    return String(song.extra.album_id);
  }
  return "";
}

function renderArtistLineHTML(song) {
  const artists = splitArtistTokens(song.artist || "");
  const parts = ['<i class="fa-regular fa-user artist-icon"></i>'];

  if (isLocalMusicSourceValue(song.source)) {
    parts.push(`<span>${escapeHTML(song.artist || "未知歌手")}</span>`);
    if (song.album) {
      parts.push('<span class="meta-separator">&middot;</span>');
      parts.push(
        `<span class="meta-link-disabled album-link">${escapeHTML(song.album)}</span>`,
      );
    }
    return parts.join("");
  }

  if (artists.length > 0) {
    artists.forEach((artist, index) => {
      if (index > 0) {
        parts.push('<span class="meta-separator">/</span>');
      }
      parts.push(
        `<a href="${buildArtistSearchURL(song.source, artist)}" class="meta-link artist-link">${escapeHTML(artist)}</a>`,
      );
    });
  } else {
    parts.push("<span>-</span>");
  }

  if (song.album) {
    const albumId = getSongAlbumId(song);
    parts.push('<span class="meta-separator">&middot;</span>');
    const href = albumId
      ? buildAlbumDetailURL(song.source, albumId)
      : buildAlbumJumpURL(song.source, song.album, song.artist || "");
    parts.push(
      `<a href="${href}" class="meta-link album-link">${escapeHTML(song.album)}</a>`,
    );
  }

  return parts.join("");
}

function syncLocalSongActionButtons(card, song) {
  if (!card || !song || !isLocalMusicSourceValue(song.source)) return;
  const actions = card.querySelector(".actions");
  if (!actions) return;

  const extra = normalizeSongExtra(song.extra);
  const menu = actions.querySelector(".action-more-menu") || actions;
  const insertBefore = (node) => {
    const deleteBtn = menu.querySelector(".btn-delete-local");
    if (deleteBtn) {
      menu.insertBefore(node, deleteBtn);
    } else {
      menu.appendChild(node);
    }
  };

  let lyric = menu.querySelector(".btn-lyric");
  if (extra.lyric && !(lyric instanceof HTMLAnchorElement)) {
    const nextLyric = document.createElement("a");
    nextLyric.id = `lrc-${song.id}`;
    nextLyric.className = "btn-circle btn-dl btn-lyric";
    nextLyric.title = "下载歌词";
    nextLyric.target = "_blank";
    nextLyric.rel = "noopener";
    nextLyric.href = lyricURLsForSong(song).download;
    nextLyric.innerHTML = '<i class="fa-solid fa-file-lines"></i>';
    const coverBtn = menu.querySelector(".btn-cover");
    if (coverBtn?.parentNode) {
      coverBtn.parentNode.insertBefore(nextLyric, coverBtn);
      lyric?.remove();
    } else if (lyric) {
      lyric.replaceWith(nextLyric);
    } else {
      insertBefore(nextLyric);
    }
    lyric = nextLyric;
  } else if (lyric instanceof HTMLAnchorElement) {
    lyric.href = lyricURLsForSong(song).download;
  }

  let cover = menu.querySelector(".btn-cover");
  if (song.cover && !(cover instanceof HTMLAnchorElement)) {
    const disabledCover = cover;
    const nextCover = document.createElement("a");
    nextCover.className = "btn-circle btn-dl btn-cover";
    nextCover.title = "下载封面";
    nextCover.target = "_blank";
    nextCover.rel = "noopener";
    nextCover.href = buildCoverDownloadURL(song);
    nextCover.innerHTML = '<i class="fa-regular fa-image"></i>';
    if (disabledCover) {
      disabledCover.replaceWith(nextCover);
    } else {
      insertBefore(nextCover);
    }
  } else if (cover instanceof HTMLAnchorElement) {
    cover.href = buildCoverDownloadURL(song);
  }
  ensureSongActionFold(card);
}

function updateCardWithSong(card, song, options = {}) {
  if (!card || !song) return;
  const oldId = card.dataset.id;
  const shouldInspect = options.inspect !== false;
  delete card.dataset.previewOnly;

  card.dataset.id = song.id;
  card.dataset.source = song.source;
  card.dataset.albumId = getSongAlbumId(song);
  card.dataset.album = song.album || "";
  card.dataset.duration = song.duration || 0;
  card.dataset.sortDuration = String(parsePositiveInt(song.duration, 0));
  card.dataset.name = song.name || card.dataset.name;
  card.dataset.artist = song.artist || card.dataset.artist;
  card.dataset.cover = song.cover || "";
  card.dataset.extra = serializeSongExtra(song.extra);

  const titleEl = card.querySelector(".song-info h3");
  if (titleEl) {
    if (song.link) {
      titleEl.innerHTML = `<a href="${song.link}" target="_blank" class="song-title-link" title="打开原始链接">${song.name || ""}</a>`;
    } else {
      titleEl.textContent = song.name || "";
    }
  }

  const artistLine = card.querySelector(".artist-line");
  if (artistLine) {
    artistLine.innerHTML = renderArtistLineHTML(song);
  }

  const sourceTag = card.querySelector(".tag-src, .tag-local");
  if (sourceTag) {
    const isLocal = isLocalMusicSourceValue(song.source);
    sourceTag.textContent = isLocal ? "本地" : song.source;
    sourceTag.classList.toggle("tag-local", isLocal);
    sourceTag.classList.toggle("tag-src", !isLocal);
  }

  const durationTag = card.querySelector(".tag-duration");
  if (durationTag) {
    durationTag.textContent = formatDuration(song.duration);
  }

  const coverWrap = card.querySelector(".cover-wrapper");
  if (coverWrap) {
    let imgEl = coverWrap.querySelector("img");
    if (!imgEl) {
      imgEl = document.createElement("img");
      coverWrap.innerHTML = "";
      coverWrap.appendChild(imgEl);
    }
    imgEl.src = song.cover || "https://via.placeholder.com/150?text=Music";
    imgEl.alt = song.name || "";

    coverWrap.onclick = (e) => {
      e.stopPropagation();
      if (window.VideoGen) {
        window.VideoGen.open({
          id: card.dataset.id,
          source: card.dataset.source,
          name: card.dataset.name,
          artist: card.dataset.artist,
          album: card.dataset.album || "",
          cover: imgEl.src,
          duration: parseInt(card.dataset.duration) || 0,
          extra: card.dataset.extra || "",
        });
      }
    };
  }

  const dl = card.querySelector(".btn-download");
  if (dl) {
    dl.href = buildDownloadURL(
      song.id,
      song.source,
      song.name,
      song.artist,
      song.album || "",
      song.cover || "",
      card.dataset.extra || "",
    );
    dl.id = `dl-${song.id}`;
    dl.title = "保存到本地目录";
  }

  const browserDl = card.querySelector(".btn-browser-download");
  if (browserDl) {
    browserDl.href = buildBrowserDownloadURL(
      song.id,
      song.source,
      song.name,
      song.artist,
      song.album || "",
      song.cover || "",
      card.dataset.extra || "",
    );
    browserDl.id = `browser-dl-${song.id}`;
    browserDl.title = "浏览器下载";
  }

  const lrc = card.querySelector(".btn-lyric");
  if (lrc) {
    lrc.href = lyricURLsForSong(song).download;
    lrc.id = `lrc-${song.id}`;
  }

  const coverBtn = card.querySelector(".btn-cover");
  if (coverBtn) {
    coverBtn.href = buildCoverDownloadURL(song);
  }
  syncLocalSongActionButtons(card, {
    ...song,
    extra: normalizeSongExtra(song.extra),
  });

  const sizeTag = card.querySelector('[id^="size-"]');
  if (sizeTag) {
    sizeTag.id = `size-${song.id}`;
    sizeTag.className = "tag tag-loading";
    sizeTag.innerHTML = '<i class="fa fa-spinner fa-spin"></i>';
  }
  const bitrateTag = card.querySelector('[id^="bitrate-"]');
  if (bitrateTag) {
    bitrateTag.id = `bitrate-${song.id}`;
    bitrateTag.className = "tag tag-loading";
    bitrateTag.innerHTML = '<i class="fa fa-circle-notch fa-spin"></i>';
  }

  if (currentPlayingId === oldId) {
    currentPlayingId = song.id;
  }

  syncAllPlayButtons();
  if (shouldInspect) {
    queueInspectSong(card);
  }
  syncSongToAPlayer(oldId, song);
  if (currentPlayingId === song.id) {
    syncMediaSession();
  }
}

function syncSongToAPlayer(oldId, newSong) {
  if (!ap || !ap.list || !ap.list.audios) return;
  const index = ap.list.audios.findIndex(
    (a) => a.custom_id === oldId || a.original_id === oldId,
  );
  if (index !== -1) {
    const audio = ap.list.audios[index];
    audio.name = newSong.name;
    audio.artist = newSong.artist;
    audio.album = newSong.album || "";
    audio.cover = newSong.cover;
    audio.url = buildStreamURL(
      newSong.id,
      newSong.source,
      newSong.name,
      newSong.artist,
      newSong.album || "",
      newSong.cover || "",
      serializeSongExtra(newSong.extra),
    );
    const lyricURLs = lyricURLsForPlayback(newSong);
    audio.lrc = lyricURLs.line;
    audio.raw_lrc = lyricURLs.auto;
    audio.custom_id = newSong.id;
    audio.original_id = newSong.id;
    audio.source = newSong.source;
    audio.duration = newSong.duration || 0;
    audio.extra = serializeSongExtra(newSong.extra);

    if (ap.list.index === index) {
      ap.list.switch(index);
      if (ap.audio.paused) {
        ap.play();
      }
    }
  }
}

function switchSource(btn, options = {}) {
  const card = btn.closest(".song-card");
  if (!card) return Promise.resolve(false);

  const ds = card.dataset;
  const name = ds.name || "";
  const artist = ds.artist || "";
  const source = ds.source || "";
  if (!name || !source) return Promise.resolve(false);

  btn.disabled = true;
  btn.style.opacity = "0.6";

  const duration = ds.duration || "";
  const url = `${API_ROOT}/switch_source?name=${encodeURIComponent(name)}&artist=${encodeURIComponent(artist)}&source=${encodeURIComponent(source)}&duration=${encodeURIComponent(duration)}`;
  // 服务端换源预算 4 秒，这里留 3 秒余量；超时按失败处理，不影响其他歌。
  const controller = new AbortController();
  const timeoutTimer = window.setTimeout(() => controller.abort(), 7000);
  return fetch(url, { signal: controller.signal })
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((song) => {
      updateCardWithSong(card, song);
      clearSongCardSelection(card, { deferToolbar: !!options.deferToolbar });
      return true;
    })
    .catch(() => {
      if (!options.silent) {
        alert("换源失败，请稍后重试");
      }
      return false;
    })
    .finally(() => {
      window.clearTimeout(timeoutTimer);
      btn.disabled = false;
      btn.style.opacity = "1";
    });
}

let playbackExpansionController = null;

function cancelPlaybackExpansion() {
  playbackExpansionController?.abort();
  playbackExpansionController = null;
}

if (ap?.on) ap.on("listclear", cancelPlaybackExpansion);

function playbackEntryFromSong(song) {
  const localMatch = localMusicMatchCache[song.id];
  const playback = localMatch?.id ? {...song, id:localMatch.id, source:"local", name:localMatch.name || song.name, artist:localMatch.artist || song.artist} : song;
  const lyrics = lyricURLsForPlayback(playback);
  return {
    name:playback.name, artist:playback.artist, album:playback.album || "",
    url:buildStreamURL(playback.id, playback.source, playback.name, playback.artist, playback.album || "", playback.cover || "", playback.extra || ""),
    cover:song.cover || "", lrc:lyrics.line, raw_lrc:lyrics.auto, theme:webSettings.accentColor,
    custom_id:playback.id, original_id:song.id, original_source:song.source,
    source:playback.source, duration:playback.duration || 0, extra:playback.extra || "",
  };
}

// Keep the selected song playing while extending its queue across result pages.
// A new playlist aborts this request so delayed pages cannot mix into it.
async function expandPlaybackQueue({local, url, totalPages}) {
  cancelPlaybackExpansion();
  if (!local && totalPages <= 1) return;
  const controller = new AbortController();
  playbackExpansionController = controller;
  const key = song => JSON.stringify([song.original_source || song.source, String(song.original_id || song.custom_id)]);
  const seen = new Set(ap.list.audios.map(key));
  const append = songs => {
    if (controller.signal.aborted || playbackExpansionController !== controller) return;
    const additions = [];
    for (const song of songs) {
      const entry = playbackEntryFromSong(song);
      const identity = key(entry);
      if (!seen.has(identity)) { seen.add(identity); additions.push(entry); }
    }
    if (additions.length) ap.list.add(additions);
  };
  try {
    if (!local) {
      const inline = document.getElementById("search-songs-data");
      if (inline) {
        let songs = [];
        try { songs = JSON.parse(inline.textContent || "[]"); } catch (error) { songs = []; }
        if (songs.length) {
          // 当前页卡片可能已被换源改写，用卡片数据覆盖内嵌结果的对应位置，避免同一首歌重复入列。
          const cards = Array.from(document.querySelectorAll(".song-card"));
          const pageState = getActivePaginationState() || {currentPage: 1, totalPages: 1};
          const params = new URLSearchParams(location.search);
          const declared = Number((document.querySelector(".result-count .count") || {}).textContent || 0);
          const pageSize = parsePositiveInt(params.get("page_size"), 0)
            || (declared && pageState.totalPages ? Math.ceil(declared / pageState.totalPages) : cards.length || songs.length);
          const pageOffset = Math.max(0, (pageState.currentPage - 1) * pageSize);
          const normalized = songs.map((song, index) => {
            const card = cards[index - pageOffset];
            const fromCard = card ? songFromCard(card) : null;
            if (fromCard && fromCard.id) return {...fromCard, extra: fromCard.extra || ""};
            return {...song, extra: song.extra ? (typeof song.extra === "string" ? song.extra : JSON.stringify(song.extra)) : ""};
          });
          append(normalized);
          if (!controller.signal.aborted) {
            const merged = ap.list.audios.length;
            showToast("播放列表已补齐", declared > 0 && merged !== declared
              ? `共 ${merged} 首，与搜索结果 ${declared} 首一致（跨平台重复已合并）。`
              : `共 ${merged} 首，与搜索结果一致。`, "success", 3000);
          }
          return;
        }
      }
    }
    showToast("正在补齐播放列表", "其他分页将自动加入，随机播放覆盖加载后的完整列表。", "info", 2500);
    if (local) {
      let offset = 0;
      while (!controller.signal.aborted) {
        const response = await fetch(`${API_ROOT}/local_music?offset=${offset}&limit=500`, {signal:controller.signal, cache:"no-store"});
        const data = await response.json();
        if (!response.ok || data.error) throw new Error(data.error || "读取本地音乐失败");
        if (data.offset !== offset) throw new Error("服务器返回的分页起点不一致，请重启应用后重试");
        const tracks = data.tracks || [];
        append(tracks.map(localMusicSongFromTrack));
        offset += tracks.length;
        if (!data.has_more) break;
        if (!tracks.length) throw new Error("本地音乐分页未返回后续曲目");
      }
    } else {
      const target = new URL(url);
      target.searchParams.set("page_size", "500");
      let pages = 1;
      for (let page = 1; page <= pages; page++) {
        target.searchParams.set("page", String(page));
        const response = await fetch(target.toString(), {signal:controller.signal, headers:{"X-Requested-With":"XMLHttpRequest"}});
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const doc = new DOMParser().parseFromString(await response.text(), "text/html");
        const cards = Array.from(doc.querySelectorAll(".song-card"));
        if (!cards.length) throw new Error("后续分页未返回歌曲");
        append(cards.map(songFromCard).filter(Boolean));
        pages = parsePositiveInt(doc.querySelector(".pagination-bar")?.dataset.totalPages, 1);
      }
    }
    if (!controller.signal.aborted) showToast("播放列表已补齐", `共 ${ap.list.audios.length} 首，随机播放不再局限当前页。`, "success", 3000);
  } catch (error) {
    if (!controller.signal.aborted) showToast("播放列表未加载完整", `${error.message}，已加载歌曲仍可播放；重新点击歌曲可重试。`, "error");
  } finally {
    if (playbackExpansionController === controller) playbackExpansionController = null;
  }
}

function playAllAndJumpTo(btn) {
  const currentCard = btn.closest(".song-card");
  const allCards = Array.from(document.querySelectorAll(".song-card"));
  const clickedIndex = allCards.indexOf(currentCard);

  if (clickedIndex === -1) return;

  const clickedId = currentCard.dataset.id;
  const isActuallyPlaying = ap?.audio && !ap.audio.paused;

  if (currentPlayingId && currentPlayingId === clickedId && isActuallyPlaying) {
    ap.pause();
    try {
      ap.seek(0);
    } catch (e) {}
    currentPlayingId = null;
    highlightCard(null);
    syncAllPlayButtons();
    syncMediaSession();
    return;
  }

  ap.list.clear();
  const playlist = [];

  allCards.forEach((card) => {
    const song = songFromCard(card);
    if (song) playlist.push(playbackEntryFromSong(song));
  });

  ap.list.add(playlist);
  ap.list.switch(playlist.findIndex(song => song.original_id === clickedId && song.original_source === currentCard.dataset.source));
  ap.play();
  void expandPlaybackQueue({local: isLocalMusicPageActive(), url: window.location.href, totalPages: getActivePaginationState()?.totalPages || 1});

  currentPlayingId = clickedId;
  highlightCard(currentPlayingId);
  syncAllPlayButtons();
}

window.playAllAndJumpToId = function (songId) {
  const targetCard = document.querySelector(`.song-card[data-id="${songId}"]`);
  if (targetCard) {
    const btn = targetCard.querySelector(".btn-play");
    if (btn) {
      playAllAndJumpTo(btn);
    }
  }
};

let isBatchMode = false;
let autoSwitchInvalidTimer = 0;
let autoSwitchInvalidInProgress = false;
let autoSwitchInvalidPending = false;
let autoSwitchInvalidLastKey = "";

function clearAutoSwitchInvalidTimer() {
  if (autoSwitchInvalidTimer) {
    window.clearTimeout(autoSwitchInvalidTimer);
    autoSwitchInvalidTimer = 0;
  }
  autoSwitchInvalidPending = false;
}

function resetAutoSwitchInvalidState() {
  clearAutoSwitchInvalidTimer();
  autoSwitchInvalidInProgress = false;
  autoSwitchInvalidLastKey = "";
}

function isAutoSwitchInvalidSourcesEnabled() {
  return webSettings.autoSwitchInvalidSources !== false;
}

function getInvalidSongCards(root = document) {
  const seen = new Set();
  const cards = [];
  root.querySelectorAll(".song-card").forEach((card) => {
    const hasInvalidTag = !!card.querySelector(".tag-fail");
    const hasRetryableInspection =
      card.dataset.autoSwitchRetryable === "1";
    if (
      (!hasInvalidTag && !hasRetryableInspection) ||
      seen.has(card) ||
      card.dataset.previewOnly === "1" ||
      isLocalMusicSourceValue(card.dataset.source)
    )
      return;
    if (card.dataset.autoSwitchInvalidAttempted === "1" && root === document)
      return;
    seen.add(card);
    cards.push(card);
  });
  return cards;
}

function getManualInvalidSongCards(root = document) {
  const seen = new Set();
  const cards = [];
  root.querySelectorAll(".tag-fail").forEach((tag) => {
    const card = tag.closest(".song-card");
    if (!card || seen.has(card) || isLocalMusicSourceValue(card.dataset.source))
      return;
    seen.add(card);
    cards.push(card);
  });
  return cards;
}

function invalidSongCardsKey(cards) {
  return cards
    .map((card) => `${card.dataset.source || ""}:${card.dataset.id || ""}`)
    .sort()
    .join("|");
}

function clearSongCardSelection(card, options = {}) {
  if (!card) return false;
  const cb = card.querySelector(".song-checkbox");
  if (!cb || !cb.checked) return false;
  cb.checked = false;
  card.classList.remove("selected");
  if (!options.deferToolbar) {
    updateBatchToolbar();
  }
  return true;
}

function selectInvalidSongCards(options = {}) {
  const invalidCards = Array.isArray(options.cards)
    ? options.cards
    : getManualInvalidSongCards();
  if (invalidCards.length === 0) {
    if (!options.silent) {
      alert("当前列表中没有检测到无效歌曲");
    }
    return 0;
  }

  let changed = 0;
  const invalidSet = new Set(invalidCards);
  document.querySelectorAll(".song-checkbox").forEach((checkbox) => {
    const card = checkbox.closest(".song-card");
    const shouldCheck = invalidSet.has(card);
    if (!shouldCheck && options.clearExisting !== false) {
      if (checkbox.checked) {
        checkbox.checked = false;
        changed++;
      }
      return;
    }
    if (!shouldCheck) return;
    if (!checkbox.checked) {
      checkbox.checked = true;
      changed++;
    }
  });

  updateBatchToolbar();
  if (!options.silent && changed === 0) {
    alert("无效歌曲已全部选中");
  }
  return invalidCards.length;
}

function scheduleAutoSwitchInvalidSources(
  delay = AUTO_SWITCH_INVALID_DELAY_MS,
) {
  if (!isAutoSwitchInvalidSourcesEnabled()) return;
  if (autoSwitchInvalidInProgress) {
    autoSwitchInvalidPending = true;
    return;
  }
  if (autoSwitchInvalidTimer) return;
  autoSwitchInvalidTimer = window.setTimeout(
    () => {
      autoSwitchInvalidTimer = 0;
      autoSwitchInvalidSources();
    },
    Math.max(0, delay),
  );
}

async function autoSwitchInvalidSources() {
  if (!isAutoSwitchInvalidSourcesEnabled()) return false;
  if (autoSwitchInvalidInProgress) {
    autoSwitchInvalidPending = true;
    return false;
  }
  const invalidCards = getInvalidSongCards();
  if (invalidCards.length === 0) return false;

  const key = invalidSongCardsKey(invalidCards);
  if (key && key === autoSwitchInvalidLastKey) return false;
  autoSwitchInvalidLastKey = key;
  invalidCards.forEach((card) => {
    card.dataset.autoSwitchInvalidAttempted = "1";
  });

  selectInvalidSongCards({ silent: true, cards: invalidCards });
  autoSwitchInvalidInProgress = true;
  showToast(
    "自动换源",
    `检测到 ${invalidCards.length} 首无效歌曲，正在批量换源`,
    "info",
    3500,
  );
  try {
    await batchSwitchSource({
      skipConfirm: true,
      silent: true,
      auto: true,
      cards: invalidCards,
    });
    return true;
  } finally {
    autoSwitchInvalidInProgress = false;
    if (autoSwitchInvalidPending) {
      autoSwitchInvalidPending = false;
      scheduleAutoSwitchInvalidSources();
    }
  }
}

function toggleBatchMode() {
  isBatchMode = !isBatchMode;
  document.body.classList.toggle("batch-mode", isBatchMode);
  const btn = document.getElementById("btn-batch-toggle");
  const toolbar = document.getElementById("batch-toolbar");

  if (!btn || !toolbar) return;

  if (isBatchMode) {
    btn.innerHTML = '<i class="fa-solid fa-xmark"></i> 退出批量';
    btn.classList.add("is-active");
    btn.setAttribute("aria-pressed", "true");
    toolbar.classList.add("active");
  } else {
    btn.innerHTML = '<i class="fa-solid fa-list-check"></i> 批量操作';
    btn.classList.remove("is-active");
    btn.setAttribute("aria-pressed", "false");
    toolbar.classList.remove("active");
    document
      .querySelectorAll(".song-checkbox")
      .forEach((cb) => (cb.checked = false));
    updateBatchToolbar();
  }
}

function updateBatchToolbar() {
  const checkedBoxes = document.querySelectorAll(".song-checkbox:checked");
  const count = checkedBoxes.length;
  const selectAllCb = document.getElementById("select-all-checkbox");
  const batchSwitch = document.getElementById("btn-batch-switch");
  const batchDl = document.getElementById("btn-batch-dl");
  const batchDeleteLocal = document.getElementById("btn-batch-delete-local");
  const batchFavLocal = document.getElementById("btn-batch-fav-local");
  const batchFav = document.getElementById("btn-batch-fav");
  const batchRemoveCollection = document.getElementById(
    "btn-batch-remove-collection",
  );
  const batchCopy = document.getElementById("btn-batch-copy-urls");

  if (document.getElementById("selected-count")) {
    document.getElementById("selected-count").textContent = count;
  }

  const allBoxes = document.querySelectorAll(".song-checkbox");
  if (allBoxes.length > 0 && selectAllCb) {
    selectAllCb.checked = allBoxes.length === count;
  }

  const selectedSongs = getSelectedSongs();
  const nonLocalCount = selectedSongs.filter(
    (song) => !isLocalMusicSourceValue(song.source),
  ).length;
  const localCount = selectedSongs.filter((song) =>
    isLocalMusicSourceValue(song.source),
  ).length;

  if (count > 0) {
    if (batchSwitch) batchSwitch.disabled = nonLocalCount === 0;
    if (batchDl) batchDl.disabled = nonLocalCount === 0;
    if (batchCopy) batchCopy.disabled = nonLocalCount === 0;
    if (batchDeleteLocal) batchDeleteLocal.disabled = localCount === 0;
    if (batchFavLocal) batchFavLocal.disabled = localCount === 0;
    if (batchFav) batchFav.disabled = false;
    if (batchRemoveCollection) batchRemoveCollection.disabled = false;
  } else {
    if (batchSwitch) batchSwitch.disabled = true;
    if (batchDl) batchDl.disabled = true;
    if (batchCopy) batchCopy.disabled = !pageHasNonLocalSongs();
    if (batchDeleteLocal) batchDeleteLocal.disabled = true;
    if (batchFavLocal) batchFavLocal.disabled = true;
    if (batchFav) batchFav.disabled = true;
    if (batchRemoveCollection) batchRemoveCollection.disabled = true;
  }

  document
    .querySelectorAll(".song-card")
    .forEach((card) => card.classList.remove("selected"));
  checkedBoxes.forEach((cb) => {
    cb.closest(".song-card").classList.add("selected");
  });
}

function toggleSelectAll(mainCb) {
  const checkboxes = document.querySelectorAll(".song-checkbox");
  checkboxes.forEach((cb) => (cb.checked = mainCb.checked));
  updateBatchToolbar();
}

function selectInvalidSongs() {
  selectInvalidSongCards();
}

function getSelectedSongs() {
  const checkedBoxes = document.querySelectorAll(".song-checkbox:checked");
  const songs = [];
  checkedBoxes.forEach((cb) => {
    const card = cb.closest(".song-card");
    if (card) {
      const song = songFromCard(card);
      if (!song) return;
      const lyricURLs = lyricURLsForSong(song);

      songs.push({
        id: song.id,
        source: song.source,
        name: song.name,
        artist: song.artist,
        duration: song.duration,
        extra: song.extra,
        url: buildDownloadURL(
          song.id,
          song.source,
          song.name,
          song.artist,
          song.album || "",
          song.cover || "",
          song.extra || "",
        ),
        cover: song.cover,
        lrc: lyricURLs.line,
        raw_lrc: lyricURLs.auto,
        theme: webSettings.accentColor,
      });
    }
  });
  return songs;
}

function pageHasNonLocalSongs() {
  const cards = document.querySelectorAll(".song-card");
  for (const card of cards) {
    const song = songFromCard(card);
    if (song && !isLocalMusicSourceValue(song.source)) return true;
  }
  return false;
}

function toAbsoluteDownloadURL(url) {
  const value = String(url || "");
  if (!value) return value;
  if (/^https?:\/\//i.test(value) || value.startsWith("//")) return value;
  try {
    return new URL(value, window.location.href).href;
  } catch (_) {
    return value;
  }
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch (_) {
      // Fall through to the legacy path for webviews without clipboard permission.
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "0";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, text.length);
  const copied = document.execCommand && document.execCommand("copy");
  document.body.removeChild(textarea);
  if (!copied) {
    throw new Error("当前环境不支持剪贴板");
  }
}

async function batchCopyDownloadUrls() {
  const selectedSongs = getSelectedSongs().filter(
    (song) => !isLocalMusicSourceValue(song.source),
  );

  let songs = selectedSongs;
  if (songs.length === 0) {
    songs = [];
    document.querySelectorAll(".song-card").forEach((card) => {
      const song = songFromCard(card);
      if (song && !isLocalMusicSourceValue(song.source)) {
        songs.push(song);
      }
    });
  }

  if (songs.length === 0) {
    showToast("没有可复制的下载地址", "当前列表没有可下载的歌曲。", "info");
    return;
  }

  const urls = songs.map((song) =>
    toAbsoluteDownloadURL(
      buildBrowserDownloadURL(
        song.id,
        song.source,
        song.name,
        song.artist,
        song.album || "",
        song.cover || "",
        song.extra || "",
      ),
    ),
  );
  const text = urls.join("\n");

  try {
    await copyTextToClipboard(text);
    const scope =
      selectedSongs.length > 0
        ? `已选 ${selectedSongs.length} 首`
        : `当前页 ${songs.length} 首`;
    showToast(
      "下载地址已复制",
      `${scope}歌曲的下载链接已写入剪贴板，可直接粘贴到 aria2。`,
      "success",
      downloadNoticeDuration(),
    );
  } catch (err) {
    showToast(
      "复制失败",
      err && err.message ? err.message : "请手动复制。",
      "warning",
    );
  }
}

// Use an in-page dialog: macOS WebView does not provide window.confirm panels.
function confirmBatchDownload(count) {
  return confirmAppAction({
    title: "确认批量下载",
    message: `将当前页选中的 ${count} 首歌曲加入下载队列？已有任务会继续执行，新歌曲将排队等待。`,
    confirmLabel: "开始下载",
  });
}

function confirmAppAction({title, message, confirmLabel, destructive = false}) {
  return new Promise((resolve) => {
    const previousFocus = document.activeElement;
    const dialog = document.createElement("dialog");
    dialog.className = "modal utility-modal batch-download-confirm";
    dialog.setAttribute("aria-labelledby", "app-confirm-title");
    dialog.setAttribute("aria-describedby", "app-confirm-message");
    dialog.innerHTML = `
      <div class="modal-header"><h3 id="app-confirm-title"></h3></div>
      <form method="dialog" class="modal-body">
        <p id="app-confirm-message"></p>
        <div class="utility-modal-footer utility-modal-actions">
          <button type="submit" class="btn-pill" value="cancel" autofocus>取消</button>
          <button type="submit" class="btn-pill ${destructive ? "btn-pill-danger" : "btn-pill-primary"}" value="confirm"></button>
        </div>
      </form>`;
    dialog.querySelector("h3").textContent = title;
    dialog.querySelector("p").textContent = message;
    dialog.querySelector('button[value="confirm"]').textContent = confirmLabel;
    dialog.addEventListener("close", () => {
      const confirmed = dialog.returnValue === "confirm";
      dialog.remove();
      if (previousFocus && previousFocus.isConnected) previousFocus.focus();
      resolve(confirmed);
    }, { once: true });
    document.body.appendChild(dialog);
    dialog.showModal();
  });
}

let batchDownloadPending = false;

async function batchDownload() {
  if (batchDownloadPending) return;
  batchDownloadPending = true;
  try {
    await runBatchDownload();
  } finally {
    batchDownloadPending = false;
  }
}

async function runBatchDownload() {
  const songs = getSelectedSongs().filter(song => !isLocalMusicSourceValue(song.source));
  if (!songs.length) return;
  if (!(await confirmBatchDownload(songs.length))) return;
  try {
    const result = await enqueueDownloadURLs(songs.map(song => song.url));
    showToast("已加入下载队列", `新增 ${result.added} 首，队列中已存在 ${result.existing} 首。可继续翻页追加，进度请查看右侧“下载管理”。`, "success", downloadNoticeDuration());
    await openDownloadRecordsModal();
  } catch (error) {
    showToast("加入队列失败", error.message, "error", downloadNoticeDuration());
  }
}

async function deleteLocalMusic(trackId) {
  const id = String(trackId || "").trim();
  if (!id) {
    throw new Error("缺少本地音乐 ID");
  }

  const response = await fetch(
    `${API_ROOT}/local_music?id=${encodeURIComponent(id)}`,
    {
      method: "DELETE",
    },
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || payload.error) {
    throw new Error((payload && payload.error) || "删除失败");
  }
  return payload;
}

function confirmLocalMusicDeletion(songs) {
  const items = Array.isArray(songs) ? songs : [];
  if (items.length === 0) return false;

  const names = items.slice(0, 5).map(formatBatchSongLabel).join("\n");
  const more = items.length > 5 ? `\n...等 ${items.length} 首` : "";
  const scope =
    items.length === 1
      ? `《${formatBatchSongLabel(items[0])}》`
      : `${items.length} 首本地音乐`;
  if (
    !confirm(
      `准备删除 ${scope}。\n删除后文件会从本地下载目录移除，且不可恢复。\n\n${names}${more}`,
    )
  ) {
    return false;
  }
  return confirm(`再次确认：确定永久删除 ${scope} 吗？`);
}

function stopDeletedLocalMusicPlayback(deletedIds) {
  if (!currentPlayingId || !deletedIds || !deletedIds.has(currentPlayingId))
    return;
  try {
    ap?.pause();
    ap?.list?.clear();
  } catch (_) {}
  currentPlayingId = null;
  highlightCard(null);
  syncAllPlayButtons();
  syncMediaSession();
}

async function deleteLocalMusicFromButton(btn) {
  const card = btn?.closest(".song-card");
  const song = songFromCard(card);
  if (!song || !isLocalMusicSourceValue(song.source)) return;
  if (!confirmLocalMusicDeletion([song])) return;

  const originalHTML = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';

  try {
    await deleteLocalMusic(song.id);
    stopDeletedLocalMusicPlayback(new Set([song.id]));
    await refreshLocalMusicPageAfterMutation();
  } catch (error) {
    alert(error.message || "删除失败");
  } finally {
    if (btn.isConnected) {
      btn.innerHTML = originalHTML;
      btn.disabled = false;
    }
  }
}

async function batchDeleteLocalMusic() {
  const songs = getSelectedSongs().filter((song) =>
    isLocalMusicSourceValue(song.source),
  );
  if (songs.length === 0) return;

  if (!confirmLocalMusicDeletion(songs)) {
    return;
  }

  const batchDelete = document.getElementById("btn-batch-delete-local");
  const originalHTML = batchDelete ? batchDelete.innerHTML : "";
  if (batchDelete) {
    batchDelete.disabled = true;
    batchDelete.innerHTML =
      '<i class="fa-solid fa-spinner fa-spin"></i> 删除中';
  }

  let success = 0;
  const failures = [];
  const deletedIds = new Set();

  try {
    for (const song of songs) {
      try {
        await deleteLocalMusic(song.id);
        success++;
        deletedIds.add(song.id);
      } catch (error) {
        failures.push({
          song,
          reason: error && error.message ? error.message : "删除失败",
        });
      }
    }

    stopDeletedLocalMusicPlayback(deletedIds);

    let message = `批量删除完成，成功 ${success}/${songs.length}`;
    message += buildBatchFailureMessage(failures, "失败");
    alert(message);
    await refreshLocalMusicPageAfterMutation();
  } finally {
    if (batchDelete) {
      batchDelete.innerHTML = originalHTML;
    }
    updateBatchToolbar();
  }
}

async function batchSwitchSource(options = {}) {
  const optionCards = Array.isArray(options.cards)
    ? options.cards.filter((card) => card && card.isConnected)
    : null;
  const checkedBoxes = optionCards
    ? optionCards
        .map((card) => card.querySelector(".song-checkbox"))
        .filter(Boolean)
    : Array.from(document.querySelectorAll(".song-checkbox:checked"));
  if (checkedBoxes.length === 0) return false;

  const candidateCards =
    optionCards || checkedBoxes.map((cb) => cb.closest(".song-card"));
  const cards = candidateCards.filter(
    (card) => card && !isLocalMusicSourceValue(card.dataset.source),
  );
  const skippedLocalCount = candidateCards.length - cards.length;
  if (cards.length === 0) {
    if (!options.silent) {
      alert("选中的歌曲都是本地歌曲，无需批量换源。");
    }
    return false;
  }

  const skipText =
    skippedLocalCount > 0 ? `\n已跳过 ${skippedLocalCount} 首本地歌曲。` : "";
  if (
    !options.skipConfirm &&
    !confirm(
      `准备对 ${cards.length} 首歌曲进行自动换源。\n这可能需要一些时间，请耐心等待。${skipText}`,
    )
  ) {
    return false;
  }

  const batchSwitch = document.getElementById("btn-batch-switch");
  const originalHTML = batchSwitch ? batchSwitch.innerHTML : "";
  if (batchSwitch) {
    batchSwitch.disabled = true;
    batchSwitch.innerHTML =
      '<i class="fa-solid fa-spinner fa-spin"></i> 换源中';
  }

  const concurrency = Math.min(4, cards.length);
  let nextIndex = 0;
  const runWorker = async () => {
    while (nextIndex < cards.length) {
      const card = cards[nextIndex++];
      const switchBtn = card.querySelector(".btn-switch");
      if (switchBtn) {
        await switchSource(switchBtn, {
          silent: !!options.silent,
          deferToolbar: true,
        });
      }
    }
  };
  try {
    await Promise.all(Array.from({ length: concurrency }, runWorker));
    return true;
  } finally {
    if (batchSwitch) {
      batchSwitch.innerHTML = originalHTML;
    }
    updateBatchToolbar();
  }
}

async function batchRemoveFromCollection(colId) {
  const id = String(colId || "").trim();
  const songs = getSelectedSongs();
  if (!id || songs.length === 0) return;

  if (!confirm(`确定从当前自建歌单中取消收藏 ${songs.length} 首歌曲吗？`)) {
    return;
  }

  const btn = document.getElementById("btn-batch-remove-collection");
  const originalHTML = btn ? btn.innerHTML : "";
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 移出中';
  }

  try {
    const response = await fetch(
      `${API_ROOT}/collections/${encodeURIComponent(id)}/songs`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          songs: songs.map((song) => ({ id: song.id, source: song.source })),
        }),
      },
    );
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || payload.error) {
      throw new Error((payload && payload.error) || "批量取消收藏失败");
    }
    alert(`已从当前歌单取消收藏 ${songs.length} 首歌曲。`);
    await refreshCurrentPageContent({ scroll: false });
  } catch (error) {
    alert(error.message || "批量取消收藏失败");
  } finally {
    if (btn && btn.isConnected) {
      btn.innerHTML = originalHTML;
    }
    updateBatchToolbar();
  }
}

// ==========================================
// 自制歌单（本地收藏夹）前端交互
// ==========================================

let pendingFavSong = null;
let activeLocalMusicCollectionId = "";
let localMusicModalState = {
  offset: 0,
  limit: 80,
  total: 0,
  hasMore: false,
  loading: false,
};

function localMusicElements() {
  return {
    modal: document.getElementById("localMusicModal"),
    list: document.getElementById("localMusicList"),
    hint: document.getElementById("localMusicHint"),
    dir: document.getElementById("localMusicDir"),
  };
}

function setLocalMusicHint(message, isError = false) {
  const { hint } = localMusicElements();
  if (!hint) return;
  hint.textContent = message || "";
  hint.classList.toggle("error", !!isError);
  hint.style.display = message ? "block" : "none";
}

async function openLocalMusicModal(collectionId = "") {
  activeLocalMusicCollectionId = String(collectionId || "").trim();
  const { modal, list, dir } = localMusicElements();
  if (!modal) return;

  closeDownloadRecordsModal();
  if (list) list.innerHTML = "";
  if (dir) dir.textContent = `下载目录：${webSettings.downloadDir || "-"}`;
  setLocalMusicHint("正在加载本地音乐...");
  modal.style.display = "flex";
  refreshLocalMusicList();
}

function closeLocalMusicModal() {
  const { modal } = localMusicElements();
  if (modal) modal.style.display = "none";
}

async function refreshLocalMusicList(options = {}) {
  const { list, dir } = localMusicElements();
  if (!list) return;
  if (localMusicModalState.loading) return;

  const append = !!options.append;
  if (!append) {
    localMusicModalState.offset = 0;
    localMusicModalState.total = 0;
    localMusicModalState.hasMore = false;
  }

  const params = new URLSearchParams({
    offset: String(localMusicModalState.offset),
    limit: String(localMusicModalState.limit),
  });
  if (activeLocalMusicCollectionId) {
    params.set("collection_id", activeLocalMusicCollectionId);
  }
  try {
    localMusicModalState.loading = true;
    const response = await fetch(
      `${API_ROOT}/local_music?${params.toString()}`,
    );
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || payload.error) {
      throw new Error((payload && payload.error) || "加载失败");
    }
    if (dir) {
      dir.textContent = `下载目录：${payload.download_dir || webSettings.downloadDir || "-"}`;
    }
    renderLocalMusicList(payload, append);
  } catch (error) {
    if (!append) {
      list.innerHTML = "";
    }
    setLocalMusicHint(error.message || "加载本地音乐失败", true);
  } finally {
    localMusicModalState.loading = false;
  }
}

function localMusicMissingText(track) {
  const labels = { title: "标题", artist: "歌手", album: "专辑" };
  const missing = Array.isArray(track?.missing) ? track.missing : [];
  if (missing.length === 0) return "";
  return `缺少${missing.map((key) => labels[key] || key).join("、")}`;
}

function renderLocalMusicList(payload, append = false) {
  const { list } = localMusicElements();
  if (!list) return;

  const tracks = Array.isArray(payload.tracks) ? payload.tracks : [];
  localMusicModalState.total = parsePositiveInt(payload.total, 0);
  localMusicModalState.offset =
    parsePositiveInt(payload.offset, 0) + tracks.length;
  localMusicModalState.hasMore = !!payload.has_more;

  if (!append) {
    list.innerHTML = "";
  } else {
    list.querySelector(".local-music-load-more")?.remove();
  }

  if (!payload.exists) {
    setLocalMusicHint("下载目录还不存在。上传音乐后会自动创建该目录。");
    return;
  }
  if (tracks.length === 0) {
    setLocalMusicHint(
      "下载目录里还没有支持的音频文件，可上传 mp3、flac、m4a、ogg、wav、wma、aac。",
    );
    return;
  }

  setLocalMusicHint("");
  tracks.forEach((track) => {
    const item = document.createElement("div");
    item.className = "local-music-item";

    const title = track.name || track.filename || "未命名音乐";
    const artist = track.artist || "未知歌手";
    const album = track.album || "未知专辑";
    const sizeText = track.size_text || "-";
    const missingText = localMusicMissingText(track);

    const canAddToCollection = !!activeLocalMusicCollectionId;
    item.innerHTML = `
            <div class="local-music-cover"><i class="fa-solid fa-music"></i></div>
            <div class="local-music-main">
                <div class="local-music-title" title="${escapeHTML(title)}">${escapeHTML(title)}</div>
                <div class="local-music-meta">
                    <span>${escapeHTML(artist)}</span>
                    <span>·</span>
                    <span>${escapeHTML(album)}</span>
                    <span>·</span>
                    <span>${escapeHTML(sizeText)}</span>
                    ${missingText ? `<span class="local-music-missing">${escapeHTML(missingText)}</span>` : ""}
                </div>
                <div class="local-music-file" title="${escapeHTML(track.rel_path || track.filename || "")}">
                    ${escapeHTML(track.rel_path || track.filename || "")}
                </div>
            </div>
            ${canAddToCollection ? `<button type="button" class="btn-pill btn-pill-primary local-music-add ${track.already_added ? "is-added" : ""}" ${track.already_added ? "disabled" : ""}>
                <i class="fa-solid ${track.already_added ? "fa-check" : "fa-plus"}"></i> ${track.already_added ? "已添加" : "添加"}
            </button>` : ""}
        `;

    const btn = item.querySelector(".local-music-add");
    if (canAddToCollection && btn && !track.already_added) {
      btn.onclick = () => addLocalMusicToCollection(track.id, btn);
    }
    list.appendChild(item);
  });

  if (localMusicModalState.hasMore) {
    const more = document.createElement("button");
    more.type = "button";
    more.className = "btn-pill btn-pill-dl local-music-load-more";
    more.innerHTML = '<i class="fa-solid fa-chevron-down"></i> 加载更多';
    more.onclick = () => refreshLocalMusicList({ append: true });
    list.appendChild(more);
    setLocalMusicHint(
      `已显示 ${localMusicModalState.offset} / ${localMusicModalState.total} 首`,
    );
  } else {
    setLocalMusicHint("");
  }
}

function setLocalMusicUploadHint(message, isError = false) {
  if (isLocalMusicPageActive()) {
    setLocalMusicPageHint(message, isError);
    return;
  }
  setLocalMusicHint(message, isError);
}

async function uploadLocalMusicFile(input) {
  if (!input || !input.files || input.files.length === 0) return;

  const acceptedExtensions = new Set(["mp3", "flac", "m4a", "ogg", "wav", "wma", "aac"]);
  const files = Array.from(input.files).filter((file) => {
    const extension = file.name.split(".").pop().toLowerCase();
    return acceptedExtensions.has(extension);
  });
  const ignoredCount = input.files.length - files.length;
  if (files.length === 0) {
    input.value = "";
    setLocalMusicUploadHint("所选内容中没有可导入的音频文件。", true);
    return;
  }

  const failures = [];
  let imported = 0;
  try {
    for (const [index, file] of files.entries()) {
      setLocalMusicUploadHint(`正在导入 ${index + 1} / ${files.length}：${file.webkitRelativePath || file.name}`);
      const formData = new FormData();
      formData.append("file", file);

      try {
        const response = await fetch(`${API_ROOT}/local_music/upload`, {
          method: "POST",
          body: formData,
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload || payload.error) {
          throw new Error((payload && payload.error) || "导入失败");
        }
        imported++;
      } catch (error) {
        failures.push(`${file.name}：${error.message || "导入失败"}`);
      }
    }

    if (isLocalMusicPageActive()) {
      await refreshLocalMusicPageAfterMutation();
    }
    const ignoredText = ignoredCount > 0 ? `，忽略 ${ignoredCount} 个非音频文件` : "";
    if (failures.length > 0) {
      setLocalMusicUploadHint(`已导入 ${imported} 首${ignoredText}，${failures.length} 首失败：${failures[0]}`, true);
    } else {
      setLocalMusicUploadHint(`已导入 ${imported} 首${ignoredText}。`);
    }
  } finally {
    input.value = "";
  }
}

async function addLocalMusicToCollection(trackId, btn) {
  if (!activeLocalMusicCollectionId || !trackId) return;

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 添加中';
  }

  try {
    const response = await fetch(
      `${API_ROOT}/collections/${activeLocalMusicCollectionId}/local_music`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: trackId }),
      },
    );
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || payload.error) {
      throw new Error((payload && payload.error) || "添加失败");
    }

    if (btn) {
      btn.classList.add("is-added");
      btn.innerHTML = '<i class="fa-solid fa-check"></i> 已添加';
    }
    await refreshCurrentPageContent({ scroll: false });
    await refreshLocalMusicList();
  } catch (error) {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-plus"></i> 添加';
    }
    alert(error.message || "添加失败");
  }
}

function playAllSongs() {
  const firstPlayBtn = document.querySelector(".song-card .btn-play");
  if (firstPlayBtn) {
    playAllAndJumpTo(firstPlayBtn);
  } else {
    alert("列表为空，无法播放");
  }
}

let pendingBatchFavIds = [];
let pendingBatchFavSongs = [];

function batchAddToCollection() {
  const songs = getSelectedSongs();
  if (songs.length === 0) {
    alert("请先选择歌曲");
    return;
  }
  pendingBatchFavSongs = songs
    .map((song) => ({
      id: song.id,
      source: song.source,
      name: song.name,
      artist: song.artist,
      cover: song.cover,
      duration: song.duration,
      extra: song.extra,
    }))
    .filter((song) => song.id && song.source);
  pendingBatchFavIds = [];
  pendingFavSong = null;
  document.getElementById("addToCollectionModal").style.display = "flex";
  refreshAddToCollectionList();
}

async function submitBatchAddToCollection(colId) {
  const songs = pendingBatchFavSongs.slice();
  pendingBatchFavSongs = [];
  if (!colId || songs.length === 0) return;

  try {
    const response = await fetch(
      `${API_ROOT}/collections/${colId}/songs/batch`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ songs }),
      },
    );
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || payload.error) {
      throw new Error((payload && payload.error) || "批量收藏失败");
    }
    document.getElementById("addToCollectionModal").style.display = "none";
    let message = `批量收藏完成：新增 ${payload.added || 0}`;
    if (payload.duplicate) message += `，已存在 ${payload.duplicate}`;
    if (payload.failed) message += `，失败 ${payload.failed}`;
    alert(message);
  } catch (error) {
    alert(error.message || "批量收藏失败");
  }
}

function batchAddLocalMusicToCollection() {
  const songs = getSelectedSongs().filter((song) =>
    isLocalMusicSourceValue(song.source),
  );
  if (songs.length === 0) {
    alert("请先选择本地音乐");
    return;
  }
  pendingBatchFavIds = songs.map((song) => song.id).filter(Boolean);
  pendingBatchFavSongs = [];
  pendingFavSong = null;
  document.getElementById("addToCollectionModal").style.display = "flex";
  refreshAddToCollectionList();
}

async function submitBatchAddLocalMusicToCollection(colId) {
  const ids = pendingBatchFavIds.slice();
  pendingBatchFavIds = [];
  if (!colId || ids.length === 0) return;

  try {
    const response = await fetch(
      `${API_ROOT}/collections/${colId}/local_music/batch`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      },
    );
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || payload.error) {
      throw new Error((payload && payload.error) || "批量收藏失败");
    }
    document.getElementById("addToCollectionModal").style.display = "none";
    let message = `批量收藏完成：新增 ${payload.added || 0}`;
    if (payload.duplicate) message += `，已存在 ${payload.duplicate}`;
    if (payload.failed) message += `，失败 ${payload.failed}`;
    alert(message);
    await refreshCurrentPageContent({ scroll: false });
  } catch (error) {
    alert(error.message || "批量收藏失败");
  }
}

function openCollectionManager() {
  navigateTo(API_ROOT + "/my_collections");
}

function openLocalMusicPage() {
  closeDownloadRecordsModal();
  navigateTo(API_ROOT + "/local_music_page");
}

function showEditCollectionModal(id = "", name = "", desc = "", cover = "") {
  document.getElementById("editColTitle").textContent = id
    ? "编辑歌单"
    : "新建歌单";
  document.getElementById("editColId").value = id;
  document.getElementById("editColName").value = name;
  document.getElementById("editColDesc").value = desc;

  if (cover && cover.includes("picsum.photos")) {
    document.getElementById("editColCover").value = "";
  } else {
    document.getElementById("editColCover").value = cover;
  }

  document.getElementById("editCollectionModal").style.display = "flex";
}

function showEditCollectionModalFromButton(btn) {
  if (!btn) return;
  showEditCollectionModal(
    btn.dataset.id || "",
    btn.dataset.name || "",
    btn.dataset.description || "",
    btn.dataset.cover || "",
  );
}

function saveCollection() {
  const id = document.getElementById("editColId").value;
  const name = document.getElementById("editColName").value.trim();
  const desc = document.getElementById("editColDesc").value.trim();
  const cover = document.getElementById("editColCover").value.trim();

  if (!name) return alert("名称不能为空");

  const payload = { name, description: desc, cover };
  const isAddingSongModalOpen =
    document.getElementById("addToCollectionModal").style.display === "flex";

  const url = id ? `${API_ROOT}/collections/${id}` : `${API_ROOT}/collections`;
  const method = id ? "PUT" : "POST";

  fetch(url, {
    method: method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
    .then((r) => r.json())
    .then((res) => {
      if (res.error) return alert(res.error);

      document.getElementById("editCollectionModal").style.display = "none";

      if (isAddingSongModalOpen) {
        refreshAddToCollectionList();
      } else {
        refreshCurrentPageContent();
      }
    });
}

function setImportCollectionButtonState(btn, imported) {
  if (!btn) return;

  btn.disabled = !!imported;
  if (imported) {
    btn.innerHTML = '<i class="fa-solid fa-check"></i> 已导入';
    btn.style.opacity = "0.85";
  } else {
    btn.innerHTML = '<i class="fa-solid fa-download"></i> 导入本地';
    btn.style.opacity = "";
  }
}

async function downloadWholeCollection(button) {
  if (!button || button.disabled) return;
  const originalHTML = button.innerHTML;
  button.disabled = true;
  button.textContent = "正在获取完整曲目…";
  try {
    const response = await fetch(`${API_ROOT}/api/downloads/queue/container`, {
      method: "POST",
      headers: {"Content-Type":"application/json", "X-Requested-With":"XMLHttpRequest"},
      body: JSON.stringify({request_id:createDownloadRequestID(),kind:button.dataset.containerKind,id:button.dataset.containerId,source:button.dataset.containerSource || "",link:button.dataset.containerLink || "",creator:button.dataset.creator || "",embed:!!webSettings.embedDownload}),
    });
    const data = await response.json().catch(() => null);
    if (handleLocalDownloadAuthResponse(response, data)) {
      throw new Error((data && data.error) || "请先登录后再下载到本地目录");
    }
    if (!response.ok || !data || data.error) throw new Error((data && data.error) || "加入队列失败");
    const skippedInvalid = Number(data.skipped_invalid) || 0;
    const skippedSongs = Array.isArray(data.skipped_songs) ? data.skipped_songs.filter(Boolean) : [];
    let skippedInvalidText = "";
    if (skippedInvalid > 0) {
      skippedInvalidText = `，跳过缺少歌曲 ID 或音源 ${skippedInvalid} 首`;
      if (skippedSongs.length > 0) {
        skippedInvalidText += `（${skippedSongs.join("、")}${skippedInvalid > skippedSongs.length ? "等" : ""}）`;
      }
    }
    const title = skippedInvalid > 0 ? "已加入下载队列（部分跳过）" : "完整曲目已加入队列";
    const type = skippedInvalid > 0 ? "warning" : "success";
    showToast(title, `共获取 ${data.total} 首，新增 ${data.added} 首，队列中已存在 ${data.existing} 首，跳过本地音乐 ${data.skipped_local} 首${skippedInvalidText}。`, type, downloadNoticeDuration());
    await openDownloadRecordsModal();
  } catch (error) {
    showToast("整单下载失败", error.message || "请稍后重试", "error", downloadNoticeDuration());
  } finally {
    button.disabled = false;
    button.innerHTML = originalHTML;
  }
}

function importCollectionFromButton(btn) {
  if (!btn) return;

  const payload = {
    name: btn.dataset.name || "",
    description: btn.dataset.description || "",
    cover: btn.dataset.cover || "",
    creator: btn.dataset.creator || "",
    track_count: parsePositiveInt(btn.dataset.trackCount, 0),
    source: btn.dataset.source || "",
    external_id: btn.dataset.externalId || "",
    link: btn.dataset.link || "",
    content_type: btn.dataset.contentType || "playlist",
  };

  if (!payload.source || !payload.external_id) {
    alert("缺少导入参数");
    return;
  }

  btn.disabled = true;
  btn.style.opacity = "0.6";

  fetch(`${API_ROOT}/collections/import`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
    .then((r) => r.json())
    .then((res) => {
      if (res.error) {
        btn.disabled = false;
        btn.style.opacity = "";
        alert(res.error);
        return;
      }

      setImportCollectionButtonState(btn, true);
      alert(
        res.duplicate
          ? "该歌单/专辑已在本地列表中"
          : "导入成功，已加入本地歌单列表",
      );
    })
    .catch(() => {
      btn.disabled = false;
      btn.style.opacity = "";
      alert("导入失败，请稍后重试");
    });
}

let collectionDeletePending = false;

async function deleteCollection(id, fromModal = false) {
  if (collectionDeletePending) return;
  collectionDeletePending = true;
  try {
    if (!(await confirmAppAction({title:"删除本地歌单",message:"确定删除此歌单及其中的收藏记录？已下载的音频文件和已加入的下载队列会保留。",confirmLabel:"删除歌单"}))) return;
    const response = await fetch(`${API_ROOT}/collections/${encodeURIComponent(id)}`, {method:"DELETE",headers:{"X-Requested-With":"XMLHttpRequest"}});
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error || "删除失败");
    const current = new URL(window.location.href);
    if (current.pathname.endsWith("/collection") && current.searchParams.get("id") === String(id)) {
      await navigateTo(`${API_ROOT}/my_collections`, {scroll:false});
    } else {
      await refreshCurrentPageContent({scroll:false});
    }
    if (fromModal) refreshAddToCollectionList();
    showToast("歌单已删除", "已更新本地歌单列表。", "success", downloadNoticeDuration());
  } catch (error) {
    showToast("删除歌单失败", error.message || "请稍后重试", "error", downloadNoticeDuration());
  } finally {
    collectionDeletePending = false;
  }
}

function deleteCollectionFromModal(id) {
  return deleteCollection(id, true);
}

function refreshAddToCollectionList() {
  const container = document.getElementById("addColList");
  container.innerHTML =
    '<div style="text-align: center; color: #a0aec0; padding: 20px;">加载中...</div>';

  fetch(API_ROOT + "/collections")
    .then((r) => r.json())
    .then((data) => {
      if (!data || data.length === 0) {
        container.innerHTML =
          '<div style="text-align: center; color: #a0aec0; padding: 20px;">暂无歌单，请点击上方“新建”创建</div>';
        return;
      }
      container.innerHTML = "";
      data.forEach((col) => {
        const item = document.createElement("div");
        item.className = "collection-item";
        item.style.cursor = "default";

        let cvr = col.cover;
        if (!cvr) cvr = `https://picsum.photos/seed/col_${col.id}/400/400`;

        item.innerHTML = `
                    <div class="col-clickable-area" style="display:flex; align-items:center; flex:1; overflow:hidden; cursor:pointer;" title="收藏到此歌单">
                        <img src="${cvr}" loading="lazy" decoding="async" style="width:40px;height:40px;border-radius:6px;object-fit:cover;margin-right:12px;">
                        <div class="collection-name" style="margin:0; font-size:14px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${col.name}</div>
                    </div>
                    <div style="display:flex; gap:6px; margin-left: 10px;">
                        <button class="col-action-btn btn-edit" title="编辑歌单"><i class="fa-solid fa-pen"></i></button>
                        <button class="col-action-btn del btn-del" title="删除歌单"><i class="fa-solid fa-trash"></i></button>
                    </div>
                `;

        item.querySelector(".col-clickable-area").onclick = () => {
          if (pendingBatchFavIds && pendingBatchFavIds.length > 0) {
            submitBatchAddLocalMusicToCollection(col.id);
          } else if (pendingBatchFavSongs && pendingBatchFavSongs.length > 0) {
            submitBatchAddToCollection(col.id);
          } else {
            addSongToCollection(col.id);
          }
        };
        item.querySelector(".btn-edit").onclick = (e) => {
          e.stopPropagation();
          showEditCollectionModal(
            col.id,
            col.name,
            col.description || "",
            col.cover || "",
          );
        };
        item.querySelector(".btn-del").onclick = (e) => {
          e.stopPropagation();
          deleteCollectionFromModal(col.id);
        };

        container.appendChild(item);
      });
    })
    .catch(() => {
      container.innerHTML =
        '<div style="text-align: center; color: #e53e3e; padding: 20px;">加载失败</div>';
    });
}

function openAddToCollectionModal(btn) {
  const card = btn.closest(".song-card");
  if (!card) return;
  const song = songFromCard(card);
  if (song) openAddToCollectionForSong(song);
}

function openAddToCollectionForSong(song) {
  if (!song?.id || !song?.source) return;
  const extra = normalizeSongExtra(song.extra);
  extra.saved_from = "web_ui";

  pendingFavSong = {
    id: String(song.id),
    source: String(song.source),
    name: song.name || "",
    artist: song.artist || "",
    album: song.album || "",
    duration: parsePositiveInt(song.duration, 0),
    cover: song.cover || "",
    extra: extra,
  };
  pendingBatchFavIds = [];
  pendingBatchFavSongs = [];

  document.getElementById("addToCollectionModal").style.display = "flex";
  refreshAddToCollectionList();
}

function addSongToCollection(colId) {
  if (!pendingFavSong) return;

  fetch(`${API_ROOT}/collections/${colId}/songs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(pendingFavSong),
  })
    .then((r) => r.json())
    .then((res) => {
      if (res.error) {
        alert(res.error);
      } else {
        alert("成功收藏至您的歌单！");
        document.getElementById("addToCollectionModal").style.display = "none";
      }
    });
}

function removeSongFromCollection(btn, colId, originalSongId, originalSource) {
  if (!confirm("确定将此歌曲移出当前歌单吗？")) return;
  fetch(
    `${API_ROOT}/collections/${colId}/songs?id=${encodeURIComponent(originalSongId)}&source=${encodeURIComponent(originalSource)}`,
    { method: "DELETE" },
  )
    .then((r) => r.json())
    .then((res) => {
      if (res.error) return alert(res.error);
      const card = btn.closest(".song-card");
      if (card) {
        card.style.transition = "all 0.3s";
        card.style.opacity = "0";
        card.style.transform = "translateX(30px)";
        setTimeout(() => {
          refreshCurrentPageContent();
        }, 300);
      } else {
        refreshCurrentPageContent();
      }
    });
}

// Playback sessions store song metadata, never expiring stream URLs or lyrics.
// IndexedDB accommodates large libraries without localStorage's small quota.
const PLAYBACK_SESSION_DB = "musicdl-playback";
const PLAYBACK_POSITION_KEY = "musicdl:playback-position";
let playbackSessionDBPromise = null;
let restoringPlaybackSession = false;
let playbackSessionRevision = 0;
let playbackSessionSavePending = false;
let playbackSessionStorageWarning = false;

function playbackSessionDB() {
  if (!playbackSessionDBPromise) {
    playbackSessionDBPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(PLAYBACK_SESSION_DB, 1);
      request.onupgradeneeded = () => request.result.createObjectStore("session");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("播放清单存储被其他窗口占用"));
    });
  }
  return playbackSessionDBPromise;
}

async function readPlaybackSession() {
  const db = await playbackSessionDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("session", "readonly");
    const request = transaction.objectStore("session").get("current");
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error || new Error("读取播放清单失败"));
  });
}

async function writePlaybackSession(session) {
  const db = await playbackSessionDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("session", "readwrite");
    transaction.objectStore("session").put(session, "current");
    transaction.oncomplete = resolve;
    transaction.onerror = transaction.onabort = () => reject(transaction.error || new Error("保存播放清单失败"));
  });
}

function reportPlaybackSessionError(error) {
  console.warn("[music-dl] playback session storage:", error);
  if (playbackSessionStorageWarning) return;
  playbackSessionStorageWarning = true;
  showToast("播放清单保存不可用", "当前播放不受影响，但本次清单可能无法在重启后恢复。", "warning", 6000);
}

function playbackSessionSong(audio) {
  return {
    id:String(audio.custom_id || ""), source:String(audio.source || ""),
    name:audio.name || "", artist:audio.artist || "", album:audio.album || "",
    cover:audio.cover || "", duration:Number(audio.duration) || 0,
    extra:serializeSongExtra(audio.extra),
    original_id:audio.original_id || audio.custom_id,
    original_source:audio.original_source || audio.source,
  };
}

function savePlaybackPosition() {
  if (restoringPlaybackSession || !ap?.list) return;
  const audio = ap.list.audios[ap.list.index];
  try {
    if (!audio) { localStorage.removeItem(PLAYBACK_POSITION_KEY); return; }
    localStorage.setItem(PLAYBACK_POSITION_KEY, JSON.stringify({
      id:String(audio.custom_id), source:audio.source,
      position:Number(ap.audio?.currentTime) || 0,
    }));
  } catch (error) { reportPlaybackSessionError(error); }
}

function schedulePlaybackSessionSave() {
  if (restoringPlaybackSession) return;
  playbackSessionRevision++;
  if (playbackSessionSavePending) return;
  playbackSessionSavePending = true;
  // APlayer fires list events before completing its mutation. Snapshot afterward.
  queueMicrotask(() => {
    playbackSessionSavePending = false;
    const songs = (ap?.list?.audios || []).map(playbackSessionSong).filter(song => song.id && song.source);
    savePlaybackPosition();
    void writePlaybackSession({version:1, songs}).catch(reportPlaybackSessionError);
  });
}

async function restorePlaybackSession() {
  if (!ap?.list) return;
  const revision = playbackSessionRevision;
  try {
    const session = await readPlaybackSession();
    // Never replace a playlist selected while the asynchronous read was pending.
    if (revision !== playbackSessionRevision || ap.list.audios.length) return;
    if (session?.version !== 1 || !Array.isArray(session.songs)) return;
    const songs = session.songs.filter(song => song && typeof song.id === "string" && song.id && typeof song.source === "string" && song.source);
    if (!songs.length) return;
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(PLAYBACK_POSITION_KEY) || "{}"); } catch (_) {}
    if (!saved || typeof saved !== "object") saved = {};
    const playlist = songs.map(song => ({...playbackEntryFromSong(song), original_id:song.original_id || song.id, original_source:song.original_source || song.source}));
    const index = Math.max(0, playlist.findIndex(song => song.custom_id === saved.id && song.source === saved.source));
    const position = Number(saved.position);
    restoringPlaybackSession = true;
    try {
      ap.list.add(playlist);
      ap.list.switch(index);
      ap.pause();
    } finally { restoringPlaybackSession = false; }
    if (Number.isFinite(position) && position > 0) {
      const selected = ap.list.audios[index];
      const seek = () => {
        if (ap.list.audios[ap.list.index] !== selected) return;
        const duration = Number(ap.audio.duration);
        ap.seek(Number.isFinite(duration) && duration > 0 ? Math.min(position, duration) : position);
      };
      if (ap.audio.readyState >= 1) seek();
      else ap.audio.addEventListener("loadedmetadata", seek, {once:true});
    }
    syncPlayerTrackControls();
    showToast("已恢复播放清单", `共 ${playlist.length} 首，点击播放继续。`, "success", 3500);
  } catch (error) { reportPlaybackSessionError(error); }
}

if (ap?.on) {
  for (const event of ["listadd", "listremove", "listclear"]) ap.on(event, schedulePlaybackSessionSave);
  ap.on("listswitch", () => {
    if (!restoringPlaybackSession) queueMicrotask(savePlaybackPosition);
  });
  let lastPlaybackPositionSave = 0;
  ap.audio.addEventListener("timeupdate", () => {
    if (Date.now() - lastPlaybackPositionSave < 5000) return;
    lastPlaybackPositionSave = Date.now();
    savePlaybackPosition();
  });
  ap.audio.addEventListener("pause", savePlaybackPosition);
  ap.audio.addEventListener("seeked", savePlaybackPosition);
  window.addEventListener("pagehide", savePlaybackPosition);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", restorePlaybackSession, {once:true});
  else void restorePlaybackSession();
}

function syncPlaybackQueueControls(player) {
  const list = player.querySelector(".aplayer-list");
  const ol = list?.querySelector("ol");
  if (!list || !ol) return;
  let toolbar = list.querySelector(".playback-queue-toolbar");
  if (!toolbar) {
    toolbar = document.createElement("div");
    toolbar.className = "playback-queue-toolbar";
    toolbar.innerHTML = '<span class="playback-queue-count"></span><button type="button" class="btn-pill btn-pill-danger playback-queue-clear"><i class="fa-solid fa-trash-can" aria-hidden="true"></i> 清空清单</button>';
    toolbar.addEventListener("click", event => event.stopPropagation());
    toolbar.querySelector("button").addEventListener("click", () => { void clearPlaybackQueue(); });
    list.prepend(toolbar);
    // APlayer delegates every list click as a song switch. Intercept removals first.
    list.addEventListener("click", event => {
      const button = event.target.closest(".playback-remove-track");
      if (!button) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const row = button.closest("li");
      const index = Array.from(ol.children).indexOf(row);
      if (index >= 0) void removePlaybackQueueTrack(index);
    }, true);
  }
  const count = ap?.list?.audios?.length || 0;
  const label = toolbar.querySelector(".playback-queue-count");
  if (label.textContent !== `播放清单 · ${count} 首`) label.textContent = `播放清单 · ${count} 首`;
  toolbar.querySelector("button").disabled = !count;
  if (list.dataset.queueControlsCount === String(count) && (!count || ol.lastElementChild?.querySelector(".playback-remove-track"))) return;
  list.dataset.queueControlsCount = String(count);
  for (const row of ol.children) {
    const titleElement = row.querySelector(".aplayer-list-title");
    const authorElement = row.querySelector(".aplayer-list-author");
    if (titleElement && titleElement.title !== titleElement.textContent) {
      titleElement.title = titleElement.textContent || "";
    }
    if (authorElement && authorElement.title !== authorElement.textContent) {
      authorElement.title = authorElement.textContent || "";
    }
    if (row.querySelector(".playback-remove-track")) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "playback-remove-track";
    const name = row.querySelector(".aplayer-list-title")?.textContent || "此歌曲";
    button.title = "从播放清单移除";
    button.setAttribute("aria-label", `从播放清单移除：${name}`);
    button.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
    row.appendChild(button);
  }
}

function resetEmptyPlaybackQueue() {
  if (ap?.list?.audios?.length) return;
  currentPlayingId = null;
  window.currentPlayingId = null;
  highlightCard(null);
  syncAllPlayButtons();
  KaraokeLyrics.hide();
  clearMediaSession();
  document.title = defaultDocumentTitle || "music-dl";
}

async function savePlaybackQueueNow() {
  savePlaybackPosition();
  const songs = (ap?.list?.audios || []).map(playbackSessionSong).filter(song => song.id && song.source);
  await writePlaybackSession({version:1, songs});
}

async function clearPlaybackQueue() {
  if (!ap?.list?.audios?.length) return;
  if (!(await confirmAppAction({title:"清空播放清单", message:"确定停止播放并清空整个播放清单及已保存的进度？重启后不会恢复此清单。歌曲文件、播放历史和下载队列会保留。", confirmLabel:"清空清单", destructive:true}))) return;
  ap.list.clear();
  resetEmptyPlaybackQueue();
  syncPlayerTrackControls();
  try {
    await savePlaybackQueueNow();
    showToast("播放清单已清空", "重启后不会再恢复此清单。", "success", 3000);
  } catch (error) { reportPlaybackSessionError(error); }
}

async function removePlaybackQueueTrack(index) {
  if (!Number.isInteger(index) || index < 0 || index >= (ap?.list?.audios?.length || 0)) return;
  ap.list.remove(index);
  resetEmptyPlaybackQueue();
  syncPlayerTrackControls();
  try { await savePlaybackQueueNow(); }
  catch (error) { reportPlaybackSessionError(error); }
}


async function syncSodaCookieFromClient() {
  const button = document.getElementById("soda-cookie-from-client");
  const state = document.getElementById("soda-cookie-from-client-state");
  const input = document.getElementById("cookie-soda");
  const setState = (text, isError) => {
    if (!state) return;
    state.textContent = text;
    state.style.color = isError ? "#dc2626" : "";
  };
  if (button) button.disabled = true;
  setState("正在读取本机汽水客户端登录态...");
  try {
    const response = await fetch(API_ROOT + "/cookies/soda/from-client", {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    const payload = await response.json().catch(() => null);
    if (handleConfigAuthResponse(response, payload)) return;
    if (!response.ok) {
      throw new Error(payload?.error || "读取汽水客户端 Cookie 失败");
    }
    if (input && payload?.cookie) input.value = payload.cookie;
    const expires = payload?.expires ? `，最早到期 ${payload.expires}` : "";
    setState(`已读取 ${payload?.count || 0} 项 Cookie${expires}，并已保存。`);
  } catch (error) {
    setState(error.message || "读取失败：请确认本机已安装并登录汽水音乐客户端", true);
  } finally {
    if (button) button.disabled = false;
  }
}

async function autoPickAllCookies() {
  const button = document.getElementById("cookie-auto-pick");
  const state = document.getElementById("cookie-auto-pick-state");
  const list = document.getElementById("cookie-auto-pick-list");
  const setState = (text, isError) => {
    if (!state) return;
    state.textContent = text;
    state.style.color = isError ? "#dc2626" : "";
  };
  if (button) button.disabled = true;
  if (list) list.innerHTML = "";
  setState("正在逐个平台探测「网页端 / 本机浏览器 / 本机客户端」的 Cookie...");
  try {
    const response = await fetch(API_ROOT + "/cookies/auto", {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    const payload = await response.json().catch(() => null);
    if (handleConfigAuthResponse(response, payload)) return;
    if (!response.ok) {
      throw new Error(payload?.error || "自动择优失败");
    }
    const results = Array.isArray(payload?.results) ? payload.results : [];
    const latencyRank = (item) =>
      Number.isFinite(item?.latency_ms) && item.latency_ms >= 0 ? item.latency_ms : Number.MAX_SAFE_INTEGER;
    const ordered = results.slice().sort((a, b) => {
      const rankA = a?.reachable ? 0 : 1;
      const rankB = b?.reachable ? 0 : 1;
      if (rankA !== rankB) return rankA - rankB;
      return latencyRank(a) - latencyRank(b);
    });
    const AUTO_PICK_COLLAPSED = 3;
    let okCount = 0;
    let changedCount = 0;
    if (list) {
      list.innerHTML = "";
      const rows = [];
      ordered.forEach((item) => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;gap:8px;align-items:baseline;font-size:12px;line-height:1.9;";
        const name = document.createElement("span");
        name.style.cssText = "min-width:84px;font-weight:600;";
        name.textContent = item.name || item.source;
        const detail = document.createElement("span");
        const parts = [];
        if (item.origin_text) parts.push(item.origin_text);
        if (item.reachable && item.latency_ms >= 0) parts.push(item.latency_ms + "ms");
        if (item.count) parts.push(item.count + " 项");
        if (item.expires) parts.push("到期 " + item.expires);
        if (item.error) parts.push(item.error);
        if (item.changed) parts.push("已切换");
        detail.textContent = parts.join(" · ");
        detail.style.color = item.error ? "#dc2626" : (item.changed ? "#059669" : "");
        row.appendChild(name);
        row.appendChild(detail);
        list.appendChild(row);
        rows.push(row);
        if (item.reachable) okCount += 1;
        if (item.changed) changedCount += 1;
      });
      if (rows.length > AUTO_PICK_COLLAPSED) {
        const hiddenRows = rows.slice(AUTO_PICK_COLLAPSED);
        hiddenRows.forEach((row) => { row.style.display = "none"; });
        const total = rows.length;
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "cookie-health-toggle";
        toggle.dataset.expanded = "0";
        toggle.textContent = "展开全部 " + total + " 个平台";
        toggle.addEventListener("click", () => {
          const expand = toggle.dataset.expanded !== "1";
          toggle.dataset.expanded = expand ? "1" : "0";
          hiddenRows.forEach((row) => { row.style.display = expand ? "flex" : "none"; });
          toggle.textContent = expand ? "收起" : "展开全部 " + total + " 个平台";
        });
        list.appendChild(toggle);
      }
    }
    results.forEach((item) => {
      if (!item.changed) return;
      const input = document.getElementById("cookie-" + item.source);
      if (input && item.cookie) input.value = item.cookie;
    });
    if (changedCount > 0) {
      setState(`已完成：${okCount} 个平台探测可用，${changedCount} 个平台换成更快的 Cookie，已保存。`);
    } else if (okCount > 0) {
      setState(`已完成：${okCount} 个平台探测可用，当前使用的已是最优 Cookie。`);
    } else {
      setState("没有探测到可用 Cookie：请先在网页端登录对应平台，或登录本机客户端后重试。", true);
    }
  } catch (error) {
    setState(error.message || "自动择优失败", true);
  } finally {
    if (button) button.disabled = false;
  }
}


// 懒人模式：一次跑完 Cookie 择优、体检，并把可用搜索源按延迟接入搜索源设置。
const LAZY_SOURCE_ORDER_KEY = "goMusicDl.sourceOrder.v1";

function saveLazySourceOrder(order) {
  try {
    window.localStorage.setItem(LAZY_SOURCE_ORDER_KEY, JSON.stringify(order || []));
  } catch (_) {}
}

function applyStoredLazySourceOrder(root = document) {
  const scope = root && root.getElementById ? root : document;
  const grid = scope.getElementById ? scope.getElementById("source-grid") : null;
  if (!grid) return;
  let order = [];
  try {
    order = JSON.parse(window.localStorage.getItem(LAZY_SOURCE_ORDER_KEY) || "[]");
  } catch (_) {
    order = [];
  }
  if (!Array.isArray(order) || !order.length) return;
  const rank = new Map(order.map((source, index) => [source, index]));
  const labels = Array.from(grid.children);
  labels.sort((a, b) => {
    const va = a.querySelector(".source-checkbox")?.value || "";
    const vb = b.querySelector(".source-checkbox")?.value || "";
    const ra = rank.has(va) ? rank.get(va) : Number.MAX_SAFE_INTEGER;
    const rb = rank.has(vb) ? rank.get(vb) : Number.MAX_SAFE_INTEGER;
    return ra - rb;
  });
  labels.forEach((label) => grid.appendChild(label));
}
function applyLazyModeSources(available, unavailable) {
  const order = (Array.isArray(available) ? available : [])
    .map((item) => (item && item.source ? String(item.source) : ""))
    .filter(Boolean);
  const grid = document.getElementById("source-grid");
  const checkboxes = Array.from(document.querySelectorAll(".source-checkbox"));
  if (grid && checkboxes.length) {
    const rank = new Map(order.map((source, index) => [source, index]));
    const labels = Array.from(grid.children);
    labels.sort((a, b) => {
      const va = a.querySelector(".source-checkbox")?.value || "";
      const vb = b.querySelector(".source-checkbox")?.value || "";
      const ra = rank.has(va) ? rank.get(va) : Number.MAX_SAFE_INTEGER;
      const rb = rank.has(vb) ? rank.get(vb) : Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });
    labels.forEach((label) => grid.appendChild(label));
  }
  if (checkboxes.length) {
    const wanted = new Set(order);
    const confirmedEmpty = new Set(
      (Array.isArray(unavailable) ? unavailable : [])
        .filter((item) => item && item.source && (item.reason === "empty" || item.reason === "error"))
        .map((item) => String(item.source))
    );
    checkboxes.forEach((cb) => {
      if (cb.disabled || cb.value === "local") return;
      if (wanted.has(cb.value)) {
        cb.checked = true;
      } else if (confirmedEmpty.has(cb.value)) {
        // 只有「确实搜不出结果」才关掉，网络抖动/超时保留用户原选择。
        cb.checked = false;
      }
    });
  }
  saveLazySourceOrder(order);
  if (!window.SourceSelection) return order;
  ["song", "playlist", "album"].forEach((type) => {
    try {
      if (checkboxes.length) {
        window.SourceSelection.save(type, checkboxes, window.localStorage);
      } else if (order.length) {
        window.localStorage.setItem(window.SourceSelection.key(type), JSON.stringify(order));
      }
    } catch (_) {}
  });
  return order;
}

// 把当前真正生效的 Cookie 填回设置框，只填实测能搜的平台。
async function fillLazyModeCookies(available) {
  const sources = new Set((Array.isArray(available) ? available : []).map((item) => item.source));
  if (!sources.size) return 0;
  let cookies = null;
  try {
    const response = await fetch(API_ROOT + "/cookies", { headers: { Accept: "application/json" } });
    if (response.ok) cookies = await response.json();
  } catch (_) {
    return 0;
  }
  if (!cookies || typeof cookies !== "object") return 0;
  let filled = 0;
  sources.forEach((source) => {
    const value = cookies[source];
    const input = document.getElementById("cookie-" + source);
    if (!input || typeof value !== "string" || !value.trim()) return;
    if (input.value === value) return;
    input.value = value;
    filled += 1;
  });
  return filled;
}
// 跑完把「下载与同步」里的各平台默认音质刷新成刚识别出的最高档。
async function refreshAudioQualitySettings() {
  try {
    const response = await fetch(API_ROOT + "/settings", { headers: { Accept: "application/json" } });
    if (!response.ok) return false;
    const payload = await response.json().catch(() => null);
    if (!payload) return false;
    if (typeof applyWebSettings === "function") {
      applyWebSettings(payload);
      return true;
    }
    if (typeof applyAudioQualityRuntimeOptions === "function") {
      applyAudioQualityRuntimeOptions(payload);
    }
    return true;
  } catch (_) {
    return false;
  }
}
function rerunSearchAfterLazyMode() {
  const form = document.getElementById("search-form");
  const keyword = document.getElementById("search-keyword");
  if (!form || !keyword || !keyword.value.trim()) return false;
  if (typeof form.requestSubmit === "function") form.requestSubmit();
  else form.submit();
  return true;
}

let startupLazyModeDone = false;

function scheduleStartupLazyMode() {
  if (startupLazyModeDone) return;
  startupLazyModeDone = true;
  const kick = () => {
    window.setTimeout(() => { void runLazyMode({ auto: true }); }, 500);
  };
  if (document.readyState === "complete") kick();
  else window.addEventListener("load", kick, { once: true });
}

// scheduleSlowSourceRefresh 首屏先把快源交出来，几秒后再静默补上后台测通的慢源。
let slowSourceRefreshTimer = null;
function scheduleSlowSourceRefresh() {
  if (slowSourceRefreshTimer) clearTimeout(slowSourceRefreshTimer);
  slowSourceRefreshTimer = setTimeout(async () => {
    slowSourceRefreshTimer = null;
    try {
      const resp = await fetch(API_ROOT + "/lazy_mode", {
        method: "POST",
        headers: { Accept: "application/json" },
      });
      const data = await resp.json().catch(() => null);
      if (!data || !Array.isArray(data.available)) return;
      data.available.forEach((item) => {
        const input = document.getElementById("cookie-" + item.source);
        if (input) input.dataset.lazyReady = "1";
      });
      applyLazyModeSources(data.available, Array.isArray(data.unavailable) ? data.unavailable : []);
      const state = document.getElementById("lazy-mode-state");
      if (state) {
        state.textContent = `慢速源已补测完成：现在共 ${data.available.length} 个可用源，已按速度排好。`;
      }
    } catch (_) {}
  }, 6000);
}
async function runLazyMode(options) {
  const auto = !!(options && options.auto);
  const button = document.getElementById("lazy-mode-btn");
  const state = document.getElementById("lazy-mode-state");
  if (button && button.dataset.busy === "1") return;
  const originalHTML = button ? button.innerHTML : "";
  const setState = (text, isError) => {
    if (!state) return;
    state.style.display = text ? "block" : "none";
    state.textContent = text || "";
    state.style.color = isError ? "#dc2626" : "";
  };
  if (button) {
    button.dataset.busy = "1";
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> 正在检测...';
  }
  setState(auto
    ? "启动自动检测：正在挑选最快的 Cookie，并联网实测各平台，约需几秒..."
    : "正在挑选最快的 Cookie，并联网逐个平台实测搜索，通常十几秒...");
  try {
    const response = await fetch(API_ROOT + "/lazy_mode", {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    const payload = await response.json().catch(() => null);
    if (handleConfigAuthResponse(response, payload)) return;
    if (!response.ok) {
      throw new Error(payload?.error || "懒人模式检测失败");
    }
    const available = Array.isArray(payload?.available) ? payload.available : [];
    const updated = Array.isArray(payload?.updated) ? payload.updated : [];
    available.forEach((item) => {
      const input = document.getElementById("cookie-" + item.source);
      if (input) input.dataset.lazyReady = "1";
    });
    const unavailable = Array.isArray(payload?.unavailable) ? payload.unavailable : [];
    const applied = applyLazyModeSources(available, unavailable);
    const names = available.map((item) => item.name || item.source);
    if (!applied.length) {
      setState("没有探测到可用平台：先在网页端登录，或登录本机客户端后再试。", true);
      return;
    }
    const latencyText = available
      .slice(0, 5)
      .map((item) => `${item.name || item.source} ${item.latency_ms}ms`)
      .join("、");
    const moreText = available.length > 5 ? ` 等 ${available.length} 个` : "";
    const probed = Number(payload?.probed) || applied.length + unavailable.length;
    const filled = await fillLazyModeCookies(available);
    const costText = payload?.elapsed_ms ? `耗时 ${(payload.elapsed_ms / 1000).toFixed(1)} 秒` : "";
    let text = `已联网实测 ${probed} 个平台${costText ? `（${costText}）` : ""}，接入 ${applied.length} 个可用源：${latencyText}${moreText}；搜索源已按速度排好并勾选。`;
    if (filled > 0) text += ` ${filled} 个平台的 Cookie 已自动填入。`;
    const syncedQuality = Array.isArray(payload?.quality_sync) ? payload.quality_sync.length : 0;
    const qualityTotal = Number(payload?.quality_total) || 0;
    const samples = available
      .filter((item) => item.quality_label)
      .slice(0, 3)
      .map((item) => `${item.name || item.source} ${item.quality_label}`)
      .join("、");
    if (syncedQuality > 0) {
      text += ` ${syncedQuality} 个平台的最高音质已同步到「下载与同步」${samples ? `（${samples}）` : ""}。`;
    } else if (qualityTotal > 0) {
      text += ` ${qualityTotal} 个平台的音质已是最高可用档位${samples ? `（${samples}）` : ""}，可在「下载与同步」查看。`;
    }
    if (syncedQuality > 0 || qualityTotal > 0) await refreshAudioQualitySettings();
    const emptySources = unavailable.filter((item) => item && (item.reason === "empty" || item.reason === "error"));
    const shakySources = unavailable.filter((item) => item && item.reason !== "empty" && item.reason !== "error");
    if (emptySources.length) {
      text += ` 另有 ${emptySources.length} 个平台确实搜不出结果，已自动关闭。`;
    }
    if (shakySources.length) {
      text += ` ${shakySources.length} 个平台这次没测通（网络抖动），先保留原选择，稍后再点一次即可。`;
    }
    if (updated.length) text += ` 其中 ${updated.length} 个换成了更快的 Cookie。`;
    const localServices = Array.isArray(payload?.local_services) ? payload.local_services : [];
    const readyServices = localServices.filter((svc) => svc && svc.running);
    if (readyServices.length) {
      text += ` 本机服务已自动拉起：${readyServices.map((svc) => svc.name).join("、")}。`;
    } else if (payload?.netease_unlock?.available) {
      text += " 本机网易云解锁服务已就绪：会员和无版权曲目会自动改走它取流。";
    }
    if (localServices.length) {
      localServices.forEach((svc) => {
        const addr = svc.addr || "127.0.0.1";
        paintLocalServiceStatus(
          svc.key,
          svc.running ? `● 运行中 · ${addr}` : "○ 未运行",
          Boolean(svc.running),
        );
      });
    } else {
      refreshLocalServiceStatuses();
    }
    if (localServices.some((svc) => svc && !svc.running)) {
      setTimeout(() => {
        try { refreshLocalServiceStatuses(); } catch (_) {}
      }, 2500);
    }
    setState(text);
    if (Number(payload?.slow_pending) > 0) scheduleSlowSourceRefresh();
    showToast("懒人模式", `已启用 ${names.length} 个可用源，可以直接搜索了。`, "success");
    if (refreshCookieHealth) {
      try { refreshCookieHealth(true); } catch (_) {}
    }
    if (!rerunSearchAfterLazyMode()) {
      setState(text + " 在搜索页发起搜索即用新源。");
    }
  } catch (error) {
    setState(error?.message || "懒人模式检测失败", true);
  } finally {
    if (button) {
      button.disabled = false;
      button.innerHTML = originalHTML;
      button.dataset.busy = "0";
    }
  }
}
function formatUpdateCheckedAt(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const two = (n) => String(n).padStart(2, "0");
  return `${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

function applyUpdateStatusCard(info, extraLabel) {
  const el = document.getElementById("setting-update-status-text");
  if (!el || !info) return;
  applyAboutVersionLabel(info);
  const current = info.current_version || "-";
  const latest = info.latest_version || "-";
  const checkedAt = formatUpdateCheckedAt(info.checked_at);
  if (info.update_available) {
    el.textContent = `当前 v${current}，仓库最新 v${latest}，有新版本可更新${checkedAt ? `（检查于 ${checkedAt}）` : ""}${extraLabel || ""}`;
    el.style.color = "#059669";
  } else if (latest === "-") {
    el.textContent = info.error ? `暂时无法读取仓库版本：${info.error}` : "正在读取版本信息…";
    el.style.color = "#dc2626";
  } else {
    el.textContent = `当前 v${current}，已是最新版本${checkedAt ? `（检查于 ${checkedAt}）` : ""}${extraLabel || ""}`;
    el.style.color = "";
  }
}

function applyAboutVersionLabel(info) {
  const label = document.getElementById("setting-update-version");
  if (!label) return;
  const current = String((info && info.current_version) || "").trim();
  label.textContent = current
    ? `TvT Music v${current}`
    : "TvT Music";
}

function syncAutoCheckUpdateControl() {
  const toggle = document.getElementById("setting-auto-check-update");
  if (toggle) toggle.checked = webSettings.autoCheckUpdate !== false;
}

function bindAutoCheckUpdateEvent() {
  const toggle = document.getElementById("setting-auto-check-update");
  if (!toggle || toggle.dataset.bound === "1") {
    syncAutoCheckUpdateControl();
    return;
  }
  toggle.dataset.bound = "1";
  toggle.addEventListener("change", () => {
    webSettings = normalizeWebSettings({
      ...webSettings,
      autoCheckUpdate: !!toggle.checked,
    });
    if (typeof scheduleSettingsAutoSave === "function") {
      scheduleSettingsAutoSave(true);
    }
    if (toggle.checked && typeof maybeAutoCheckUpdate === "function") {
      void maybeAutoCheckUpdate();
    }
  });
  syncAutoCheckUpdateControl();
}

async function openDataFolder() {
  const state = document.getElementById("system-diagnostics-copy-state");
  try {
    const response = await fetch(`${API_ROOT}/system/open_data_dir`, {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error((payload && payload.error) || "打开目录失败");
    if (state) state.textContent = `已打开：${payload?.path || "数据目录"}`;
  } catch (error) {
    if (state) state.textContent = error.message || "打开目录失败";
  }
}

function buildDiagnosticsText() {
  const info = [
    `TvT Music v${document.getElementById("setting-update-version")?.textContent?.replace(/^.*v/, "") || "-"}`,
    `版本状态：${document.getElementById("setting-update-status-text")?.textContent?.trim() || "-"}`,
    `系统：${navigator.platform || "-"} / ${navigator.userAgent || "-"}`,
    `页面：${location.href}`,
    `时间：${new Date().toLocaleString()}`,
  ];
  const list = document.getElementById("system-selfcheck-list");
  const rows = list ? Array.from(list.querySelectorAll(".selfcheck-row")) : [];
  if (rows.length) {
    info.push("自检结果：");
    for (const row of rows) info.push(`  - ${(row.textContent || "").trim()}`);
  }
  return info.join("\n");
}

async function copyDiagnosticsInfo() {
  const state = document.getElementById("system-diagnostics-copy-state");
  const text = buildDiagnosticsText();
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    if (state) state.textContent = "诊断信息已复制，可直接粘贴反馈。";
  } catch (error) {
    if (state) state.textContent = error.message || "复制失败";
  }
}

async function initUpdateStatusCard() {
  const info = await fetchCachedUpdate();
  applyAboutVersionLabel(info);
  if (!info) {
    const el = document.getElementById("setting-update-status-text");
    if (el) el.textContent = "正在读取仓库版本信息…";
    return;
  }
  applyUpdateStatusCard(info);
}

async function refreshAppUpdate() {
  const button = document.getElementById("setting-update-refresh");
  const el = document.getElementById("setting-update-status-text");
  if (button) button.disabled = true;
  if (el) {
    el.textContent = "正在向仓库查询最新版本…";
    el.style.color = "";
  }
  try {
    const response = await fetch(`${API_ROOT}/app_update/refresh`, {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || payload.error) {
      throw new Error((payload && payload.error) || "检查最新版本失败");
    }
    applyUpdateStatusCard(payload, "，刚刚刷新");
    try { localStorage.setItem("musicdl:update_checked_at", String(Date.now())); } catch (_) {}
    if (payload.update_available) {
      showUpdateBanner(payload);
    }
  } catch (error) {
    if (el) {
      el.textContent = error.message || "检查最新版本失败";
      el.style.color = "#dc2626";
    }
  } finally {
    if (button) button.disabled = false;
  }
}

// ==========================================
// 使用说明弹窗
// ==========================================
const USAGE_GUIDE_SEEN_KEY = "musicdl:usage_guide_seen";
const USAGE_GUIDE_AUTO_KEY = "musicdl:usage_guide_auto";
const USAGE_GUIDE_REVISION = "2";

function usageGuideAutoEnabled() {
  try { return localStorage.getItem(USAGE_GUIDE_AUTO_KEY) === "1"; } catch (_) { return false; }
}

function usageGuideSeenRevision() {
  try { return localStorage.getItem(USAGE_GUIDE_SEEN_KEY) || ""; } catch (_) { return ""; }
}

async function syncUsageGuideVersion() {
  const el = document.getElementById("usageGuideVersion");
  if (!el || el.dataset.filled === "1") return;
  const cached = await fetchCachedUpdate();
  if (cached && cached.current_version) {
    el.textContent = `v${cached.current_version}`;
    el.dataset.filled = "1";
  }
}

function openUsageGuide() {
  const modal = document.getElementById("usageGuideModal");
  if (!modal) return;
  const body = document.getElementById("usageGuideBody");
  if (body) body.scrollTop = 0;
  const full = document.getElementById("usageGuideFull");
  if (full) full.hidden = true;
  const fullBtn = document.getElementById("usageGuideFullBtn");
  if (fullBtn) fullBtn.textContent = "查看完整说明";
  const box = document.getElementById("usageGuideDontShow");
  if (box) box.checked = !usageGuideAutoEnabled();
  modal.style.display = "flex";
  void syncUsageGuideVersion();
}

function toggleUsageGuideFull() {
  const full = document.getElementById("usageGuideFull");
  const btn = document.getElementById("usageGuideFullBtn");
  if (!full) return;
  const show = full.hidden;
  full.hidden = !show;
  if (btn) btn.textContent = show ? "收起完整说明" : "查看完整说明";
  if (show && full.scrollIntoView) {
    full.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}

function closeUsageGuide() {
  const modal = document.getElementById("usageGuideModal");
  if (!modal) return;
  const box = document.getElementById("usageGuideDontShow");
  try {
    localStorage.setItem(USAGE_GUIDE_SEEN_KEY, USAGE_GUIDE_REVISION);
    localStorage.setItem(USAGE_GUIDE_AUTO_KEY, box && !box.checked ? "1" : "0");
  } catch (_) {}
  modal.style.display = "none";
}

function initUsageGuide() {
  const seen = usageGuideSeenRevision();
  if (seen === USAGE_GUIDE_REVISION && !usageGuideAutoEnabled()) return;
  openUsageGuide();
}
// ==========================================
// 启动自检与诊断包
// ==========================================
const SELFCHECK_STATUS_TEXT = { ok: "正常", warn: "注意", fail: "异常" };

async function runSelfCheck() {
  const list = document.getElementById("system-selfcheck-list");
  const status = document.getElementById("system-selfcheck-status");
  const button = document.getElementById("system-selfcheck-run");
  if (button) button.disabled = true;
  if (status) status.textContent = "正在检查…";
  try {
    const response = await fetch(`${API_ROOT}/system/selfcheck`, { headers: { Accept: "application/json" } });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw new Error((data && data.error) || "自检失败");
    renderSelfCheck(data);
  } catch (error) {
    if (list) list.replaceChildren();
    if (status) status.textContent = `自检失败：${error.message || error}`;
  } finally {
    if (button) button.disabled = false;
  }
}

function renderSelfCheck(payload) {
  const list = document.getElementById("system-selfcheck-list");
  const status = document.getElementById("system-selfcheck-status");
  const items = Array.isArray(payload?.items) ? payload.items : [];
  if (list) {
    list.replaceChildren();
    for (const item of items) {
      const row = document.createElement("div");
      row.className = `selfcheck-row is-${item.status || "warn"}`;
      const dot = document.createElement("span");
      dot.className = "selfcheck-dot";
      const title = document.createElement("strong");
      title.textContent = item.title || item.key || "";
      const state = document.createElement("em");
      state.textContent = SELFCHECK_STATUS_TEXT[item.status] || "";
      const detail = document.createElement("span");
      detail.className = "selfcheck-detail";
      detail.textContent = item.detail || "";
      row.append(dot, title, state, detail);
      list.appendChild(row);
    }
  }
  if (status) {
    const bad = items.filter(item => item.status === "fail").length;
    const warn = items.filter(item => item.status === "warn").length;
    status.textContent = bad
      ? `${bad} 项异常、${warn} 项需注意（${formatUpdateCheckedAt(payload.checked_at)}）`
      : warn
        ? `全部可用，${warn} 项建议处理（${formatUpdateCheckedAt(payload.checked_at)}）`
        : `全部正常（${formatUpdateCheckedAt(payload.checked_at)}）`;
  }
}

function exportDiagnostics() {
  window.location.href = `${API_ROOT}/system/diagnostics`;
}
// ==========================================
// Cookie 体检（读取 /cookies/health）
// ==========================================
const COOKIE_HEALTH_STATE = {
  ok: { text: "可用", cls: "is-ok" },
  login_missing: { text: "未登录", cls: "is-warn" },
  unreachable: { text: "不可达", cls: "is-fail" },
  empty: { text: "未配置", cls: "is-muted" },
};

let cookieHealthLoading = false;

async function loadCookieHealth(force) {
  if (cookieHealthLoading) return;
  const list = document.getElementById("cookie-health-list");
  if (!list) return;
  cookieHealthLoading = true;
  const button = document.querySelector(".cookie-health-refresh");
  if (button) button.disabled = true;
  try {
    const url = `${API_ROOT}/cookies/health${force ? "?force=1" : ""}`;
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw new Error((data && data.error) || "体检失败");
    renderCookieHealth(data);
  } catch (error) {
    list.replaceChildren();
    const tip = document.createElement("p");
    tip.className = "cookie-health-empty";
    tip.textContent = `体检失败：${error.message || error}`;
    list.appendChild(tip);
  } finally {
    cookieHealthLoading = false;
    if (button) button.disabled = false;
  }
}

let lastCookieHealthPayload = null;
const COOKIE_HEALTH_COLLAPSED = 3;

function renderCookieHealth(payload, expanded) {
  const list = document.getElementById("cookie-health-list");
  if (!list) return;
  if (payload) lastCookieHealthPayload = payload;
  const data = payload || lastCookieHealthPayload || {};
  const items = Array.isArray(data.items) ? data.items : [];
  const isExpanded =
    expanded === undefined ? list.dataset.expanded === "1" : !!expanded;
  list.replaceChildren();
  if (!items.length) {
    list.dataset.expanded = "0";
    const tip = document.createElement("p");
    tip.className = "cookie-health-empty";
    tip.textContent = "还没有体检数据，点「重新体检」实测一次各平台延迟。";
    list.appendChild(tip);
    return;
  }
  list.dataset.expanded = isExpanded ? "1" : "0";
  // 自动排列：可用优先，同状态按延迟从低到高；未配置排在最后
  const stateRank = (item) =>
    ({ ok: 0, login_missing: 1, unreachable: 2, empty: 3 }[item.state] ?? 4);
  const latencyOf = (item) =>
    Number.isFinite(Number(item.latency_ms)) && item.latency_ms > 0
      ? Number(item.latency_ms)
      : Number.MAX_SAFE_INTEGER;
  const ordered = items
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        stateRank(a.item) - stateRank(b.item) ||
        latencyOf(a.item) - latencyOf(b.item) ||
        a.index - b.index,
    )
    .map((entry) => entry.item);
  const shown = isExpanded ? ordered : ordered.slice(0, COOKIE_HEALTH_COLLAPSED);
  for (const item of shown) {
    const meta = COOKIE_HEALTH_STATE[item.state] || {
      text: "未知",
      cls: "is-muted",
    };
    const row = document.createElement("div");
    row.className = `cookie-health-row ${meta.cls}`;

    const dot = document.createElement("span");
    dot.className = "selfcheck-dot";

    const name = document.createElement("strong");
    name.textContent = item.name || item.source || "";

    const state = document.createElement("em");
    state.textContent = meta.text;

    const latency = document.createElement("span");
    latency.className = "cookie-health-meta";
    latency.textContent =
      item.reachable && item.latency_ms ? `${item.latency_ms} ms` : "";

    const detail = document.createElement("span");
    detail.className = "cookie-health-detail";
    const detailText = String(item.message || "").trim();
    detail.textContent = detailText && detailText !== meta.text ? detailText : "";

    row.append(dot, name, state, latency);
    if (detail.textContent) row.append(detail);
    list.appendChild(row);
  }
  if (items.length > COOKIE_HEALTH_COLLAPSED) {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "cookie-health-toggle";
    toggle.textContent = isExpanded
      ? "收起"
      : `展开全部 ${items.length} 个平台`;
    toggle.addEventListener("click", () => {
      renderCookieHealth(null, !isExpanded);
    });
    list.appendChild(toggle);
  }
  const counts = data?.counts || {};
  const summary = document.createElement("p");
  summary.className = "cookie-health-empty";
  summary.style.marginTop = "8px";
  summary.textContent = `共 ${counts.total || items.length} 个平台：可用 ${counts.ok || 0}，未登录 ${counts.login_missing || 0}，不可达 ${counts.unreachable || 0}，未配置 ${counts.empty || 0}。`;
  list.appendChild(summary);
}
function refreshCookieHealth() {
  loadCookieHealth(true);
}

// ==========================================
// 启动自检（进入设置常规页时自动跑一次）
// ==========================================
let startupSelfCheckStarted = false;

function ensureStartupSelfCheck() {
  if (startupSelfCheckStarted) return;
  if (!document.getElementById("system-selfcheck-list")) return;
  startupSelfCheckStarted = true;
  runSelfCheck();
}
// ==========================================
// 播放增强：均衡器 / 歌词偏移 / 无缝播放
// ==========================================
const PLAYER_FX_KEY = "sodaPlayerFx";
const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const EQ_PRESETS = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  pop: [1, 2, 3, 2, 0, -1, 1, 2, 3, 2],
  rock: [4, 3, 1, -1, -2, 0, 2, 3, 4, 4],
  vocal: [-2, -1, 1, 3, 4, 4, 2, 0, -1, -2],
  bass: [6, 5, 4, 2, 0, -1, -1, 0, 0, 0],
};

function defaultPlayerFx() {
  return { eqEnabled: false, eqPreset: "flat", bands: EQ_PRESETS.flat.slice(), lyricOffset: 0, gapless: true };
}

let playerFx = defaultPlayerFx();
try {
  const stored = JSON.parse(localStorage.getItem(PLAYER_FX_KEY) || "{}");
  playerFx = { ...playerFx, ...(stored && typeof stored === "object" ? stored : {}) };
  if (!Array.isArray(playerFx.bands) || playerFx.bands.length !== EQ_FREQS.length) {
    playerFx.bands = (EQ_PRESETS[playerFx.eqPreset] || EQ_PRESETS.flat).slice();
  }
} catch (_) {}

function savePlayerFx() {
  try {
    localStorage.setItem(PLAYER_FX_KEY, JSON.stringify(playerFx));
  } catch (_) {}
}

let eqGraph = null;

function buildEqFilters(ctx) {
  return EQ_FREQS.map((freq, index) => {
    const filter = ctx.createBiquadFilter();
    filter.type = index === 0 ? "lowshelf" : index === EQ_FREQS.length - 1 ? "highshelf" : "peaking";
    filter.frequency.value = freq;
    filter.Q.value = 1.0;
    filter.gain.value = 0;
    return filter;
  });
}

function chainEqFilters(filters) {
  filters.forEach((filter, index) => {
    if (filters[index + 1]) filter.connect(filters[index + 1]);
  });
  return filters[filters.length - 1];
}

// 均衡器图：优先复用可视化模块已经建立的 audio 链路（同一个 audio 元素只能有一个 MediaElementSource），
// 把 10 段滤波器插到 source 与 analyser 之间；没有既有链路时再自建。
function ensureEqGraph() {
  if (eqGraph) return eqGraph;
  if (!ap || !ap.audio) return null;
  const vg = window.VideoGen;
  try {
    if (vg && typeof vg.prepareAudioRouting === "function" && !vg.sourceNode) {
      vg.prepareAudioRouting();
    }
    if (vg && vg.audioCtx && vg.sourceNode && vg.analyser) {
      const ctx = vg.audioCtx;
      const filters = buildEqFilters(ctx);
      try {
        vg.sourceNode.disconnect();
      } catch (_) {}
      vg.sourceNode.connect(filters[0]);
      const tail = chainEqFilters(filters);
      tail.connect(vg.analyser);
      eqGraph = { ctx, source: vg.sourceNode, filters, tail };
      window.__sodaEqGraph = eqGraph;
      return eqGraph;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx();
    const source = ctx.createMediaElementSource(ap.audio);
    const filters = buildEqFilters(ctx);
    source.connect(filters[0]);
    const tail = chainEqFilters(filters);
    tail.connect(ctx.destination);
    eqGraph = { ctx, source, filters, tail };
    window.__sodaEqGraph = eqGraph;
  } catch (error) {
    eqGraph = null;
  }
  return eqGraph;
}

function applyPlayerEq() {
  // 关闭时不建立音频图，避免把播放链路挂到未激活的 AudioContext 上导致没声音。
  if (!playerFx.eqEnabled) {
    if (eqGraph) {
      eqGraph.filters.forEach((filter) => {
        filter.gain.value = 0;
      });
    }
    return;
  }
  const graph = ensureEqGraph();
  if (!graph) return;
  if (graph.ctx.state === "suspended") graph.ctx.resume().catch(() => {});
  if (!window.__sodaEqResumeHooked) {
    window.__sodaEqResumeHooked = true;
    // 浏览器要求用户交互后才能激活音频上下文，任何一次点击/按键都顺手恢复。
    const resume = () => {
      const g = window.__sodaEqGraph;
      if (g && g.ctx.state === "suspended") g.ctx.resume().catch(() => {});
    };
    document.addEventListener("pointerdown", resume, true);
    document.addEventListener("keydown", resume, true);
  }
  const bands = playerFx.bands;
  graph.filters.forEach((filter, index) => {
    filter.gain.value = Number(bands[index] || 0);
  });
  eqGraphError = false;
}

let eqGraphError = false;

function renderEqBands() {
  const host = document.getElementById("fx-eq-bands");
  if (!host || host.dataset.built === "1") return;
  host.dataset.built = "1";
  host.replaceChildren();
  EQ_FREQS.forEach((freq, index) => {
    const cell = document.createElement("label");
    cell.className = "fx-eq-band";
    const value = document.createElement("span");
    value.className = "fx-eq-value";
    value.textContent = `${Number(playerFx.bands[index] || 0) > 0 ? "+" : ""}${Number(playerFx.bands[index] || 0)}`;
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "-12";
    slider.max = "12";
    slider.step = "1";
    slider.value = String(Number(playerFx.bands[index] || 0));
    slider.dataset.band = String(index);
    slider.addEventListener("input", () => {
      playerFx.bands[index] = Number(slider.value);
      playerFx.eqPreset = "custom";
      const preset = document.getElementById("fx-eq-preset");
      if (preset) preset.value = "custom";
      value.textContent = `${Number(slider.value) > 0 ? "+" : ""}${slider.value}`;
      savePlayerFx();
      applyPlayerEq();
    });
    const label = document.createElement("em");
    label.textContent = freq >= 1000 ? `${freq / 1000}k` : String(freq);
    cell.append(value, slider, label);
    host.appendChild(cell);
  });
}

function syncPlayerFxControls() {
  const enabled = document.getElementById("fx-eq-enabled");
  if (enabled) enabled.checked = !!playerFx.eqEnabled;
  const preset = document.getElementById("fx-eq-preset");
  if (preset) preset.value = playerFx.eqPreset || "flat";
  const offset = document.getElementById("fx-lyric-offset");
  if (offset) offset.value = String(playerFx.lyricOffset || 0);
  const gapless = document.getElementById("fx-gapless");
  if (gapless) gapless.checked = !!playerFx.gapless;
  renderEqBands();
  applyPlayerEq();
}

function bindPlayerFxControls() {
  const enabled = document.getElementById("fx-eq-enabled");
  if (enabled && enabled.dataset.bound !== "1") {
    enabled.dataset.bound = "1";
    enabled.addEventListener("change", () => {
      playerFx.eqEnabled = enabled.checked;
      savePlayerFx();
      applyPlayerEq();
    });
  }
  const preset = document.getElementById("fx-eq-preset");
  if (preset && preset.dataset.bound !== "1") {
    preset.dataset.bound = "1";
    preset.addEventListener("change", () => {
      playerFx.eqPreset = preset.value;
      if (EQ_PRESETS[preset.value]) {
        playerFx.bands = EQ_PRESETS[preset.value].slice();
        const host = document.getElementById("fx-eq-bands");
        if (host) host.dataset.built = "0";
        renderEqBands();
        const host2 = document.getElementById("fx-eq-bands");
        if (host2) {
          host2.querySelectorAll("input[data-band]").forEach((slider, index) => {
            slider.value = String(playerFx.bands[index] || 0);
            const label = slider.parentElement?.querySelector(".fx-eq-value");
            if (label) label.textContent = `${Number(slider.value) > 0 ? "+" : ""}${slider.value}`;
          });
        }
      }
      savePlayerFx();
      applyPlayerEq();
    });
  }
  const reset = document.getElementById("fx-eq-reset");
  if (reset && reset.dataset.bound !== "1") {
    reset.dataset.bound = "1";
    reset.addEventListener("click", () => {
      playerFx.bands = EQ_PRESETS.flat.slice();
      playerFx.eqPreset = "flat";
      savePlayerFx();
      const host = document.getElementById("fx-eq-bands");
      if (host) host.dataset.built = "0";
      renderEqBands();
      syncPlayerFxControls();
    });
  }
  const offset = document.getElementById("fx-lyric-offset");
  if (offset && offset.dataset.bound !== "1") {
    offset.dataset.bound = "1";
    const commit = () => {
      const value = Math.max(-10000, Math.min(10000, Number(offset.value) || 0));
      playerFx.lyricOffset = value;
      savePlayerFx();
    };
    offset.addEventListener("change", commit);
    offset.addEventListener("input", commit);
  }
  const gapless = document.getElementById("fx-gapless");
  if (gapless && gapless.dataset.bound !== "1") {
    gapless.dataset.bound = "1";
    gapless.addEventListener("change", () => {
      playerFx.gapless = gapless.checked;
      savePlayerFx();
    });
  }
  syncPlayerFxControls();
}

// 歌词偏移：按「每个新歌词数组只加一次增量」的方式打补丁，切歌后自动重新对齐。
const lyricOffsetApplied = new WeakMap();

function applyLyricOffsetPatch() {
  const lines = ap?.lrc?.lrc;
  if (!Array.isArray(lines) || !lines.length) return;
  const target = Number(playerFx.lyricOffset || 0) / 1000;
  const applied = lyricOffsetApplied.get(lines) || 0;
  const delta = target - applied;
  if (!delta) return;
  lines.forEach((line) => {
    line.time = Number(line.time || 0) + delta;
  });
  lyricOffsetApplied.set(lines, target);
  if (typeof ap?.lrc?.update === "function") {
    try {
      ap.lrc.update();
    } catch (_) {}
  }
}

// 无缝播放：提前把下一首缓存到本地，切歌时几乎不用再起缓冲。
let gaplessPreload = null;
let gaplessPreloadURL = "";

function preloadNextTrack() {
  if (!playerFx.gapless || !ap?.list || !Array.isArray(ap.list.audios)) return;
  const list = ap.list.audios;
  if (list.length < 2) return;
  const next = list[(ap.list.index + 1) % list.length];
  const url = String(next?.url || "").trim();
  if (!url || url === gaplessPreloadURL) return;
  gaplessPreloadURL = url;
  try {
    gaplessPreload = new Audio();
    gaplessPreload.preload = "auto";
    gaplessPreload.src = url;
  } catch (_) {}
}

let playerFxBound = false;

function bindPlayerFx() {
  if (playerFxBound || !ap || !ap.audio) return;
  playerFxBound = true;
  ap.audio.addEventListener("play", () => {
    applyPlayerEq();
    applyLyricOffsetPatch();
    preloadNextTrack();
  });
  ap.audio.addEventListener("ended", () => {
    preloadNextTrack();
  });
  if (typeof ap.on === "function") {
    ap.on("listswitch", () => {
      window.setTimeout(() => {
        applyPlayerEq();
        preloadNextTrack();
      }, 260);
      window.setTimeout(applyLyricOffsetPatch, 600);
    });
  }
  applyPlayerEq();
  preloadNextTrack();
}

window.setInterval(() => {
  bindPlayerFx();
  // 均衡器控件与播放器解耦，这里单独确保只绑定一次。
  if (typeof bindPlayerFxControls === "function") bindPlayerFxControls();
  applyLyricOffsetPatch();
}, 500);

window.setInterval(() => {
  if (!playerFx.eqEnabled) return;
  const graph = eqGraph;
  if (graph && graph.ctx.state === "suspended") {
    graph.ctx.resume().catch(() => {});
  }
}, 3000);
// ==========================================
// 内置登录窗口
// ==========================================
let cookieLoginPollTimer = null;

async function openCookieLogin(source) {
  try {
    const response = await fetch(`${API_ROOT}/cookies/login_window`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ source }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error((data && data.error) || "打开登录窗口失败");
    }
    showToast(
      "已打开登录窗口",
      "在弹出的窗口里完成登录，然后关掉窗口，Cookie 会自动填好",
      "success",
    );
    pollCookieLogin(source);
  } catch (error) {
    showToast("无法打开内置登录窗口", error.message || String(error), "error");
  }
}

// 本机服务（UNM 解锁 / 多平台源服务）的状态与启停。
const LOCAL_SERVICE_LABELS = {
  unm: "网易云 UNM 解锁服务",
  src: "本机源服务",
};

function localServiceLabel(key) {
  return LOCAL_SERVICE_LABELS[key] || "本机服务";
}

function paintLocalServiceStatus(key, text, online) {
  document.querySelectorAll('[data-svc-status="' + key + '"]').forEach((el) => {
    el.textContent = text;
    el.classList.toggle("is-online", Boolean(online));
    el.classList.toggle("is-offline", !online);
  });
}

// refreshLocalServiceStatuses 拉取所有本机服务状态并刷新面板文案。
async function refreshLocalServiceStatuses() {
  try {
    const response = await fetch(`${API_ROOT}/svc_status`, {
      headers: { Accept: "application/json" },
    });
    const data = await response.json().catch(() => null);
    const services = (data && data.services) || [];
    services.forEach((svc) => {
      const addr = svc.addr || "127.0.0.1";
      paintLocalServiceStatus(
        svc.key,
        svc.running ? `● 运行中 · ${addr}` : "○ 未运行",
        Boolean(svc.running),
      );
    });
    return services;
  } catch (_) {
    document.querySelectorAll(".unm-service-status").forEach((el) => {
      el.textContent = "○ 状态未知";
      el.classList.remove("is-online");
      el.classList.add("is-offline");
    });
    return [];
  }
}

// startLocalService 拉起指定本机服务。
async function startLocalService(key) {
  const name = localServiceLabel(key);
  paintLocalServiceStatus(key, "启动中…", false);
  try {
    const response = await fetch(
      `${API_ROOT}/svc_start?key=${encodeURIComponent(key)}`,
      { method: "POST", headers: { Accept: "application/json" } },
    );
    const data = await response.json().catch(() => null);
    const running = Boolean(
      data && (data.available || (data.service && data.service.running)),
    );
    await refreshLocalServiceStatuses();
    if (running) {
      showToast(name, "已就绪，相关平台会自动改走它取流", "success");
    } else {
      showToast(name, "没能启动，确认已安装 Node 且目录文件齐全", "error");
    }
    return running;
  } catch (error) {
    paintLocalServiceStatus(key, "○ 启动失败", false);
    showToast(name, error.message || String(error), "error");
    return false;
  }
}

// stopLocalService 暂停指定本机服务。
async function stopLocalService(key) {
  const name = localServiceLabel(key);
  paintLocalServiceStatus(key, "暂停中…", false);
  try {
    const response = await fetch(
      `${API_ROOT}/svc_stop?key=${encodeURIComponent(key)}`,
      { method: "POST", headers: { Accept: "application/json" } },
    );
    const data = await response.json().catch(() => null);
    const stopped = Boolean(data && (data.stopped || (data.service && !data.service.running)));
    await refreshLocalServiceStatuses();
    if (stopped) {
      showToast(name, "已暂停，相关平台恢复走官方接口", "info", 2500);
    } else {
      showToast(name, "没找到在跑的进程，可能已经停了", "info", 2500);
    }
    return stopped;
  } catch (error) {
    paintLocalServiceStatus(key, "○ 暂停失败", false);
    showToast(name, error.message || String(error), "error");
    return false;
  }
}

function refreshUnmStatus() {
  return refreshLocalServiceStatuses();
}

function startUnmService() {
  return startLocalService("unm");
}
// clearCookieInput 清空某个平台的 Cookie 输入框，并把清空结果同步到配置。
async function clearCookieInput(source) {
  const input = document.getElementById("cookie-" + source);
  if (!input) return;
  if (!String(input.value || "").trim()) {
    input.value = "";
    input.dataset.savedCookie = "";
    showToast("已经是空的", "这一栏没有可清空的 Cookie", "info", 2000);
    return;
  }
  input.value = "";
  setSettingsAutosaveStatus("正在保存…", "saving");
  try {
    const payload = {};
    payload[source] = "";
    const response = await fetch(`${API_ROOT}/cookies`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
    });
    if (handleConfigAuthResponse(response)) return;
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new Error((data && data.error) || "清空失败，请稍后重试");
    }
    input.dataset.savedCookie = "";
    settingsAutoSaveSignature = settingsFormSignature();
    setSettingsAutosaveStatus("已保存", "saved");
    if (typeof refreshCookieHealth === "function") refreshCookieHealth();
    showToast("已清空", "该平台的 Cookie 已删除", "success", 2500);
  } catch (error) {
    input.value = input.dataset.savedCookie || "";
    setSettingsAutosaveStatus("清空失败", "error");
    showToast("清空失败", error.message || String(error), "error");
  }
}

function pollCookieLogin(source) {
  if (cookieLoginPollTimer) window.clearInterval(cookieLoginPollTimer);
  const startedAt = Date.now();
  let misses = 0;
  cookieLoginPollTimer = window.setInterval(async () => {
    if (Date.now() - startedAt > 10 * 60 * 1000) {
      window.clearInterval(cookieLoginPollTimer);
      cookieLoginPollTimer = null;
      return;
    }
    try {
      const response = await fetch(
        `${API_ROOT}/cookies/current?source=${encodeURIComponent(source)}`,
      );
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) return;

      if (data.captured_at) {
        window.clearInterval(cookieLoginPollTimer);
        cookieLoginPollTimer = null;
        await applyCapturedCookie(source, data.name || source);
        return;
      }

      // 窗口还没起来的前几次请求不算「已关闭」。
      if (data.running === false && !data.captured_at) {
        misses += 1;
        if (misses >= 5) {
          window.clearInterval(cookieLoginPollTimer);
          cookieLoginPollTimer = null;
        }
      } else {
        misses = 0;
      }
    } catch (_) {}
  }, 1200);
}

// applyCapturedCookie 把内置登录读到的 Cookie 直接填进对应平台输入框并保存。
async function applyCapturedCookie(source, name) {
  const input = document.getElementById("cookie-" + source);
  let value = "";
  try {
    const response = await fetch(`${API_ROOT}/cookies`, {
      headers: { Accept: "application/json" },
    });
    const cookies = await response.json().catch(() => null);
    if (cookies && typeof cookies[source] === "string") value = cookies[source];
  } catch (_) {}

  if (input && value) {
    input.value = value;
    input.dataset.savedCookie = value;
    // 服务端已经存过了，只刷新指纹，不再重复提交。
    settingsAutoSaveSignature = settingsFormSignature();
    setSettingsAutosaveStatus("已保存", "saved");
  }
  if (typeof refreshCookieHealth === "function") refreshCookieHealth();
  showToast(
    "登录成功",
    value
      ? `${name} 的 Cookie 已自动填入并保存`
      : `${name} 的 Cookie 已自动保存`,
    "success",
    4000,
  );
}
// 体检结果定时巡检：登录态从「可用」变成「未登录」时主动提示一次。
const COOKIE_HEALTH_ALERT_KEY = "soda.cookieHealth.states";
let cookieHealthMonitorTimer = null;
let cookieHealthRefreshing = false;

async function fetchCookieHealth(force) {
  const response = await fetch(`${API_ROOT}/cookies/health${force ? "?force=1" : ""}`, {
    headers: { Accept: "application/json" },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error((data && data.error) || "体检失败");
  return data;
}

function notifyCookieHealthChanges(items) {
  let previous = {};
  try {
    previous = JSON.parse(window.localStorage.getItem(COOKIE_HEALTH_ALERT_KEY) || "{}") || {};
  } catch (_) {
    previous = {};
  }
  const next = {};
  const expired = [];
  for (const item of items) {
    if (!item || !item.source) continue;
    next[item.source] = item.state;
    if (previous[item.source] === "ok" && item.state === "login_missing") {
      expired.push(item.name || item.source);
    }
  }
  try {
    window.localStorage.setItem(COOKIE_HEALTH_ALERT_KEY, JSON.stringify(next));
  } catch (_) {}
  if (expired.length) {
    showToast(
      "登录已失效",
      `${expired.join("、")} 需要重新登录，可在 设置 → Cookie 里点「内置登录」`,
      "warning",
    );
  }
}

// 登录成功、切到 Cookie 页、定时巡检都走这里，避免重复请求。
async function refreshCookieHealth(force = true) {
  if (cookieHealthRefreshing) return null;
  cookieHealthRefreshing = true;
  try {
    const data = await fetchCookieHealth(force);
    notifyCookieHealthChanges(Array.isArray(data?.items) ? data.items : []);
    if (document.getElementById("cookie-health-list")) renderCookieHealth(data);
    return data;
  } catch (_) {
    return null;
  } finally {
    cookieHealthRefreshing = false;
  }
}

function startCookieHealthMonitor() {
  if (cookieHealthMonitorTimer) return;
  window.setTimeout(() => {
    if (!document.hidden) void refreshCookieHealth(false);
  }, 8000);
  cookieHealthMonitorTimer = window.setInterval(() => {
    if (!document.hidden) void refreshCookieHealth(false);
  }, 10 * 60 * 1000);
}

document.addEventListener("DOMContentLoaded", startCookieHealthMonitor);

// ==========================================
// 一键升级
// ==========================================
let updateInstallTimer = null;

function ensureUpdateProgressBar() {
  let bar = document.getElementById("appUpdateProgress");
  if (bar) return bar;
  bar = document.createElement("progress");
  bar.id = "appUpdateProgress";
  bar.className = "app-update-progress";
  bar.max = 100;
  bar.value = 0;
  const text = document.createElement("span");
  text.id = "appUpdateProgressText";
  text.className = "app-update-progress-text";
  const actions = document.querySelector("#appUpdateModal .update-modal-actions");
  if (actions && actions.parentElement) {
    actions.parentElement.insertBefore(bar, actions);
    actions.parentElement.insertBefore(text, actions);
  }
  return bar;
}

function formatUpdateSpeed(bytesPerSecond) {
  const value = Number(bytesPerSecond) || 0;
  if (value <= 0) return "";
  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB/s`;
  return `${Math.max(1, Math.round(value / 1024))} KB/s`;
}

function stopUpdateProgressPolling() {
  if (updateInstallTimer) {
    window.clearInterval(updateInstallTimer);
    updateInstallTimer = null;
  }
}

function pollUpdateInstallProgress() {
  stopUpdateProgressPolling();
  const bar = ensureUpdateProgressBar();
  const text = document.getElementById("appUpdateProgressText");
  updateInstallTimer = window.setInterval(async () => {
    try {
      const response = await fetch(`${API_ROOT}/app_update/install/status`, { headers: { Accept: "application/json" } });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) return;
      const percent = Math.max(0, Math.min(100, Number(data.percent) || 0));
      if (bar) {
        bar.hidden = false;
        bar.value = percent;
      }
      if (text) {
        if (data.stage === "connecting") {
          const source = data.source ? `（${data.source}）` : "";
          text.textContent = `正在连接下载节点${source}…`;
        } else if (data.stage === "downloading") {
          const speed = formatUpdateSpeed(data.speed);
          const bytes = Number(data.total) > 0
            ? ` · ${(Number(data.downloaded || 0) / 1048576).toFixed(1)}/${(Number(data.total) / 1048576).toFixed(1)} MB`
            : "";
          text.textContent = `正在下载 v${data.version || ""}：${percent}%${speed ? ` · ${speed}` : ""}${bytes}`;
        } else if (data.stage === "verifying") {
          text.textContent = "下载完成，正在校验 SHA256…";
        } else if (data.stage === "installing") {
          text.textContent = "校验通过，正在替换程序…";
        } else if (data.stage === "restarting") {
          text.textContent = "替换完成，正在重启…";
        } else if (data.stage === "failed") {
          text.textContent = `升级失败：${data.error || "未知错误"}`;
          stopUpdateProgressPolling();
          const button = document.getElementById("appUpdateInstallBtn");
          if (button) button.disabled = false;
          showToast("升级失败", data.error || "下载或替换失败", "error");
        }
      }
      if (data.stage === "restarting") {
        stopUpdateProgressPolling();
        // 新进程启动后重新加载页面，版本号、更新提醒都会跟着刷新。
        window.setTimeout(() => window.location.reload(), 3500);
      }
    } catch (_) {}
  }, 800);
}

async function installAppUpdate() {
  const button = document.getElementById("appUpdateInstallBtn");
  const status = document.getElementById("updateCheckStatus");
  if (button && button.disabled) return;
  if (!window.confirm("将下载最新版本并自动替换当前程序，完成后软件会自动重启。继续吗？")) {
    return;
  }
  if (button) button.disabled = true;
  if (status) status.textContent = "正在准备下载…";
  try {
    const response = await fetch(`${API_ROOT}/app_update/install`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({}),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error((data && data.error) || "升级失败");
    }
    if (status) status.textContent = `新版本 v${data.version || ""} 开始下载`;
    pollUpdateInstallProgress();
  } catch (error) {
    if (status) status.textContent = `升级失败：${error.message || error}`;
    showToast("升级失败", error.message || String(error), "error");
    if (button) button.disabled = false;
  }
}
// ==========================================
// 列表渲染优化：封面图懒加载 + 新增节点自动补标记
// ==========================================
function applyLazyImages(root = document) {
  if (!root || typeof root.querySelectorAll !== "function") return;
  root.querySelectorAll("img:not([loading])").forEach((img) => {
    img.loading = "lazy";
    img.decoding = "async";
  });
  if (root.tagName === "IMG" && !root.hasAttribute("loading")) {
    root.loading = "lazy";
    root.decoding = "async";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  applyLazyImages();
  if (typeof MutationObserver !== "function") return;
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        applyLazyImages(node);
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
});
/* 打开播放清单时收起悬浮歌词，关闭后自动恢复 */
(function bindKaraokePlaylistCollapse() {
  let lastOpen = null;
  function sync() {
    const list = document.querySelector(".aplayer.aplayer-fixed .aplayer-list");
    let open = false;
    if (list) {
      const display = getComputedStyle(list).display;
      open =
        display !== "none" &&
        !list.classList.contains("aplayer-list-hide") &&
        list.offsetHeight > 40;
    }
    if (open === lastOpen) return;
    lastOpen = open;
    document.body.classList.toggle("karaoke-playlist-open", open);
  }
  setInterval(sync, 400);
  sync();
})();
/* 播放器展开/收起：展开时显示悬浮歌词，收起时连同歌词一起收起 */
(function bindPlayerExpandedState() {
  let lastExpanded = null;
  function sync() {
    if (document.hidden) return;
    const player = document.querySelector(".aplayer.aplayer-fixed");
    if (!player) return;
    const expanded = !player.classList.contains("aplayer-narrow");
    if (expanded === lastExpanded) return;
    const wasExpanded = lastExpanded;
    lastExpanded = expanded;
    document.body.classList.toggle("player-expanded", expanded);
    // 刚展开播放器时收起播放列表，让歌词浮在播放器上方；
    // 之后用户自己点列表按钮打开时，歌词仍会按规则收起。
    if (expanded && wasExpanded === false) {
      setTimeout(() => {
        try {
          window.ap && window.ap.list && window.ap.list.hide();
        } catch (_) {}
      }, 80);
    }
  }
  setInterval(sync, 300);
  sync();
})();
/* 播放器浮层（歌词 + 上方按钮）：逐帧贴合播放条，值不变就不写样式，避免掉帧 */
(function bindPlayerFloats() {
  const root = document.documentElement;
  const floats = [
    ".playmode-toggle-btn",
    ".player-track-actions",
    ".player-speed-wrap",
    ".aplayer-lrc",
  ];
  const cache = {
    left: null,
    width: null,
    bottom: null,
    barTop: null,
    hidden: null,
    showFloats: null,
  };

  function mountFloats() {
    floats.forEach((sel) => {
      const node = document.querySelector(sel);
      if (node && node.parentElement !== document.body) {
        document.body.appendChild(node);
      }
    });
  }

  function setVar(name, key, value) {
    if (cache[key] === value) return;
    cache[key] = value;
    root.style.setProperty(name, value + "px");
  }

  let refPlayer = null;
  let refBody = null;
  let refList = null;

  function frame() {
    requestAnimationFrame(frame);
    if (document.hidden) return;

    if (!refPlayer || !refPlayer.isConnected) {
      refPlayer = document.querySelector(".aplayer.aplayer-fixed");
      refBody = refPlayer ? refPlayer.querySelector(".aplayer-body") || refPlayer : null;
      refList = null;
    }
    const player = refPlayer;
    if (!player) return;

    mountFloats();

    const rect = player.getBoundingClientRect();
    const barBody = refBody && refBody.isConnected ? refBody : player;
    const barRect = barBody.getBoundingClientRect();
    const listEl = refList && refList.isConnected ? refList : (refList = player.querySelector(".aplayer-list"));
    const listRect = listEl ? listEl.getBoundingClientRect() : null;
    const listOpen =
      !!listRect &&
      listRect.height > 20 &&
      !listEl.classList.contains("aplayer-list-hide");
    const hidden =
      player.classList.contains("aplayer-narrow") ||
      player.classList.contains("is-empty");

    if (cache.hidden !== hidden) {
      cache.hidden = hidden;
      document.body.classList.toggle("player-floats-hidden", hidden);
    }

    // 只有呼出播放列表时才显示列表/收藏/下载三个按钮；看歌词时它们让位
    const showFloats = listOpen && !hidden;
    if (cache.showFloats !== showFloats) {
      cache.showFloats = showFloats;
      document.body.classList.toggle("player-list-floats", showFloats);
    }

    if (rect.width <= 0) return;

    const anchorTop = listOpen ? listRect.top : barRect.top;
    setVar("--player-bar-top", "barTop", Math.round(anchorTop));
    // 歌词左右位置：在播放器内留 24px 安全边距，位移最大只到这个边距，绝不超出播放器
    const offset = normalizeLyricOffsetX(webSettings.lyricOffsetX);
    const margin = Math.min(24, Math.max(0, Math.round(rect.width / 2 - 60)));
    const shift = Math.round(((offset - 50) / 50) * margin);
    const lyricLeft = Math.max(
      Math.round(rect.left),
      Math.round(rect.left + margin + shift),
    );
    const lyricWidth = Math.max(
      120,
      Math.round(rect.width - margin * 2),
    );
    setVar("--lyric-anchor-left", "left", lyricLeft);
    setVar("--lyric-anchor-width", "width", lyricWidth);
    setVar("--lyric-anchor-bottom", "bottom", Math.round(window.innerHeight - rect.top + 10));
  }

  requestAnimationFrame(frame);
})();
/* 歌词居中器：把当前句严格固定在歌词区正中，只露出上一句 / 当前句 / 下一句 */
(function bindLyricCenter() {
  let lastKey = "";

  function centerLyric() {
  if (document.hidden) return;
    const lrc = document.querySelector("body > .aplayer-lrc");
    if (!lrc) return;
    const contents = lrc.querySelector(".aplayer-lrc-contents");
    const cur = lrc.querySelector("p.aplayer-lrc-current");
    if (!contents || !cur) return;
    const items = [...contents.querySelectorAll("p")];
    const index = items.indexOf(cur);
    if (index < 0) return;
    const rowHeight = Math.round(cur.getBoundingClientRect().height) || 37;
    const viewHeight = lrc.clientHeight || 0;
    if (!viewHeight) return;
    let offset = -(index * rowHeight - (viewHeight - rowHeight) / 2);
    const maxScroll = contents.scrollHeight - viewHeight;
    if (offset < -maxScroll) offset = -maxScroll;
    if (offset > 0) offset = 0;
    const key = `${index}:${rowHeight}:${viewHeight}`;
    if (key === lastKey) return;
    lastKey = key;
    contents.style.setProperty("transform", `translateY(${offset}px)`, "important");
  }

  function watch() {
    const lrc = document.querySelector("body > .aplayer-lrc");
    if (!lrc) {
      setTimeout(watch, 400);
      return;
    }
    centerLyric();
    const observer = new MutationObserver(() => {
      centerLyric();
      requestAnimationFrame(centerLyric);
    });
    observer.observe(lrc, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
      childList: true,
    });
    setInterval(centerLyric, 250);
    window.addEventListener("resize", () => {
      lastKey = "";
      centerLyric();
    });
  }

  watch();
})();
/* Cookie 输入列表：汽水（soda）排到网易云（netease）上面，并把汽水安装目录紧跟 soda */
(function reorderSodaCookieItem() {
  const apply = () => {
    const list = document.querySelector(".cookie-list");
    if (!list) return false;
    const itemOf = (source) => {
      const input = list.querySelector(`#cookie-${source}`);
      return input ? input.closest(".cookie-item") : null;
    };
    const soda = itemOf("soda");
    const netease = itemOf("netease");
    if (!soda || !netease) return false;
    if (netease.compareDocumentPosition(soda) & Node.DOCUMENT_POSITION_FOLLOWING) {
      list.insertBefore(soda, netease);
    }
    const dirInput = document.getElementById("setting-soda-client-dir");
    const dirItem = dirInput ? dirInput.closest(".cookie-item") : null;
    if (dirItem && dirItem.previousElementSibling !== soda) {
      soda.insertAdjacentElement("afterend", dirItem);
    }
    return true;
  };
  if (apply()) return;
  let tries = 0;
  const retry = () => {
    if (apply() || ++tries > 12) return;
    setTimeout(retry, 400);
  };
  retry();
})();