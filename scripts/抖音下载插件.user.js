// ==UserScript==
// @name         抖音下载插件（个人版）
// @name:zh-CN   抖音下载插件（个人版）
// @description        抖音网页版作品下载：当前视频/图集下载、清晰度选择、文件名模板、下载历史去重（同作品已下载自动跳过）、下载历史查看与跳转原作品、Alt+S 选择模式批量下载。个人自用，界面思路参考 TikTokHelper。
// @description:zh-CN  抖音网页版作品下载：当前视频/图集下载、清晰度选择、文件名模板、下载历史去重（同作品已下载自动跳过）、下载历史查看与跳转原作品、Alt+S 选择模式批量下载。个人自用，界面思路参考 TikTokHelper。
// @namespace    douyin-downloader-custom
// @version      0.1.7
// @updateURL   https://raw.githubusercontent.com/Nolan-0911/userscripts/main/scripts/%E6%8A%96%E9%9F%B3%E4%B8%8B%E8%BD%BD%E6%8F%92%E4%BB%B6.user.js
// @downloadURL https://raw.githubusercontent.com/Nolan-0911/userscripts/main/scripts/%E6%8A%96%E9%9F%B3%E4%B8%8B%E8%BD%BD%E6%8F%92%E4%BB%B6.user.js
// @author       personal
// @match        https://www.douyin.com/*
// @match        https://douyin.com/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=douyin.com
// @license      MITNC-1.1
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @connect      *
// @noframes
// @run-at       document-start
// ==/UserScript==

// 个人自用版说明：
// - 界面与交互思路参考 zimabx/TikTokHelper 1.2.6（MIT + No Capture License 1.1，https://github.com/zimabx/TikTokHelper），
//   数据源改为抖音网页版：优先 window.player 的 awemeInfo，兜底 iesdouyin 分享页 _ROUTER_DATA，再兜底 <video> 的 currentSrc。
// - 新增下载历史去重：同一作品 ID 已成功下载过则跳过（设置里可关闭去重，或清空历史记录）。

(function () {
  'use strict';

  let PAGE = window;
  try { if (typeof unsafeWindow !== 'undefined' && unsafeWindow) PAGE = unsafeWindow; } catch (_) {}

  const CFG_KEY = 'dydl_config_v1';
  const HIST_KEY = 'dydl_history_v1';

  const DEFAULT_CONFIG = {
    filename_template: 'douyin_{nickname}_{date}_{aweme_id}',
    video_quality: 'highest',
    image_format: 'jpeg',
    dedupe: true,
    filename_max_length: 120,
  };

  const QUALITY_OPTIONS = [
    ['highest', '最高画质（默认）'],
    ['1080', '1080P'],
    ['720', '720P'],
    ['540', '540P'],
  ];

  const IMAGE_FORMAT_OPTIONS = [
    ['jpeg', 'JPEG（画质好，默认）'],
    ['webp', 'WEBP（体积小）'],
  ];

  const TEMPLATE_FIELDS = [
    ['{aweme_id}', '作品 ID'],
    ['{nickname}', '作者昵称'],
    ['{unique_id}', '抖音号（能拿到时）'],
    ['{short_id}', '短 ID（能拿到时）'],
    ['{date}', '发布日期 YYYYMMDD'],
    ['{desc}', '作品文案'],
    ['{tags}', '话题标签（用 - 连接）'],
    ['{index}', '图集序号（01 起，不写也会自动加）'],
  ];

  // ---------------------------------------------------------------- 工具

  function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function clampText(v, n) { const s = String(v == null ? '' : v); return s.length > n ? s.slice(0, n) + '…' : s; }
  function uniqueList(list) { return Array.from(new Set(list)); }

  function formatDateYMD(sec) {
    const t = Number(sec) || 0;
    if (!t) return '';
    const d = new Date(t * 1000);
    if (isNaN(d.getTime())) return '';
    return String(d.getFullYear()) + pad2(d.getMonth() + 1) + pad2(d.getDate());
  }

  function formatDateHuman(sec) {
    const t = Number(sec) || 0;
    if (!t) return '';
    const d = new Date(t * 1000);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function formatBytes(n) {
    const v = Number(n) || 0;
    if (v <= 0) return '';
    if (v >= 1024 * 1024 * 1024) return (v / 1024 / 1024 / 1024).toFixed(2) + ' GB';
    if (v >= 1024 * 1024) return (v / 1024 / 1024).toFixed(2) + ' MB';
    if (v >= 1024) return (v / 1024).toFixed(1) + ' KB';
    return v + ' B';
  }

  function formatBitrate(v) {
    const n = Number(v) || 0;
    if (!n) return '';
    if (n >= 1000000) return (n / 1000000).toFixed(2) + ' Mbps';
    return Math.round(n / 1000) + ' kbps';
  }

  function formatDurationMs(ms) {
    let sec = Math.round((Number(ms) || 0) / 1000);
    if (sec <= 0) return '';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h) return h + ':' + pad2(m) + ':' + pad2(s);
    return m + ':' + pad2(s);
  }

  function formatCount(n) {
    const v = Number(n) || 0;
    if (!v) return '0';
    if (v >= 100000000) return (v / 100000000).toFixed(1) + ' 亿';
    if (v >= 10000) return (v / 10000).toFixed(1) + ' 万';
    return String(v);
  }

  // ---------------------------------------------------------------- 存储（GM 优先，localStorage / 内存兜底）

  const memStore = {};
  const store = {
    get(key, fallback) {
      try {
        if (typeof GM_getValue === 'function') {
          const v = GM_getValue(key, undefined);
          if (v !== undefined && v !== null) return v;
        }
      } catch (_) {}
      try {
        if (typeof localStorage !== 'undefined' && localStorage) {
          const s = localStorage.getItem(key);
          if (s !== null) return s;
        }
      } catch (_) {}
      return Object.prototype.hasOwnProperty.call(memStore, key) ? memStore[key] : fallback;
    },
    set(key, value) {
      memStore[key] = value;
      try {
        if (typeof GM_setValue === 'function') { GM_setValue(key, value); return; }
      } catch (_) {}
      try {
        if (typeof localStorage !== 'undefined' && localStorage) localStorage.setItem(key, value);
      } catch (_) {}
    },
  };

  // ---------------------------------------------------------------- 配置

  function normalizeConfig(raw) {
    const out = Object.assign({}, DEFAULT_CONFIG);
    if (raw && typeof raw === 'object') {
      if (typeof raw.filename_template === 'string' && raw.filename_template.trim()) out.filename_template = raw.filename_template.trim();
      if (QUALITY_OPTIONS.some(([v]) => v === raw.video_quality)) out.video_quality = raw.video_quality;
      if (IMAGE_FORMAT_OPTIONS.some(([v]) => v === raw.image_format)) out.image_format = raw.image_format;
      out.dedupe = raw.dedupe !== false;
      const ml = Number(raw.filename_max_length);
      if (ml >= 30 && ml <= 240) out.filename_max_length = Math.round(ml);
    }
    return out;
  }

  function loadConfig() {
    let raw = {};
    try { raw = JSON.parse(store.get(CFG_KEY, '{}') || '{}') || {}; } catch (_) { raw = {}; }
    return normalizeConfig(raw);
  }

  function saveConfig(patch) {
    const next = normalizeConfig(Object.assign({}, loadConfig(), patch || {}));
    store.set(CFG_KEY, JSON.stringify(next));
    return next;
  }

  // ---------------------------------------------------------------- 下载历史（按作品 ID 去重）

  function loadHistory() {
    try {
      const raw = JSON.parse(store.get(HIST_KEY, '{}') || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch (_) { return {}; }
  }

  function saveHistory(history) {
    try { store.set(HIST_KEY, JSON.stringify(history || {})); } catch (_) {}
  }

  function historyCount() { return Object.keys(loadHistory()).length; }
  function historyGet(id) { return loadHistory()[String(id || '')] || null; }
  function historyHas(id) { return !!historyGet(id); }

  function historyAdd(media, kind, count) {
    if (!media || !media.id) return;
    const history = loadHistory();
    history[String(media.id)] = {
      t: Date.now(),
      k: kind || (media.kind === 'images' ? 'images' : 'video'),
      n: count || 1,
      a: (media.author && media.author.nickname) || '',
      d: clampText(media.desc || '', 50),
    };
    saveHistory(history);
  }

  function historyClear() { saveHistory({}); }


  // ---------------------------------------------------------------- 作品数据解析（抖音网页版）

  function parseAwemeIdFromUrl(href) {
    const url = String(href || '');
    const m = url.match(/\/(video|note)\/(\d{8,})/);
    if (m) return { id: m[2], kind: m[1] === 'note' ? 'note' : 'video' };
    try {
      const u = new URL(url, location.origin);
      const mid = u.searchParams.get('modal_id');
      if (mid && /^\d{8,}$/.test(mid)) return { id: mid, kind: '' };
    } catch (_) {}
    return null;
  }

  function asArray(v) {
    if (Array.isArray(v)) return v;
    return v == null ? [] : [v];
  }

  function isHttpUrl(v) { return typeof v === 'string' && /^https?:\/\//i.test(v); }

  // 从各种形态里取第一条 URL：字符串 / 字符串数组 / {src} / {urlList} / {url_list} / {url}
  function urlFromAny(v) {
    if (!v) return '';
    if (isHttpUrl(v)) return v;
    if (Array.isArray(v)) {
      for (const item of v) {
        const u = urlFromAny(item);
        if (u) return u;
      }
      return '';
    }
    if (typeof v === 'object') {
      if (isHttpUrl(v.src)) return v.src;
      if (isHttpUrl(v.url)) return v.url;
      if (isHttpUrl(v.Url)) return v.Url;
      for (const key of ['urlList', 'url_list', 'UrlList', 'urls', 'srcList']) {
        const u = urlFromAny(v[key]);
        if (u) return u;
      }
      if (isHttpUrl(v.playApi)) return v.playApi;
      if (isHttpUrl(v.play_api)) return v.play_api;
    }
    return '';
  }

  function urlsFromList(list) {
    const out = [];
    for (const item of asArray(list)) {
      if (isHttpUrl(item)) out.push(item);
      else if (item && typeof item === 'object') {
        const u = urlFromAny(item);
        if (u) out.push(u);
      }
    }
    return uniqueList(out);
  }

  // 分享页的 playwm 是带水印播放地址，换成 play 即无水印
  function upgradePlayUrl(u) {
    const s = String(u || '');
    if (/\/playwm\//.test(s)) return s.replace('/playwm/', '/play/');
    return s;
  }

  function isAwemeShape(m) {
    return !!(m && typeof m === 'object' && m.awemeId && (m.video || Array.isArray(m.images)));
  }

  // 读当前页面 window.player 上的 awemeInfo（抖音网页版视频/图集详情）
  function readPlayerAweme() {
    try {
      const p = PAGE && PAGE.player;
      if (!p) return null;
      try {
        const pc = p._config && p._config._config && p._config._config.pluginsConfig;
        if (pc && typeof pc === 'object') {
          for (const k of ['PlayClaritySettingPlugin', 'WatchLaterPlugin', 'DanmakuPlugin', 'Pip']) {
            const info = pc[k] && pc[k].awemeInfo;
            if (isAwemeShape(info)) return info;
          }
          for (const k of Object.keys(pc)) {
            const info = pc[k] && pc[k].awemeInfo;
            if (isAwemeShape(info)) return info;
          }
        }
      } catch (_) {}
      try {
        const c = p.controls && p.controls.playerConfig && p.controls.playerConfig.awemeInfo;
        if (isAwemeShape(c)) return c;
      } catch (_) {}
      try {
        const c = p.config && p.config.awemeInfo;
        if (isAwemeShape(c)) return c;
      } catch (_) {}
    } catch (_) {}
    return null;
  }

  function normalizeAweme(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.awemeId || raw.aweme_id || '');
    if (!id) return null;

    const authorRaw = raw.authorInfo || raw.author || {};
    const avatarList = (authorRaw.avatarThumb && (authorRaw.avatarThumb.urlList || authorRaw.avatarThumb.url_list)) || null;
    const author = {
      uid: String(authorRaw.uid || authorRaw.userId || authorRaw.user_id || ''),
      secUid: String(authorRaw.secUid || authorRaw.sec_uid || ''),
      nickname: String(authorRaw.nickname || authorRaw.nickName || ''),
      uniqueId: String(authorRaw.uniqueId || authorRaw.unique_id || ''),
      shortId: String(authorRaw.shortId || authorRaw.short_id || ''),
      avatarUrl: urlsFromList(avatarList)[0] || '',
      followerCount: Number(authorRaw.followerCount || authorRaw.follower_count || 0) || 0,
    };

    const tags = [];
    for (const t of asArray(raw.textExtra || raw.text_extra)) {
      const name = t && (t.hashtagName || t.hashtag_name);
      if (name) tags.push(String(name).replace(/^#/, ''));
    }

    // 图集：只用无水印的 urlList / url_list（downloadUrlList / download_url_list 带水印，不用）
    const images = [];
    for (const img of asArray(raw.images)) {
      if (!img || typeof img !== 'object') continue;
      const urls = urlsFromList(img.urlList || img.url_list);
      if (!urls.length) continue;
      images.push({ width: Number(img.width) || 0, height: Number(img.height) || 0, urls });
    }

    // 视频清晰度档位
    const v = raw.video || {};
    const sources = [];
    const addSource = (s) => {
      if (!s || !s.url) return;
      sources.push({
        url: s.url,
        width: Number(s.width) || 0,
        height: Number(s.height) || 0,
        bitrate: Number(s.bitrate) || 0,
        size: Number(s.size) || 0,
        fps: Number(s.fps) || 0,
        isH265: s.isH265 ? 1 : 0,
        gearName: String(s.gearName || ''),
        qualityType: s.qualityType,
      });
    };

    for (const br of asArray(v.bitRateList || v.bit_rate)) {
      if (!br || typeof br !== 'object') continue;
      const url = upgradePlayUrl(urlFromAny(br.playAddr || br.play_addr) || urlFromAny(br.playApi || br.play_api));
      addSource({
        url,
        width: br.width,
        height: br.height,
        bitrate: br.bitRate || br.bit_rate,
        size: br.dataSize || br.data_size,
        fps: br.fps,
        isH265: Number(br.isH265 || br.is_h265 || 0) > 0,
        gearName: br.gearName || br.gear_name || '',
        qualityType: br.qualityType != null ? br.qualityType : br.quality_type,
      });
    }
    if (!sources.length) {
      const url = upgradePlayUrl(urlFromAny(v.playAddr || v.play_addr) || urlFromAny(v.playApi || v.play_api));
      if (url) addSource({
        url,
        width: v.width,
        height: v.height,
        bitrate: v.bitRate || v.bit_rate,
        size: v.dataSize || v.data_size,
        fps: v.fps,
        isH265: false,
      });
    }
    const seenUrl = new Set();
    const uniqSources = sources.filter((s) => {
      if (seenUrl.has(s.url)) return false;
      seenUrl.add(s.url);
      return true;
    });

    const statsRaw = raw.stats || raw.statistics || {};
    const stats = {
      digg: Number(statsRaw.diggCount != null ? statsRaw.diggCount : statsRaw.digg_count) || 0,
      comment: Number(statsRaw.commentCount != null ? statsRaw.commentCount : statsRaw.comment_count) || 0,
      share: Number(statsRaw.shareCount != null ? statsRaw.shareCount : statsRaw.share_count) || 0,
      collect: Number(statsRaw.collectCount != null ? statsRaw.collectCount : statsRaw.collect_count) || 0,
      play: Number(statsRaw.playCount != null ? statsRaw.playCount : statsRaw.play_count) || 0,
    };

    const music = raw.music ? {
      title: String(raw.music.title || raw.music.musicName || ''),
      author: String(raw.music.author || raw.music.ownerNickname || ''),
    } : { title: '', author: '' };

    const createTime = Number(raw.createTime || raw.create_time || 0) || 0;
    const isImages = images.length > 0;

    return {
      id,
      desc: String(raw.desc || ''),
      createTime,
      dateStr: formatDateYMD(createTime),
      kind: isImages ? 'images' : 'video',
      isImages,
      author,
      tags: uniqueList(tags),
      video: {
        width: Number(v.width) || 0,
        height: Number(v.height) || 0,
        durationMs: Number(v.duration) || 0,
        sources: uniqSources,
      },
      images,
      stats,
      music,
      raw,
    };
  }

  function pickImageUrl(urls, format) {
    const list = urls || [];
    if (!list.length) return '';
    const isWebp = (u) => /\.webp(\?|$)/i.test(u);
    const isJpeg = (u) => /\.jpe?g(\?|$)/i.test(u);
    const want = format === 'webp' ? isWebp : isJpeg;
    return list.find(want) || list.find((u) => isWebp(u) || isJpeg(u)) || list[0] || '';
  }

  function shortSideOf(s) {
    const w = Number(s && s.width) || 0;
    const h = Number(s && s.height) || 0;
    return Math.min(w, h) || Math.max(w, h);
  }

  // 清晰度偏好：highest 取分辨率最高档（同分辨率取码率高者）；数字档位取不超过目标短边里最高的一档
  function selectVideoSource(sources, preference) {
    const list = (sources || []).filter((s) => s && s.url);
    if (!list.length) return null;
    const sorted = list.slice().sort((a, b) => (shortSideOf(b) - shortSideOf(a)) || (b.bitrate - a.bitrate) || (b.size - a.size));
    if (!preference || preference === 'highest') return sorted[0];
    const target = Number(preference) || 0;
    if (!target) return sorted[0];
    const under = sorted.filter((s) => shortSideOf(s) && shortSideOf(s) <= target);
    if (under.length) return under[0];
    return sorted[sorted.length - 1];
  }

  // ---------------------------------------------------------------- 分享页兜底（_ROUTER_DATA）

  function extractRouterData(html) {
    const text = String(html || '');
    const idx = text.indexOf('window._ROUTER_DATA');
    if (idx < 0) return null;
    const braceStart = text.indexOf('{', idx);
    if (braceStart < 0) return null;
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = braceStart; i < text.length; i += 1) {
      const ch = text[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          try { return JSON.parse(text.slice(braceStart, i + 1)); } catch (_) { return null; }
        }
      }
    }
    return null;
  }

  function pickItemFromRouterData(data) {
    try {
      const loader = data && (data.loaderData || data.loader_data);
      if (!loader) return null;
      for (const key of Object.keys(loader)) {
        const page = loader[key];
        const list = page && page.videoInfoRes && page.videoInfoRes.item_list;
        if (Array.isArray(list) && list.length) return list[0];
      }
    } catch (_) {}
    return null;
  }

  const SHARE_MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1';

  // 分享页被抖音反爬拦截时返回的验证壳（2–3KB 的 argus-csp-token 页，或桌面 UA 的 _jsvmprt 挑战页），没有 _ROUTER_DATA
  function isShareChallengePage(text) {
    const s = String(text || '');
    if (!s) return false;
    if (s.indexOf('window._ROUTER_DATA') >= 0) return false;
    if (s.length < 6000) return true;
    return /argus-csp-token|_jsvmprt|acrawler|__ac_nonce/i.test(s);
  }

  // 分享页明确返回作品不存在（已删除/仅自己可见）
  function isShareNotExistPage(text) {
    return String(text || '').indexOf('SYSTEM_ITEM_NOT_EXIST') >= 0;
  }

  // 最近一次 fetchShareAweme 失败原因：'' 成功 / 'blocked' 被反爬验证拦截 / 'notexist' 作品不存在 / 'nogm' GM 不可用 / 'network' 网络失败 / 'nodata' 页面里没有作品数据
  let lastShareFail = '';

  function gmGetShareText(url) {
    return new Promise((resolve) => {
      if (typeof GM_xmlhttpRequest !== 'function') { resolve({ ok: false, error: 'nogm' }); return; }
      let done = false;
      const finish = (r) => { if (done) return; done = true; resolve(r); };
      try {
        GM_xmlhttpRequest({
          method: 'GET',
          url,
          headers: {
            'User-Agent': SHARE_MOBILE_UA,
            'Accept': 'text/html,application/xhtml+xml',
          },
          timeout: 15000,
          onload: (r) => finish({ ok: true, status: (r && r.status) || 0, text: (r && r.responseText) || '' }),
          onerror: () => finish({ ok: false, error: 'network' }),
          ontimeout: () => finish({ ok: false, error: 'timeout' }),
        });
      } catch (_) { finish({ ok: false, error: 'network' }); }
    });
  }

  async function fetchShareAweme(id) {
    lastShareFail = '';
    const enc = encodeURIComponent(id);
    // 顺序：/share/note/ 优先 —— 批量请求时 /share/video/ 容易被反爬风控（返回 2–3KB 验证壳），而 /share/note/ 对视频和图集作品都有效；video 作兜底
    const kinds = ['note', 'video'];
    let reason = 'nodata';
    for (let i = 0; i < kinds.length; i += 1) {
      const url = 'https://www.iesdouyin.com/share/' + kinds[i] + '/' + enc + '/';
      const r = await gmGetShareText(url);
      if (r.ok) {
        const text = r.text || '';
        if (isShareNotExistPage(text)) { reason = 'notexist'; break; }
        try {
          const item = pickItemFromRouterData(extractRouterData(text));
          if (item) {
            const media = normalizeAweme(item);
            if (media) { media.source = 'share'; lastShareFail = ''; return media; }
          }
        } catch (_) {}
        reason = isShareChallengePage(text) ? 'blocked' : 'nodata';
        if (reason === 'blocked' && i === 0) await sleep(1200 + Math.floor(Math.random() * 600));
      } else {
        reason = r.error === 'nogm' ? 'nogm' : 'network';
        if (reason === 'nogm') break;
        if (i === 0) await sleep(400);
      }
    }
    lastShareFail = reason;
    return null;
  }

  // ---------------------------------------------------------------- 当前作品解析

  const ACTIVE_VIDEO_SELECTORS = [
    '#sliderVideo video',
    '[data-e2e="feed-active-video"] video',
    '.slider-video video',
    '.douyin-player-video-container video',
    '.xg-video-container video',
  ];

  function pickActiveVideo() {
    for (const sel of ACTIVE_VIDEO_SELECTORS) {
      try {
        const v = document.querySelector(sel);
        if (v) return v;
      } catch (_) {}
    }
    try {
      const vids = Array.from(document.querySelectorAll('video')).filter((v) => v.offsetWidth > 50 && v.offsetHeight > 50);
      vids.sort((a, b) => (b.offsetWidth * b.offsetHeight) - (a.offsetWidth * a.offsetHeight));
      return vids[0] || null;
    } catch (_) { return null; }
  }

  async function resolveCurrentMedia(opts) {
    const options = opts || {};
    const urlInfo = parseAwemeIdFromUrl(location.href);
    const tries = options.tries == null ? 5 : options.tries;

    for (let i = 0; i < tries; i += 1) {
      const aw = readPlayerAweme();
      if (aw) {
        const media = normalizeAweme(aw);
        if (media && (!urlInfo || media.id === urlInfo.id)) return media;
      }
      if (i < tries - 1) await sleep(220);
    }

    if (urlInfo && urlInfo.id) {
      const shared = await fetchShareAweme(urlInfo.id);
      if (shared) return shared;
    }

    const aw = readPlayerAweme();
    if (aw) {
      const media = normalizeAweme(aw);
      if (media && (media.video.sources.length || media.images.length)) return media;
    }

    const vid = pickActiveVideo();
    const videoUrl = vid && (vid.currentSrc || vid.src) || '';
    if (videoUrl) {
      const id = (urlInfo && urlInfo.id) || (aw && aw.awemeId) || '';
      return {
        id: String(id),
        desc: '',
        createTime: 0,
        dateStr: formatDateYMD(Math.floor(Date.now() / 1000)),
        kind: 'video',
        isImages: false,
        author: { uid: '', secUid: '', nickname: '', uniqueId: '', shortId: '', avatarUrl: '', followerCount: 0 },
        tags: [],
        video: {
          width: vid.videoWidth || 0,
          height: vid.videoHeight || 0,
          durationMs: 0,
          sources: [{ url: videoUrl, width: vid.videoWidth || 0, height: vid.videoHeight || 0, bitrate: 0, size: 0, fps: 0, isH265: 0, gearName: '' }],
        },
        images: [],
        stats: {},
        music: { title: '', author: '' },
        raw: null,
        source: 'video-element',
      };
    }

    return null;
  }


  // ---------------------------------------------------------------- 文件名

  const ILLEGAL_MAP = { '\\': '＼', '/': '／', ':': '：', '*': '＊', '?': '？', '"': '＂', '<': '＜', '>': '＞', '|': '｜' };

  function sanitizeFilename(input, maxLen) {
    let s = String(input == null ? '' : input);
    s = s.replace(/[\u0000-\u001f\u007f]/g, ' ');
    s = s.replace(/[\\/:*?"<>|]/g, (ch) => ILLEGAL_MAP[ch] || '_');
    s = s.replace(/\s+/g, ' ').trim();
    s = s.replace(/^[ .]+|[ .]+$/g, '');
    if (maxLen > 0 && s.length > maxLen) s = s.slice(0, maxLen).replace(/[ .]+$/g, '');
    return s || 'douyin';
  }

  function buildTemplateContext(media) {
    const m = media || {};
    const a = m.author || {};
    return {
      id: String(m.id || ''),
      aweme_id: String(m.id || ''),
      nickname: a.nickname || 'douyin',
      unique_id: a.uniqueId || '',
      short_id: a.shortId || '',
      desc: String(m.desc || '').replace(/\s+/g, ' ').trim(),
      tags: (m.tags || []).join('-'),
      date: m.dateStr || formatDateYMD(Math.floor(Date.now() / 1000)),
    };
  }

  function renderTemplate(template, ctx) {
    return String(template || '').replace(/\{(\w+)\}/g, (m, key) => (key in ctx ? String(ctx[key]) : m));
  }

  function computeVideoFilename(media, cfg) {
    const ctx = buildTemplateContext(media);
    const base = sanitizeFilename(renderTemplate(cfg.filename_template, ctx).replace(/\{index\}/g, ''), Math.max(10, cfg.filename_max_length - 4));
    return base + '.mp4';
  }

  function computeImageFilename(media, index, ext, cfg) {
    const ctx = buildTemplateContext(media);
    const idxStr = pad2(index + 1);
    const tpl = cfg.filename_template;
    let base;
    if (/\{index\}/.test(tpl)) base = renderTemplate(tpl, Object.assign({}, ctx, { index: idxStr }));
    else base = renderTemplate(tpl, ctx) + '_' + idxStr;
    const suffix = String(ext || 'jpg');
    base = sanitizeFilename(base, Math.max(10, cfg.filename_max_length - suffix.length - 1));
    return base + '.' + suffix;
  }

  function buildVideoFilename(media) { return computeVideoFilename(media, loadConfig()); }

  function buildImageFilename(media, index, ext) { return computeImageFilename(media, index, ext, loadConfig()); }

  // ---------------------------------------------------------------- 下载

  function fetchBlobViaGM(url, onProgress) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') { reject(new Error('当前环境没有 GM_xmlhttpRequest')); return; }
      try {
        GM_xmlhttpRequest({
          method: 'GET',
          url,
          responseType: 'blob',
          timeout: 180000,
          onprogress: (ev) => { try { if (onProgress && ev) onProgress(ev.loaded || 0, ev.total || 0); } catch (_) {} },
          onload: (r) => {
            if (r && r.status >= 200 && r.status < 300 && r.response) resolve(r.response);
            else reject(new Error('HTTP ' + (r && r.status)));
          },
          onerror: () => reject(new Error('GM_xmlhttpRequest 网络错误')),
          ontimeout: () => reject(new Error('GM_xmlhttpRequest 超时')),
        });
      } catch (err) { reject(err); }
    });
  }

  // aweme.snssdk.com/aweme/v1/play 是 302 跳 CDN 的播放入口：浏览器直接 fetch 必被 CORS 拦（服务端不回 ACAO），必须走 GM
  const AWEME_PLAY_API_RE = /^https?:\/\/aweme\.snssdk\.com\/aweme\/v1\/play/i;

  async function fetchBlobWithProgress(url, onProgress) {
    if (AWEME_PLAY_API_RE.test(String(url || ''))) {
      return await fetchBlobViaGM(url, onProgress);
    }
    let firstErr = null;
    if (typeof fetch === 'function') {
      try {
        // 同源页面发起的 fetch 会自动带 Referer: https://www.douyin.com/（CDN 必须校验）
        const res = await fetch(url);
        if (res.ok) {
          const total = Number(res.headers.get('content-length')) || 0;
          if (res.body && typeof res.body.getReader === 'function' && onProgress) {
            const reader = res.body.getReader();
            const chunks = [];
            let loaded = 0;
            for (;;) {
              const step = await reader.read();
              if (step.done) break;
              chunks.push(step.value);
              loaded += step.value.length;
              try { onProgress(loaded, total); } catch (_) {}
            }
            const type = res.headers.get('content-type') || 'application/octet-stream';
            return new Blob(chunks, { type });
          }
          return await res.blob();
        }
        firstErr = new Error('HTTP ' + res.status);
      } catch (err) { firstErr = err; }
    }
    // 兜底：跨域被拦的资源改走 GM_xmlhttpRequest（GM 请求不带 Origin/Referer）
    try {
      return await fetchBlobViaGM(url, onProgress);
    } catch (_) {
      throw firstErr || new Error('下载失败');
    }
  }

  function saveBlob(blob, filename) {
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    a.style.display = 'none';
    (document.body || document.documentElement).appendChild(a);
    try { a.click(); } catch (_) {}
    setTimeout(() => {
      try { a.remove(); } catch (_) {}
      try { URL.revokeObjectURL(objectUrl); } catch (_) {}
    }, 60000);
  }

  async function downloadVideo(media) {
    const cfg = loadConfig();
    const src = selectVideoSource(media.video && media.video.sources, cfg.video_quality);
    let url = src && src.url ? src.url : '';
    if (!url) {
      const v = pickActiveVideo();
      url = v && (v.currentSrc || v.src) || '';
    }
    if (!url) throw new Error('没找到可下载的视频地址');
    const name = buildVideoFilename(media);
    const toast = showToast({ text: '准备下载视频…', sticky: true });
    try {
      const blob = await fetchBlobWithProgress(url, (loaded, total) => {
        if (total) toast.setText('正在下载视频 ' + Math.floor((loaded / total) * 100) + '%（' + formatBytes(loaded) + ' / ' + formatBytes(total) + '）');
        else toast.setText('正在下载视频 ' + formatBytes(loaded));
      });
      saveBlob(blob, name);
      if (media.id) { historyAdd(media, 'video', 1); refreshMenuSub(); }
      toast.finish('success', '视频已保存：' + name);
    } catch (err) {
      toast.finish('error', '视频下载失败：' + ((err && err.message) || err));
    }
  }

  async function downloadImages(media) {
    const cfg = loadConfig();
    const imgs = media.images || [];
    if (!imgs.length) throw new Error('这个作品没有图片');
    const total = imgs.length;
    const toast = showToast({ text: '准备下载图集（共 ' + total + ' 张）…', sticky: true });
    let ok = 0;
    const failed = [];
    for (let i = 0; i < total; i += 1) {
      const img = imgs[i] || {};
      const url = pickImageUrl(img.urls, cfg.image_format);
      if (!url) { failed.push(i + 1); continue; }
      const ext = /\.webp(\?|$)/i.test(url) ? 'webp' : 'jpg';
      const name = buildImageFilename(media, i, ext);
      toast.setText('正在下载图集 ' + (i + 1) + '/' + total + '：' + clampText(name, 34));
      try {
        const blob = await fetchBlobWithProgress(url, null);
        saveBlob(blob, name);
        ok += 1;
      } catch (_) {
        failed.push(i + 1);
      }
      if (i < total - 1) await sleep(120);
    }
    if (ok > 0 && !failed.length) { historyAdd(media, 'images', ok); refreshMenuSub(); }
    if (failed.length) toast.finish('error', '图集完成：成功 ' + ok + ' 张，失败 ' + failed.length + ' 张（第 ' + failed.join('、') + ' 张）');
    else toast.finish('success', '图集已保存 ' + ok + ' 张');
  }

  function legacyCopyText(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
      (document.body || document.documentElement).appendChild(ta);
      ta.focus();
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      try { ta.remove(); } catch (_) {}
      return ok;
    } catch (_) { return false; }
  }

  async function copyTextToClipboard(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        const attempt = navigator.clipboard.writeText(text).then(() => true, () => false);
        const copied = await Promise.race([attempt, sleep(1500).then(() => false)]);
        if (copied) return true;
      }
    } catch (_) {}
    return legacyCopyText(text);
  }

  async function copyDirectLink() {
    closeMenu();
    const media = await resolveCurrentMedia({ tries: 2 });
    if (!media) { showToast({ text: '未找到当前作品', kind: 'error' }); return; }
    const cfg = loadConfig();
    let text = '';
    if (media.kind === 'images') {
      text = media.images.map((img) => pickImageUrl(img.urls, cfg.image_format)).filter(Boolean).join('\n');
    } else {
      const src = selectVideoSource(media.video && media.video.sources, cfg.video_quality);
      text = (src && src.url) || '';
      if (!text) {
        const v = pickActiveVideo();
        text = v && (v.currentSrc || v.src) || '';
      }
    }
    if (!text) { showToast({ text: '没有可复制的直链', kind: 'error' }); return; }
    const copied = await copyTextToClipboard(text);
    if (copied) {
      showToast({ text: media.kind === 'images' ? ('已复制 ' + media.images.length + ' 条图片直链') : '已复制视频直链', kind: 'success' });
    } else {
      showToast({ text: '复制失败：浏览器没有允许写剪贴板', kind: 'error' });
    }
  }

  async function handleDownloadClick() {
    if (state.busy) { showToast({ text: '正在下载中，请稍候…' }); return; }
    state.busy = true;
    closeMenu();
    try {
      const media = await resolveCurrentMedia();
      if (!media) { showToast({ text: '未找到当前作品：请打开某个视频或图集页面后再试', kind: 'error', duration: 5000 }); return; }
      const cfg = loadConfig();
      if (cfg.dedupe && media.id && historyHas(media.id)) {
        const rec = historyGet(media.id) || {};
        const when = rec.t ? formatDateHuman(rec.t / 1000) : '';
        showToast({ text: '已下载过，跳过：' + clampText(media.desc || media.id, 24) + (when ? '（' + when + '）' : ''), duration: 4500 });
        return;
      }
      if (media.kind === 'images') await downloadImages(media);
      else await downloadVideo(media);
    } catch (err) {
      showToast({ text: '下载失败：' + ((err && err.message) || err), kind: 'error', duration: 5000 });
    } finally {
      state.busy = false;
    }
  }


  // ---------------------------------------------------------------- 界面

  const state = { busy: false, lastHref: '', ui: null, selecting: false, selected: new Set() };

  const SAMPLE_PREVIEW_MEDIA = {
    id: '7300000000000000000',
    desc: '示例文案',
    dateStr: '20260101',
    tags: ['话题A', '话题B'],
    author: { nickname: '示例作者', uniqueId: 'douyin123', shortId: '123456' },
    kind: 'video',
  };

  const STYLE_TEXT = `
* { box-sizing: border-box; }
.dydl-dock { position: fixed; right: 14px; top: 44%; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif; }
.dydl-fab { width: 46px; height: 46px; border-radius: 50%; border: 1px solid rgba(255,255,255,.3); background: rgba(22,24,35,.9); color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 16px rgba(0,0,0,.32); padding: 0; margin: 0; transition: background .15s ease, transform .15s ease; }
.dydl-fab:hover { background: #fe2c55; transform: scale(1.06); }
.dydl-fab:active { transform: scale(.95); }
.dydl-menu { position: absolute; right: 56px; top: 50%; transform: translateY(-50%); width: 236px; background: #fff; border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,.24); padding: 8px; color: #161823; }
.dydl-menu[hidden] { display: none; }
.dydl-menu-head { padding: 6px 8px 8px; border-bottom: 1px solid #f0f1f4; margin-bottom: 6px; }
.dydl-menu-title { display: block; font-size: 14px; font-weight: 600; line-height: 1.3; }
.dydl-menu-sub { display: block; margin-top: 3px; font-size: 12px; color: #8a8f99; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dydl-item { width: 100%; border: 0; background: transparent; display: block; padding: 9px 10px; border-radius: 8px; font-size: 13.5px; color: #161823; cursor: pointer; text-align: left; line-height: 1.3; margin: 0; font-family: inherit; }
.dydl-item:hover { background: #f2f3f5; }
.dydl-item-primary { color: #fe2c55; font-weight: 600; }
.dydl-toasts { position: fixed; left: 50%; bottom: 44px; transform: translateX(-50%); z-index: 2147483001; display: flex; flex-direction: column; align-items: center; gap: 8px; pointer-events: none; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif; }
.dydl-toasts.sel-up { bottom: 96px; }
.dydl-toast { max-width: 480px; background: rgba(22,24,35,.92); color: #fff; padding: 10px 16px; border-radius: 10px; font-size: 13px; line-height: 1.4; box-shadow: 0 6px 20px rgba(0,0,0,.25); word-break: break-all; animation: dydl-in .18s ease-out; transition: opacity .2s ease; }
.dydl-toast.success { background: rgba(22,120,60,.95); }
.dydl-toast.error { background: rgba(190,45,45,.95); }
.dydl-toast-out { opacity: 0; }
@keyframes dydl-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
.dydl-mask { position: fixed; inset: 0; background: rgba(0,0,0,.45); z-index: 2147483002; display: flex; align-items: center; justify-content: center; padding: 20px; }
.dydl-dialog { width: 580px; max-width: 100%; max-height: 88vh; overflow: auto; background: #fff; border-radius: 14px; padding: 18px 20px 16px; box-shadow: 0 20px 60px rgba(0,0,0,.35); color: #161823; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif; font-size: 13.5px; line-height: 1.5; text-align: left; }
.dydl-dlg-title { font-size: 16px; font-weight: 600; margin: 0 0 14px; display: flex; justify-content: space-between; align-items: center; }
.dydl-x { border: 0; background: transparent; font-size: 20px; line-height: 1; cursor: pointer; color: #8a8f99; padding: 2px 6px; border-radius: 6px; }
.dydl-x:hover { background: #f2f3f5; color: #161823; }
.dydl-row { display: flex; gap: 12px; align-items: flex-start; margin-bottom: 12px; }
.dydl-row > label { width: 92px; flex: none; color: #555b66; padding-top: 7px; font-size: 13px; }
.dydl-grow { flex: 1; min-width: 0; }
.dydl-input, .dydl-select { width: 100%; border: 1px solid #d8dbe0; border-radius: 8px; padding: 7px 10px; font-size: 13px; color: #161823; background: #fff; font-family: inherit; margin: 0; }
.dydl-hint { font-size: 12px; color: #8a8f99; line-height: 1.7; margin-top: 5px; word-break: break-all; }
.dydl-chip { display: inline-block; background: #f2f3f5; border-radius: 5px; padding: 0 5px; margin: 0 3px 3px 0; font-size: 11.5px; color: #555b66; }
.dydl-check { display: flex; align-items: center; gap: 8px; padding-top: 7px; cursor: pointer; user-select: none; }
.dydl-check input { width: 15px; height: 15px; margin: 0; accent-color: #fe2c55; }
.dydl-btn { border: 1px solid #d8dbe0; background: #fff; border-radius: 8px; padding: 7px 14px; cursor: pointer; font-size: 13px; color: #161823; font-family: inherit; margin: 0; }
.dydl-btn:hover { background: #f7f8fa; }
.dydl-btn-primary { background: #fe2c55; border-color: #fe2c55; color: #fff; }
.dydl-btn-primary:hover { background: #e0264c; }
.dydl-btn-sm { padding: 4px 10px; font-size: 12px; }
.dydl-btns { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
.dydl-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.dydl-table th, .dydl-table td { text-align: left; padding: 5px 6px; border-bottom: 1px solid #f0f1f4; white-space: nowrap; }
.dydl-table th { color: #8a8f99; font-weight: 500; }
.dydl-table tr.sel td { background: #fff0f3; color: #161823; }
.dydl-kv { display: grid; grid-template-columns: 76px 1fr; gap: 4px 10px; font-size: 13px; margin: 0 0 10px; }
.dydl-kv dt { color: #8a8f99; }
.dydl-kv dd { margin: 0; word-break: break-all; }
.dydl-pre { background: #f7f8fa; border-radius: 8px; padding: 8px 10px; font-size: 11px; line-height: 1.5; max-height: 200px; overflow: auto; white-space: pre-wrap; word-break: break-all; margin: 6px 0 0; }
.dydl-section-title { font-weight: 600; margin: 12px 0 6px; font-size: 13px; }
.dydl-raw-summary { cursor: pointer; font-size: 12px; color: #555b66; margin-top: 10px; }
.dydl-btn[disabled] { opacity: .45; cursor: default; }
.dydl-dialog-wide { width: 720px; }
.dydl-hist-tools { display: flex; gap: 10px; align-items: center; margin: 0 0 10px; }
.dydl-hist-tools .dydl-input { flex: 1; min-width: 0; }
.dydl-hist-list { max-height: 48vh; overflow: auto; border: 1px solid #f0f1f4; border-radius: 10px; }
.dydl-hist-row { display: flex; gap: 10px; padding: 8px 10px; border-bottom: 1px solid #f0f1f4; align-items: center; }
.dydl-hist-row:last-child { border-bottom: 0; }
.dydl-hist-badge { flex: none; font-size: 11px; line-height: 1.5; padding: 1px 6px; border-radius: 4px; background: #fff0f3; color: #fe2c55; white-space: nowrap; }
.dydl-hist-badge.images { background: #eaf4ff; color: #1c7ed6; }
.dydl-hist-main { flex: 1; min-width: 0; }
.dydl-hist-desc { font-size: 13px; line-height: 1.4; color: #161823; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
.dydl-hist-desc:hover { color: #fe2c55; text-decoration: underline; }
.dydl-hist-meta { margin-top: 2px; font-size: 11.5px; line-height: 1.4; color: #8a8f99; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dydl-hist-time { flex: none; font-size: 12px; color: #8a8f99; white-space: nowrap; }
.dydl-hist-act { flex: none; display: flex; gap: 6px; }
.dydl-empty { padding: 28px 10px; text-align: center; color: #8a8f99; font-size: 13px; }
.dydl-pager { display: flex; align-items: center; justify-content: center; gap: 10px; margin-top: 10px; font-size: 12.5px; color: #555b66; }
.dydl-selbar { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%); z-index: 2147483000; display: flex; align-items: center; gap: 8px; background: #161823; color: #fff; padding: 8px 12px; border-radius: 999px; box-shadow: 0 8px 24px rgba(0,0,0,.35); font-size: 13px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif; }
.dydl-selbar[hidden] { display: none; }
.dydl-selcount { padding: 0 6px; white-space: nowrap; }
.dydl-selbar .dydl-btn { border-radius: 999px; padding: 5px 12px; font-size: 12.5px; background: #2a2d3a; border-color: #41465a; color: #fff; white-space: nowrap; flex: none; }
.dydl-selbar .dydl-btn:hover { background: #363a49; }
.dydl-selbar .dydl-btn-primary { background: #fe2c55; border-color: #fe2c55; color: #fff; }
.dydl-selbar .dydl-btn-primary:hover { background: #e0264c; }
`;

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const key of Object.keys(attrs)) {
        const val = attrs[key];
        if (key === 'class') node.className = val;
        else if (key === 'text') node.textContent = val;
        else if (key.slice(0, 2) === 'on' && typeof val === 'function') node.addEventListener(key.slice(2).toLowerCase(), val);
        else if (val === true) node.setAttribute(key, '');
        else if (val !== false && val != null) node.setAttribute(key, String(val));
      }
    }
    const list = Array.isArray(children) ? children : [children];
    for (const child of list) {
      if (child == null || child === false) continue;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return node;
  }

  function ensureRoot() {
    if (state.ui && state.ui.host && state.ui.host.isConnected) return state.ui;
    let host = document.getElementById('dydl-root');
    if (!host) {
      host = document.createElement('div');
      host.id = 'dydl-root';
      host.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483000;';
      (document.body || document.documentElement).appendChild(host);
    }
    const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' + STYLE_TEXT + '</style>' +
      '<div class="dydl-dock">' +
        '<button class="dydl-fab" type="button" title="抖音下载" aria-label="抖音下载">' +
          '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"></path><path d="m7 10 5 5 5-5"></path><path d="M5 20h14"></path></svg>' +
        '</button>' +
        '<div class="dydl-menu" hidden>' +
          '<div class="dydl-menu-head">' +
            '<span class="dydl-menu-title">抖音下载</span>' +
            '<span class="dydl-menu-sub">读取中…</span>' +
          '</div>' +
          '<button class="dydl-item dydl-item-primary" type="button" data-act="download">下载</button>' +
          '<button class="dydl-item" type="button" data-act="copy">复制直链</button>' +
          '<button class="dydl-item" type="button" data-act="details">详情</button>' +
          '<button class="dydl-item" type="button" data-act="history">历史记录</button>' +
          '<button class="dydl-item" type="button" data-act="select">选择作品（批量）（Alt+S）</button>' +
          '<button class="dydl-item" type="button" data-act="settings">设置</button>' +
        '</div>' +
      '</div>' +
      '<div class="dydl-selbar" hidden>' +
        '<span class="dydl-selcount">已选 0 个</span>' +
        '<button class="dydl-btn dydl-btn-primary" type="button" data-selact="download">下载选中</button>' +
        '<button class="dydl-btn" type="button" data-selact="all">全选</button>' +
        '<button class="dydl-btn" type="button" data-selact="clear">清空</button>' +
        '<button class="dydl-btn" type="button" data-selact="exit">退出</button>' +
      '</div>' +
      '<div class="dydl-toasts"></div>' +
      '<div class="dydl-modal-layer"></div>';

    const fab = shadow.querySelector('.dydl-fab');
    const menu = shadow.querySelector('.dydl-menu');
    fab.addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(); });
    menu.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      if (act === 'download') handleDownloadClick();
      else if (act === 'copy') copyDirectLink();
      else if (act === 'details') openDetails();
      else if (act === 'history') openHistory();
      else if (act === 'select') { closeMenu(); setSelectMode(!state.selecting); }
      else if (act === 'settings') openSettings();
    });
    const selbar = shadow.querySelector('.dydl-selbar');
    selbar.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-selact]') : null;
      if (!btn) return;
      const act = btn.getAttribute('data-selact');
      if (act === 'download') downloadSelected();
      else if (act === 'all') selectAllCards();
      else if (act === 'clear') { state.selected = new Set(); decorateCards(); updateSelBar(); }
      else if (act === 'exit') setSelectMode(false);
    });

    state.ui = {
      host,
      shadow,
      fab,
      menu,
      selbar,
      selCount: shadow.querySelector('.dydl-selcount'),
      toasts: shadow.querySelector('.dydl-toasts'),
      modalLayer: shadow.querySelector('.dydl-modal-layer'),
    };
    try { updateSelBar(); updateSelMenuItem(); if (state.selecting) decorateCards(); } catch (_) {}
    return state.ui;
  }

  function toggleMenu() {
    const ui = ensureRoot();
    if (ui.menu.hidden) openMenu(); else closeMenu();
  }

  function openMenu() {
    const ui = ensureRoot();
    ui.menu.hidden = false;
    refreshMenuSub();
  }

  function closeMenu() {
    const ui = state.ui;
    if (ui && ui.menu) ui.menu.hidden = true;
  }

  function currentStateMedia() {
    try {
      const aw = readPlayerAweme();
      if (!aw) return null;
      const media = normalizeAweme(aw);
      if (!media) return null;
      const urlInfo = parseAwemeIdFromUrl(location.href);
      if (urlInfo && urlInfo.id && media.id !== urlInfo.id) return null;
      return media;
    } catch (_) { return null; }
  }

  function refreshMenuSub() {
    const ui = state.ui;
    if (!ui || !ui.menu) return;
    const sub = ui.menu.querySelector('.dydl-menu-sub');
    const dlBtn = ui.menu.querySelector('[data-act="download"]');
    if (!sub || !dlBtn) return;
    const media = currentStateMedia();
    if (media) {
      const cfg = loadConfig();
      const done = cfg.dedupe && historyHas(media.id);
      const title = media.kind === 'images' ? ('图集 ' + media.images.length + ' 张') : '视频';
      sub.textContent = title + ' · ' + (media.author.nickname || '未知作者') + (done ? ' · 已下载过' : '');
      dlBtn.textContent = (media.kind === 'images' ? ('下载图集（' + media.images.length + ' 张）') : '下载视频') + (done ? '（已下载过，跳过）' : '');
    } else {
      const urlInfo = parseAwemeIdFromUrl(location.href);
      sub.textContent = urlInfo ? ('作品 ' + urlInfo.id) : '未识别到作品';
      dlBtn.textContent = '下载当前作品';
    }
  }

  function showToast(opts) {
    const options = opts || {};
    const ui = ensureRoot();
    const node = document.createElement('div');
    node.className = 'dydl-toast' + (options.kind ? ' ' + options.kind : '');
    node.textContent = options.text || '';
    ui.toasts.appendChild(node);
    let timer = null;
    const close = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      node.classList.add('dydl-toast-out');
      setTimeout(() => { try { node.remove(); } catch (_) {} }, 220);
    };
    const schedule = (ms) => { if (timer) clearTimeout(timer); timer = setTimeout(close, ms); };
    const api = {
      node,
      setText(text) { node.textContent = String(text == null ? '' : text); },
      finish(kind, text) {
        if (text != null) api.setText(text);
        node.className = 'dydl-toast ' + (kind || '');
        schedule(kind === 'error' ? 6000 : 3600);
      },
      close,
    };
    if (!options.sticky) schedule(options.duration || 3200);
    return api;
  }

  // ---------------------------------------------------------------- 选择模式 / 批量下载

  function cardAwemeId(a) {
    try {
      const href = String((a && a.getAttribute && a.getAttribute('href')) || '').trim();
      // 支持三种写法：/note/<id>、//www.douyin.com/note/<id>（图集卡片实际用的）、https://www.douyin.com/note/<id>
      const m = href.match(/^(?:(?:https?:)?\/\/(?:www\.)?douyin\.com)?\/(?:video|note)\/(\d{8,})/);
      return m ? m[1] : '';
    } catch (_) { return ''; }
  }

// 选择模式卡片样式（注入到页面 light DOM：作品卡在页面里，不在 shadow 内）
  const CARD_STYLE_TEXT = [
    'a.dydl-selcard { position: relative !important; }',
    'a.dydl-selcard .dydl-selbox { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 5; width: 32px; height: 32px; border-radius: 50%; border: 2px solid #fff; background: rgba(0,0,0,.35); display: flex; align-items: center; justify-content: center; color: transparent; font-size: 18px; line-height: 1; pointer-events: none; box-sizing: border-box; box-shadow: 0 2px 10px rgba(0,0,0,.35); }',
    'a.dydl-selcard.dydl-picked .dydl-selbox { background: #fe2c55; border-color: #fe2c55; color: #fff; }',
    'a.dydl-selcard.dydl-picked img { opacity: .82; }'
  ].join('\n');
  function ensureCardStyle() {
    if (document.getElementById('dydl-card-style')) return;
    try {
      const st = document.createElement('style');
      st.id = 'dydl-card-style';
      st.textContent = CARD_STYLE_TEXT;
      (document.head || document.documentElement).appendChild(st);
    } catch (_) {}
  }

  function decorateCards() {
    if (!state.selecting) return;
    ensureCardStyle();
    let list = [];
    try { list = Array.from(document.querySelectorAll('a[href*="/video/"], a[href*="/note/"]')); } catch (_) {}
    for (const a of list) {
      const id = cardAwemeId(a);
      if (!id) continue;
      const cover = a.querySelector('img, video');
      if (!cover) continue;
      let box = a.querySelector('.dydl-selbox');
      if (!a.classList.contains('dydl-selcard') || !box) {
        a.classList.add('dydl-selcard');
        a.setAttribute('data-dydl-id', id);
        if (!box) {
          box = document.createElement('span');
          box.className = 'dydl-selbox';
          box.textContent = '✓';
          a.appendChild(box);
        }
      }
      // 勾选圈对准封面图（视频画面）正中，而不是整张卡片（含下方文案）的正中
      if (box) {
        try {
          const ar = a.getBoundingClientRect();
          const cr = cover.getBoundingClientRect();
          if (cr.width > 0 && cr.height > 0) {
            const left = Math.round(cr.left - ar.left + cr.width / 2) + 'px';
            const top = Math.round(cr.top - ar.top + cr.height / 2) + 'px';
            if (box.style.left !== left) box.style.left = left;
            if (box.style.top !== top) box.style.top = top;
          }
        } catch (_) {}
      }
      a.classList.toggle('dydl-picked', state.selected.has(id));
    }
  }

  function undecorateCards() {
    try {
      for (const a of Array.from(document.querySelectorAll('a.dydl-selcard'))) {
        a.classList.remove('dydl-selcard', 'dydl-picked');
        a.removeAttribute('data-dydl-id');
        const b = a.querySelector('.dydl-selbox');
        if (b) b.remove();
      }
    } catch (_) {}
  }

  function updateSelBar() {
    const ui = state.ui;
    if (!ui) return;
    if (ui.selbar) ui.selbar.hidden = !state.selecting;
    if (ui.selCount) ui.selCount.textContent = '已选 ' + state.selected.size + ' 个';
  }

  function updateSelMenuItem() {
    const ui = state.ui;
    if (!ui || !ui.menu) return;
    const btn = ui.menu.querySelector('[data-act="select"]');
    if (btn) btn.textContent = state.selecting ? '退出选择模式（Alt+S）' : '选择作品（批量）（Alt+S）';
  }

  function pauseCardVideos() {
    try {
      for (const v of Array.from(document.querySelectorAll('a[href*="/video/"] video, a[href*="/note/"] video'))) {
        try { v.pause(); } catch (_) {}
      }
    } catch (_) {}
  }

  function setSelectMode(on) {
    state.selecting = !!on;
    if (state.selecting) { decorateCards(); pauseCardVideos(); }
    else undecorateCards();
    if (!state.selecting) state.selected = new Set();
    updateSelBar();
    updateSelMenuItem();
    if (state.ui && state.ui.toasts) state.ui.toasts.classList.toggle('sel-up', state.selecting);
    if (state.selecting) showToast({ text: '选择模式：点作品封面勾选，再点底部「下载选中」（Alt+S 退出）', duration: 4200 });
    else showToast({ text: '已退出选择模式', duration: 1800 });
  }

  function togglePick(id) {
    if (!id) return;
    if (state.selected.has(id)) state.selected.delete(id); else state.selected.add(id);
    decorateCards();
    updateSelBar();
  }

  function selectAllCards() {
    try {
      for (const a of Array.from(document.querySelectorAll('a.dydl-selcard'))) {
        const id = a.getAttribute('data-dydl-id');
        if (id) state.selected.add(id);
      }
    } catch (_) {}
    decorateCards();
    updateSelBar();
  }

  // 分享页只有一条 play 地址（默认 ratio=720p），按清晰度偏好改写 ratio（分享接口最高 1080p）
  function applyShareRatio(media, cfg) {
    const q = cfg && cfg.video_quality;
    const ratio = q === '540' ? '540p' : (q === '720' ? '720p' : '1080p');
    try {
      for (const s of ((media && media.video && media.video.sources) || [])) {
        if (!s || !s.url) continue;
        if (/[?&]ratio=/.test(s.url)) s.url = s.url.replace(/([?&]ratio=)[^&]*/, '$1' + ratio);
      }
    } catch (_) {}
    return media;
  }

  async function downloadSelected() {
    if (state.busy) { showToast({ text: '正在下载中，请稍候…' }); return; }
    const ids = Array.from(state.selected);
    if (!ids.length) { showToast({ text: '还没选中任何作品：先点一下要下载的作品封面' }); return; }
    const cfg = loadConfig();
    state.busy = true;
    let ok = 0;
    let skipped = 0;
    let failed = 0;
    const reasons = { blocked: 0, notexist: 0, network: 0, nogm: 0, nodata: 0, download: 0 };
    let blockedStreak = 0;
    const toast = showToast({ text: '批量下载：准备中…（共 ' + ids.length + ' 个）', sticky: true });
    try {
      for (let i = 0; i < ids.length; i += 1) {
        const id = ids[i];
        toast.setText('批量下载 ' + (i + 1) + '/' + ids.length + '：' + id);
        if (cfg.dedupe && historyHas(id)) { skipped += 1; continue; }
        // 连续请求分享页容易被抖音反爬盯上，每个作品之间留 0.35–0.65 秒间隔
        if (i > 0) await sleep(350 + Math.floor(Math.random() * 300));
        let media = null;
        try { media = await fetchShareAweme(id); } catch (_) { media = null; }
        if (!media) {
          failed += 1;
          const why = lastShareFail || 'nodata';
          if (why === 'blocked') {
            reasons.blocked += 1;
            blockedStreak += 1;
            showToast({ text: '取不到作品数据（被抖音验证拦截），已跳过：' + id, kind: 'error' });
            if (blockedStreak >= 2) {
              toast.setText('连续触发抖音验证，等待 5 秒后继续…');
              await sleep(5000);
              blockedStreak = 0;
            }
          } else {
            blockedStreak = 0;
            if (why === 'notexist') { reasons.notexist += 1; showToast({ text: '取不到作品数据（作品不存在或已删除），已跳过：' + id, kind: 'error' }); }
            else if (why === 'network') { reasons.network += 1; showToast({ text: '取不到作品数据（网络失败），已跳过：' + id, kind: 'error' }); }
            else if (why === 'nogm') { reasons.nogm += 1; showToast({ text: '取不到作品数据（GM 请求不可用），已跳过：' + id, kind: 'error' }); }
            else { reasons.nodata += 1; showToast({ text: '取不到作品数据，已跳过：' + id, kind: 'error' }); }
          }
          continue;
        }
        blockedStreak = 0;
        applyShareRatio(media, cfg);
        if (media.kind === 'images') await downloadImages(media);
        else await downloadVideo(media);
        if (historyHas(id)) ok += 1; else { failed += 1; reasons.download += 1; }
      }
      const detail = [];
      if (reasons.blocked) detail.push('验证拦截 ' + reasons.blocked);
      if (reasons.notexist) detail.push('作品不存在 ' + reasons.notexist);
      if (reasons.network) detail.push('网络失败 ' + reasons.network);
      if (reasons.nogm) detail.push('GM 不可用 ' + reasons.nogm);
      if (reasons.download) detail.push('下载失败 ' + reasons.download);
      if (reasons.nodata) detail.push('无数据 ' + reasons.nodata);
      toast.finish(failed ? 'error' : 'success', '批量下载完成：成功 ' + ok + ' 个' + (skipped ? '，已下载过跳过 ' + skipped + ' 个' : '') + (failed ? '，失败 ' + failed + ' 个（' + detail.join('、') + '）' : ''));
    } catch (err) {
      toast.finish('error', '批量下载中断：' + ((err && err.message) || err));
    } finally {
      state.busy = false;
    }
  }


  // ---------------------------------------------------------------- 设置 / 详情弹窗

  function openSettings() {
    closeMenu();
    const ui = ensureRoot();
    const cfg = loadConfig();
    const mask = el('div', { class: 'dydl-mask' });
    const cleanup = () => {
      try { mask.remove(); } catch (_) {}
      try { document.removeEventListener('keydown', onKey, true); } catch (_) {}
    };
    const onKey = (ev) => { if (ev && ev.key === 'Escape') cleanup(); };
    document.addEventListener('keydown', onKey, true);
    mask.addEventListener('click', (e) => { if (e.target === mask) cleanup(); });

    const dlg = el('div', { class: 'dydl-dialog' });
    const title = el('div', { class: 'dydl-dlg-title' });
    title.appendChild(el('span', { text: '抖音下载 · 设置' }));
    title.appendChild(el('button', { class: 'dydl-x', type: 'button', title: '关闭', text: '×', onclick: cleanup }));
    dlg.appendChild(title);

    // 文件名模板
    const tplInput = el('input', { class: 'dydl-input', type: 'text', spellcheck: 'false' });
    tplInput.value = cfg.filename_template;
    const preview = el('div', { class: 'dydl-hint' });
    const chips = el('div', { class: 'dydl-hint' });
    for (const [token, label] of TEMPLATE_FIELDS) {
      chips.appendChild(el('span', { class: 'dydl-chip', title: label, text: token + ' ' + label }));
    }
    const updatePreview = () => {
      try {
        const draft = normalizeConfig(Object.assign({}, cfg, { filename_template: tplInput.value || cfg.filename_template }));
        const sample = currentStateMedia() || SAMPLE_PREVIEW_MEDIA;
        if (sample.kind === 'images') preview.textContent = '示例：' + computeImageFilename(sample, 0, 'jpg', draft) + '（图集第 1 张）';
        else preview.textContent = '示例：' + computeVideoFilename(sample, draft);
      } catch (_) { preview.textContent = ''; }
    };
    tplInput.addEventListener('input', updatePreview);
    updatePreview();
    dlg.appendChild(el('div', { class: 'dydl-row' }, [
      el('label', { text: '文件名模板' }),
      el('div', { class: 'dydl-grow' }, [tplInput, chips, preview]),
    ]));

    // 视频清晰度
    const qualitySel = el('select', { class: 'dydl-select' });
    for (const [value, label] of QUALITY_OPTIONS) {
      const opt = el('option', { value }, label);
      if (value === cfg.video_quality) opt.selected = true;
      qualitySel.appendChild(opt);
    }
    dlg.appendChild(el('div', { class: 'dydl-row' }, [
      el('label', { text: '视频清晰度' }),
      el('div', { class: 'dydl-grow' }, [qualitySel]),
    ]));

    // 图集图片格式
    const formatSel = el('select', { class: 'dydl-select' });
    for (const [value, label] of IMAGE_FORMAT_OPTIONS) {
      const opt = el('option', { value }, label);
      if (value === cfg.image_format) opt.selected = true;
      formatSel.appendChild(opt);
    }
    dlg.appendChild(el('div', { class: 'dydl-row' }, [
      el('label', { text: '图集图片格式' }),
      el('div', { class: 'dydl-grow' }, [formatSel]),
    ]));

    // 下载去重
    const dedupeBox = el('input', { type: 'checkbox' });
    dedupeBox.checked = !!cfg.dedupe;
    dlg.appendChild(el('div', { class: 'dydl-row' }, [
      el('label', { text: '下载去重' }),
      el('div', { class: 'dydl-grow' }, [
        el('label', { class: 'dydl-check' }, [dedupeBox, el('span', { text: '已下载过的作品自动跳过（按作品 ID 记历史）' })]),
      ]),
    ]));

    // 下载历史
    const histInfo = el('span', { class: 'dydl-hint', style: 'margin-top:0', text: '已记录 ' + historyCount() + ' 条' });
    const clearBtn = el('button', {
      class: 'dydl-btn dydl-btn-sm',
      type: 'button',
      text: '清空历史记录',
      onclick: () => {
        historyClear();
        histInfo.textContent = '已记录 0 条';
        refreshMenuSub();
        showToast({ text: '已清空下载历史记录', kind: 'success' });
      },
    });
    dlg.appendChild(el('div', { class: 'dydl-row' }, [
      el('label', { text: '下载历史' }),
      el('div', { class: 'dydl-grow', style: 'display:flex;align-items:center;gap:10px' }, [histInfo, clearBtn]),
    ]));

    const saveBtn = el('button', {
      class: 'dydl-btn dydl-btn-primary',
      type: 'button',
      text: '保存设置',
      onclick: () => {
        saveConfig({
          filename_template: tplInput.value,
          video_quality: qualitySel.value,
          image_format: formatSel.value,
          dedupe: dedupeBox.checked,
        });
        showToast({ text: '设置已保存', kind: 'success' });
        cleanup();
        refreshMenuSub();
      },
    });
    dlg.appendChild(el('div', { class: 'dydl-btns' }, [
      el('button', { class: 'dydl-btn', type: 'button', text: '关闭', onclick: cleanup }),
      saveBtn,
    ]));

    mask.appendChild(dlg);
    ui.modalLayer.appendChild(mask);
  }

  // ---------------------------------------------------------------- 下载历史弹窗

  const HIST_PAGE_SIZE = 20;

  function historyList() {
    const history = loadHistory();
    return Object.keys(history)
      .map((id) => Object.assign({ id }, history[id] || {}))
      .sort((a, b) => (Number(b.t) || 0) - (Number(a.t) || 0));
  }

  function awemePageUrl(id, kind) {
    return 'https://www.douyin.com/' + (kind === 'images' ? 'note' : 'video') + '/' + String(id || '');
  }

  function openInNewTab(url) {
    try {
      const w = window.open(url, '_blank', 'noopener,noreferrer');
      if (w) { try { w.opener = null; } catch (_) {} }
    } catch (_) {}
  }

  function openHistory() {
    closeMenu();
    const ui = ensureRoot();
    const mask = el('div', { class: 'dydl-mask' });
    const cleanup = () => {
      try { mask.remove(); } catch (_) {}
      try { document.removeEventListener('keydown', onKey, true); } catch (_) {}
    };
    const onKey = (ev) => { if (ev && ev.key === 'Escape') cleanup(); };
    document.addEventListener('keydown', onKey, true);
    mask.addEventListener('click', (e) => { if (e.target === mask) cleanup(); });

    const dlg = el('div', { class: 'dydl-dialog dydl-dialog-wide' });
    const title = el('div', { class: 'dydl-dlg-title' });
    const titleText = el('span', { text: '抖音下载 · 下载历史' });
    title.appendChild(titleText);
    title.appendChild(el('button', { class: 'dydl-x', type: 'button', title: '关闭', text: '×', onclick: cleanup }));
    dlg.appendChild(title);

    const searchInput = el('input', { class: 'dydl-input', type: 'text', placeholder: '搜索：作者 / 文案 / 作品 ID', spellcheck: 'false' });
    const countSpan = el('span', { class: 'dydl-hint', style: 'margin-top:0;flex:none' });
    const clearBtn = el('button', {
      class: 'dydl-btn dydl-btn-sm',
      type: 'button',
      text: '清空历史',
      onclick: () => {
        if (!historyCount()) { showToast({ text: '下载历史已经是空的' }); return; }
        if (typeof confirm === 'function' && !confirm('确认清空全部下载历史？清空后已下载过的作品不会再被去重跳过。')) return;
        historyClear();
        refreshMenuSub();
        page = 0;
        render();
        showToast({ text: '已清空下载历史', kind: 'success' });
      },
    });
    dlg.appendChild(el('div', { class: 'dydl-hist-tools' }, [searchInput, countSpan, clearBtn]));

    const listBox = el('div', { class: 'dydl-hist-list' });
    dlg.appendChild(listBox);
    const pager = el('div', { class: 'dydl-pager' });
    dlg.appendChild(pager);
    dlg.appendChild(el('div', { class: 'dydl-btns' }, [
      el('button', { class: 'dydl-btn', type: 'button', text: '关闭', onclick: cleanup }),
    ]));

    let page = 0;

    const render = () => {
      const q = String(searchInput.value || '').trim().toLowerCase();
      const all = historyList();
      const rows = q ? all.filter((r) => (
        String(r.id).toLowerCase().indexOf(q) >= 0 ||
        String(r.a || '').toLowerCase().indexOf(q) >= 0 ||
        String(r.d || '').toLowerCase().indexOf(q) >= 0
      )) : all;
      const pageCount = Math.max(1, Math.ceil(rows.length / HIST_PAGE_SIZE));
      if (page >= pageCount) page = pageCount - 1;
      if (page < 0) page = 0;
      titleText.textContent = '抖音下载 · 下载历史（' + all.length + '）';
      countSpan.textContent = '共 ' + all.length + ' 条' + (q ? '，匹配 ' + rows.length + ' 条' : '');
      listBox.innerHTML = '';
      if (!rows.length) {
        listBox.appendChild(el('div', {
          class: 'dydl-empty',
          text: all.length ? '没有匹配的记录' : '还没有下载记录：下载一个视频或图集后，这里就会出现记录，点一下就能回到原作品。',
        }));
      } else {
        const slice = rows.slice(page * HIST_PAGE_SIZE, (page + 1) * HIST_PAGE_SIZE);
        for (const r of slice) {
          const isImgs = r.k === 'images';
          const openUrl = awemePageUrl(r.id, r.k);
          const badge = el('span', { class: 'dydl-hist-badge' + (isImgs ? ' images' : ''), text: isImgs ? ('图集 ' + (Number(r.n) || 0) + '张') : '视频' });
          const desc = el('div', {
            class: 'dydl-hist-desc',
            title: (r.d || r.id) + '（点击打开原作品）',
            text: r.d || '（无文案）',
            onclick: () => openInNewTab(openUrl),
          });
          const meta = el('div', { class: 'dydl-hist-meta', text: (r.a ? r.a + ' · ' : '') + 'ID ' + r.id });
          const main = el('div', { class: 'dydl-hist-main' }, [desc, meta]);
          const time = el('span', { class: 'dydl-hist-time', text: r.t ? formatDateHuman(Number(r.t) / 1000) : '' });
          const openBtn = el('button', { class: 'dydl-btn dydl-btn-sm', type: 'button', text: '打开', title: '在新标签页打开原作品', onclick: () => openInNewTab(openUrl) });
          const delBtn = el('button', {
            class: 'dydl-btn dydl-btn-sm',
            type: 'button',
            text: '删除',
            onclick: () => {
              const h = loadHistory();
              delete h[String(r.id)];
              saveHistory(h);
              refreshMenuSub();
              render();
            },
          });
          listBox.appendChild(el('div', { class: 'dydl-hist-row' }, [badge, main, time, el('div', { class: 'dydl-hist-act' }, [openBtn, delBtn])]));
        }
      }
      pager.innerHTML = '';
      if (pageCount > 1) {
        pager.appendChild(el('button', {
          class: 'dydl-btn dydl-btn-sm',
          type: 'button',
          text: '上一页',
          disabled: page <= 0,
          onclick: () => { if (page > 0) { page -= 1; render(); } },
        }));
        pager.appendChild(el('span', { text: '第 ' + (page + 1) + ' / ' + pageCount + ' 页' }));
        pager.appendChild(el('button', {
          class: 'dydl-btn dydl-btn-sm',
          type: 'button',
          text: '下一页',
          disabled: page >= pageCount - 1,
          onclick: () => { if (page < pageCount - 1) { page += 1; render(); } },
        }));
      }
    };

    searchInput.addEventListener('input', () => { page = 0; render(); });
    render();
    mask.appendChild(dlg);
    ui.modalLayer.appendChild(mask);
  }

  function openDetails() {
    closeMenu();
    resolveCurrentMedia({ tries: 2 }).then((media) => {
      if (!media) { showToast({ text: '未找到当前作品', kind: 'error' }); return; }
      renderDetailsDialog(media);
    });
  }

  function renderDetailsDialog(media) {
    const ui = ensureRoot();
    const cfg = loadConfig();
    const mask = el('div', { class: 'dydl-mask' });
    const cleanup = () => {
      try { mask.remove(); } catch (_) {}
      try { document.removeEventListener('keydown', onKey, true); } catch (_) {}
    };
    const onKey = (ev) => { if (ev && ev.key === 'Escape') cleanup(); };
    document.addEventListener('keydown', onKey, true);
    mask.addEventListener('click', (e) => { if (e.target === mask) cleanup(); });

    const dlg = el('div', { class: 'dydl-dialog' });
    const title = el('div', { class: 'dydl-dlg-title' });
    title.appendChild(el('span', { text: '作品详情' }));
    title.appendChild(el('button', { class: 'dydl-x', type: 'button', title: '关闭', text: '×', onclick: cleanup }));
    dlg.appendChild(title);

    const a = media.author || {};
    const rec = historyGet(media.id);
    const kv = el('dl', { class: 'dydl-kv' });
    const addKv = (k, v) => {
      kv.appendChild(el('dt', { text: k }));
      kv.appendChild(el('dd', { text: (v == null || v === '') ? '—' : String(v) }));
    };
    addKv('作品 ID', media.id);
    addKv('类型', media.kind === 'images' ? ('图集（' + media.images.length + ' 张）') : '视频');
    addKv('作者', (a.nickname || '—') + (a.uniqueId ? '（抖音号 ' + a.uniqueId + '）' : (a.shortId ? '（短 ID ' + a.shortId + '）' : '')));
    addKv('发布时间', formatDateHuman(media.createTime) || '—');
    if (media.kind !== 'images') addKv('时长', formatDurationMs(media.video.durationMs) || '—');
    if (media.stats && (media.stats.digg || media.stats.comment || media.stats.share || media.stats.collect)) {
      addKv('互动', '赞 ' + formatCount(media.stats.digg) + ' · 评 ' + formatCount(media.stats.comment) + ' · 藏 ' + formatCount(media.stats.collect) + ' · 转 ' + formatCount(media.stats.share));
    }
    addKv('文案', media.desc || '—');
    if (media.tags && media.tags.length) addKv('话题', media.tags.map((t) => '#' + t).join(' '));
    if (media.music && (media.music.title || media.music.author)) addKv('音乐', (media.music.title || '') + (media.music.author ? ' - ' + media.music.author : ''));
    addKv('下载历史', rec ? ('已下载过（' + formatDateHuman((rec.t || 0) / 1000) + '）') : '没有下载记录');
    dlg.appendChild(kv);

    if (media.kind !== 'images' && media.video.sources.length) {
      dlg.appendChild(el('div', { class: 'dydl-section-title', text: '视频档位（共 ' + media.video.sources.length + ' 个，✓ 为当前清晰度设置选中的档）' }));
      const best = selectVideoSource(media.video.sources, cfg.video_quality);
      const table = el('table', { class: 'dydl-table' });
      const trh = el('tr');
      for (const t of ['档位', '分辨率', '编码', '码率', '大小', '帧率']) trh.appendChild(el('th', { text: t }));
      table.appendChild(el('thead', null, trh));
      const tb = el('tbody');
      for (const s of media.video.sources) {
        const isBest = !!(best && s.url === best.url);
        const tr = el('tr', { class: isBest ? 'sel' : '' });
        tr.appendChild(el('td', { text: (isBest ? '✓ ' : '') + (s.gearName || '—') }));
        tr.appendChild(el('td', { text: (s.width || '?') + '×' + (s.height || '?') }));
        tr.appendChild(el('td', { text: s.isH265 ? 'H.265' : 'H.264' }));
        tr.appendChild(el('td', { text: formatBitrate(s.bitrate) || '—' }));
        tr.appendChild(el('td', { text: formatBytes(s.size) || '—' }));
        tr.appendChild(el('td', { text: s.fps ? s.fps + ' fps' : '—' }));
        tb.appendChild(tr);
      }
      table.appendChild(tb);
      dlg.appendChild(table);
    }

    if (media.kind === 'images') {
      dlg.appendChild(el('div', { class: 'dydl-section-title', text: '图集图片（' + media.images.length + ' 张）' }));
      const list = el('div', { class: 'dydl-hint' });
      media.images.forEach((img, i) => {
        list.appendChild(el('span', { class: 'dydl-chip', text: (i + 1) + '. ' + (img.width || '?') + '×' + (img.height || '?') }));
      });
      dlg.appendChild(list);
    }

    if (media.raw) {
      let rawText = '';
      try { rawText = JSON.stringify(media.raw, null, 2); } catch (_) { rawText = ''; }
      if (rawText.length > 60000) rawText = rawText.slice(0, 60000) + '\n…（已截断）';
      const details = el('details');
      details.appendChild(el('summary', { class: 'dydl-raw-summary', text: '原始数据（JSON）' }));
      details.appendChild(el('pre', { class: 'dydl-pre', text: rawText }));
      dlg.appendChild(details);
    }

    dlg.appendChild(el('div', { class: 'dydl-btns' }, [
      el('button', { class: 'dydl-btn', type: 'button', text: '关闭', onclick: cleanup }),
    ]));

    mask.appendChild(dlg);
    ui.modalLayer.appendChild(mask);
  }

  // ---------------------------------------------------------------- 启动

  let bootTimer = null;

  function tick() {
    if (state.lastHref !== location.href || !state.ui || !state.ui.host || !state.ui.host.isConnected) {
      state.lastHref = location.href;
      try {
        ensureRoot();
        refreshMenuSub();
      } catch (_) {}
    }
    if (state.selecting) { try { decorateCards(); } catch (_) {} }
  }

  function init() {
    try { ensureRoot(); } catch (_) { return; }
    try {
      if (typeof GM_registerMenuCommand === 'function') {
        GM_registerMenuCommand('抖音下载：打开设置', openSettings);
        GM_registerMenuCommand('抖音下载：打开下载历史', openHistory);
        GM_registerMenuCommand('抖音下载：清空下载历史', () => {
          historyClear();
          refreshMenuSub();
          showToast({ text: '已清空下载历史', kind: 'success' });
        });
      }
    } catch (_) {}
    document.addEventListener('pointerdown', (e) => {
      const ui = state.ui;
      if (!ui || !ui.menu || ui.menu.hidden) return;
      const path = (e && e.composedPath && e.composedPath()) || [];
      if (path.indexOf(ui.host) >= 0) return;
      closeMenu();
    }, true);
    // 选择模式：Alt+S 进入/退出；进入后点卡片勾选，悬停不触发预览播放，也不跳转
    const cardAnchorFromEvent = (e) => {
      const ui = state.ui;
      const path = (e && e.composedPath && e.composedPath()) || [];
      if (ui && ui.host && path.indexOf(ui.host) >= 0) return null;
      const t = e && e.target;
      return t && t.closest ? t.closest('a[href*="/video/"], a[href*="/note/"]') : null;
    };
    document.addEventListener('keydown', (e) => {
      if (!e || !e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      if (e.code !== 'KeyS' && String(e.key || '').toLowerCase() !== 's') return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return;
      const ui = state.ui;
      if (ui && ui.modalLayer && ui.modalLayer.childElementCount) return;
      e.preventDefault();
      e.stopPropagation();
      setSelectMode(!state.selecting);
    }, true);
    document.addEventListener('click', (e) => {
      if (!state.selecting) return;
      const a = cardAnchorFromEvent(e);
      if (!a) return;
      const id = cardAwemeId(a);
      if (!id) return;
      e.preventDefault();
      e.stopPropagation();
      togglePick(id);
    }, true);
    const blockCardPointer = (e) => {
      if (!state.selecting) return;
      if (cardAnchorFromEvent(e)) e.stopPropagation();
    };
    // 选择模式下阻断卡片上的所有指针/悬停事件：点击不跳转、悬停不挂预览视频
    for (const evt of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'dblclick', 'auxclick', 'pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove']) {
      document.addEventListener(evt, blockCardPointer, true);
    }
    // 兜底：选择模式下卡片里的任何视频一旦开始播放就立刻暂停
    document.addEventListener('play', (e) => {
      if (!state.selecting) return;
      const t = e && e.target;
      if (!t || !t.closest) return;
      if (!t.closest('a[href*="/video/"], a[href*="/note/"]')) return;
      try { t.pause(); } catch (_) {}
    }, true);
    if (!bootTimer) bootTimer = setInterval(tick, 900);
    tick();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();

  // 本地 Node 测试用（浏览器里没有 module 对象，不会走到这里）
  try {
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = {
        normalizeAweme,
        selectVideoSource,
        pickImageUrl,
        sanitizeFilename,
        buildTemplateContext,
        renderTemplate,
        computeVideoFilename,
        computeImageFilename,
        buildVideoFilename,
        buildImageFilename,
        parseAwemeIdFromUrl,
        extractRouterData,
        pickItemFromRouterData,
        isShareChallengePage,
        isShareNotExistPage,
        fetchShareAweme,
        getLastShareFail: () => lastShareFail,
        upgradePlayUrl,
        loadConfig,
        saveConfig,
        historyAdd,
        historyGet,
        historyHas,
        historyClear,
        historyCount,
        historyList,
        awemePageUrl,
        cardAwemeId,
        applyShareRatio,
      };
    }
  } catch (_) {}

})();
