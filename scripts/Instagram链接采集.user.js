// ==UserScript==
// @name         Instagram 主页链接采集
// @namespace    local.instagram-link-collector
// @version      1.2.0
// @updateURL   https://raw.githubusercontent.com/Nolan-0911/userscripts/main/scripts/Instagram%E9%93%BE%E6%8E%A5%E9%87%87%E9%9B%86.user.js
// @downloadURL https://raw.githubusercontent.com/Nolan-0911/userscripts/main/scripts/Instagram%E9%93%BE%E6%8E%A5%E9%87%87%E9%9B%86.user.js
// @description  按 Instagram 主页网格的实际展示顺序（从上到下、每行从左到右）自动滚动收集该用户所有帖子链接（图片、轮播、视频/Reels，每帖只输出一条主帖链接）；支持分批复制、复制全部、导出 TXT。
// @match        https://www.instagram.com/*
// @match        https://instagram.com/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  try {
    if (window.__iglinkCollectorLoaded) return;
    Object.defineProperty(window, '__iglinkCollectorLoaded', { value: true, configurable: true });
  } catch (_) {
    // 页面不允许定义属性时继续执行；后面仍有面板幂等检查。
  }

  // ---------- 配置 ----------
  const PANEL_ID = 'iglink-panel';
  const STYLE_ID = 'iglink-style';
  const BATCH_SIZE = 50;
  const STORAGE_PREFIX = 'iglink.v3.';
  const IDLE_LIMIT = 10;
  const SCROLL_STEP_RATIO = 0.85;
  const SCROLL_WAIT_MS = 1400;
  const SCROLL_JITTER_MS = 500;
  const SHORTCODE_RE = /^[A-Za-z0-9_-]{5,32}$/;

  const RESERVED_PATHS = new Set([
    'about', 'accounts', 'api', 'challenge', 'create', 'developer', 'direct',
    'directory', 'download', 'emails', 'explore', 'graphql', 'help', 'invites',
    'jobs', 'legal', 'lite', 'locations', 'login', 'messages', 'music',
    'notifications', 'oauth', 'p', 'press', 'privacy', 'reel', 'reels', 's',
    'saved', 'session', 'settings', 'shop', 'signup', 'stories', 'tags',
    'terms', 'tv', 'web', 'your_activity',
  ]);

  const TEXT = {
    zh: {
      title: 'Instagram 链接采集',
      start: '开始采集',
      pause: '暂停采集',
      copyBatch: `复制下 ${BATCH_SIZE} 条`,
      copyAll: '复制全部',
      exportTxt: '导出 TXT',
      clear: '清空',
      collapse: '收起',
      expand: '展开',
      collected: (n) => `已采集 ${n} 条`,
      copiedInfo: (sent, total) => `分批已复制 ${sent} / ${total}`,
      statusIdle: '点「开始采集」后按主页从上到下顺序收集链接',
      statusRunning: (idle) => `滚动采集中…（连续 ${idle}/${IDLE_LIMIT} 次无新内容）`,
      statusStoppedIdle: `已停止：连续 ${IDLE_LIMIT} 次没有新内容，可能到底了`,
      statusPaused: '已暂停',
      statusCopied: (from, to, total) => `已复制第 ${from}–${to} 条（共 ${total} 条）`,
      statusAllCopied: '全部链接都已复制过；可点「复制全部」重新复制',
      statusCopiedAll: (n) => `已复制全部 ${n} 条`,
      statusNothing: '还没有链接；先点「开始采集」',
      statusCopyFailed: '复制失败：请检查剪贴板权限，或点「导出 TXT」',
      statusExportFailed: '导出失败，请重试',
      statusExported: (n) => `已导出 ${n} 条到 TXT`,
      statusCleared: '已清空当前主页的采集结果',
      statusError: (msg) => `采集出错：${msg}`,
      confirmClear: (name, n) => `确定清空 @${name} 已采集的 ${n} 条链接？`,
    },
  };
  const T = TEXT.zh;

  const CSS = `
#iglink-panel {
  --ig-bg: #ffffff;
  --ig-fg: #0f1419;
  --ig-sub: #5b6570;
  --ig-border: rgba(15, 20, 25, 0.16);
  --ig-btn-bg: #f2f4f7;
  --ig-btn-hover: #e5e9ee;
  --ig-primary-bg: #0064c8;
  --ig-primary-hover: #0053a6;
  --ig-primary-fg: #ffffff;
  --ig-ok: #067647;
  --ig-error: #b42318;
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483000;
  box-sizing: border-box;
  width: 258px;
  max-width: calc(100vw - 24px);
  background: var(--ig-bg);
  color: var(--ig-fg);
  border: 1px solid var(--ig-border);
  border-radius: 14px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
  font: 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  text-align: left;
  direction: ltr;
  letter-spacing: 0;
  text-transform: none;
}
#iglink-panel *,
#iglink-panel *::before,
#iglink-panel *::after {
  box-sizing: border-box;
}
#iglink-panel .iglink-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
}
#iglink-panel .iglink-heading {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
#iglink-panel .iglink-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ig-fg);
  white-space: nowrap;
}
#iglink-panel .iglink-user {
  font-size: 11px;
  line-height: 1.3;
  color: var(--ig-sub);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#iglink-panel .iglink-collapse {
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ig-sub);
  font: inherit;
  font-size: 16px;
  line-height: 24px;
  cursor: pointer;
}
#iglink-panel .iglink-collapse:hover {
  background: var(--ig-btn-bg);
  color: var(--ig-fg);
}
#iglink-panel .iglink-body {
  padding: 0 12px 12px;
}
#iglink-panel .iglink-count {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--ig-fg);
}
#iglink-panel .iglink-sub {
  margin-top: 1px;
  font-size: 12px;
  line-height: 1.35;
  color: var(--ig-sub);
}
#iglink-panel .iglink-status {
  margin: 8px 0 10px;
  min-height: 36px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--ig-sub);
  word-break: break-word;
}
#iglink-panel .iglink-status.is-ok {
  color: var(--ig-ok);
}
#iglink-panel .iglink-status.is-error {
  color: var(--ig-error);
}
#iglink-panel .iglink-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
#iglink-panel .iglink-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
#iglink-panel .iglink-btn {
  width: 100%;
  min-height: 32px;
  margin: 0;
  padding: 6px 8px;
  border: 1px solid var(--ig-border);
  border-radius: 9px;
  background: var(--ig-btn-bg);
  color: var(--ig-fg);
  font: inherit;
  font-size: 12px;
  line-height: 1.25;
  text-align: center;
  cursor: pointer;
  appearance: none;
}
#iglink-panel .iglink-btn:hover:not(:disabled) {
  background: var(--ig-btn-hover);
}
#iglink-panel .iglink-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
#iglink-panel .iglink-primary {
  min-height: 34px;
  border-color: transparent;
  background: var(--ig-primary-bg);
  color: var(--ig-primary-fg);
  font-weight: 600;
}
#iglink-panel .iglink-primary:hover:not(:disabled) {
  background: var(--ig-primary-hover);
}
#iglink-panel .iglink-danger {
  color: var(--ig-error);
}
#iglink-panel .iglink-btn:focus-visible,
#iglink-panel .iglink-collapse:focus-visible {
  outline: 2px solid var(--ig-primary-bg);
  outline-offset: 1px;
}
#iglink-panel.iglink-panel-collapsed .iglink-body {
  display: none;
}
@media (prefers-color-scheme: dark) {
  #iglink-panel {
    --ig-bg: #1b1f24;
    --ig-fg: #f2f4f7;
    --ig-sub: #a7b0ba;
    --ig-border: rgba(255, 255, 255, 0.18);
    --ig-btn-bg: #2a3037;
    --ig-btn-hover: #353c44;
    --ig-primary-bg: #3b9dff;
    --ig-primary-hover: #62b1ff;
    --ig-primary-fg: #04121f;
    --ig-ok: #5ed39a;
    --ig-error: #ff9b92;
  }
  #iglink-panel {
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  }
}
@media (max-width: 420px) {
  #iglink-panel {
    right: 8px;
    bottom: 8px;
    width: min(258px, calc(100vw - 16px));
  }
}
`;

  // ---------- 运行时 ----------
  const runtime = {
    activeUser: null,
    states: new Map(),
    running: false,
    idleCount: 0,
    lastMessage: '',
    lastTone: '',
    ui: null,
  };
  let domScanTimer = 0;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function getProfileUsername() {
    const parts = location.pathname.split('/').filter(Boolean);
    if (!parts.length || parts.length > 2) return null;
    let name = parts[0];
    try {
      name = decodeURIComponent(name);
    } catch (_) {
      return null;
    }
    if (!/^[A-Za-z0-9._]{1,30}$/.test(name)) return null;
    if (RESERVED_PATHS.has(name.toLowerCase())) return null;
    if (parts.length === 2 && parts[1].toLowerCase() !== 'posts') return null;
    return name;
  }

  function formatLink(code) {
    return 'https://www.instagram.com/p/' + code + '/';
  }

  // ---------- 存储（links 的顺序就是主页网格从上到下的顺序） ----------
  function loadState(user) {
    const key = user.toLowerCase();
    if (runtime.states.has(key)) return runtime.states.get(key);

    let links = [];
    let sent = 0;
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + key);
      if (raw) {
        const data = JSON.parse(raw);
        if (data && Array.isArray(data.links)) {
          const seen = new Set();
          for (const item of data.links) {
            if (typeof item === 'string' && SHORTCODE_RE.test(item) && !seen.has(item)) {
              seen.add(item);
              links.push(item);
            }
          }
          if (Number.isInteger(data.sent)) {
            sent = Math.max(0, Math.min(data.sent, links.length));
          }
        }
      }
    } catch (_) {
      links = [];
      sent = 0;
    }

    const state = {
      user,
      links,
      set: new Set(links),
      sent,
      saveTimer: 0,
    };
    runtime.states.set(key, state);
    return state;
  }

  function saveState(state) {
    try {
      localStorage.setItem(
        STORAGE_PREFIX + state.user.toLowerCase(),
        JSON.stringify({ links: state.links, sent: state.sent })
      );
    } catch (_) {
      // 存储失败（如配额满）时不影响本次页面内使用。
    }
  }

  function scheduleSave(state) {
    if (state.saveTimer) clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => {
      state.saveTimer = 0;
      saveState(state);
    }, 250);
  }

  function flushStates() {
    for (const state of runtime.states.values()) {
      if (state.saveTimer) {
        clearTimeout(state.saveTimer);
        state.saveTimer = 0;
        saveState(state);
      }
    }
  }

  function addLinks(user, codes) {
    if (!user || !Array.isArray(codes) || !codes.length) return 0;
    const state = loadState(user);
    let added = 0;
    for (const raw of codes) {
      if (typeof raw !== 'string') continue;
      const code = raw.trim();
      if (!SHORTCODE_RE.test(code) || state.set.has(code)) continue;
      state.set.add(code);
      state.links.push(code);
      added++;
    }
    if (added) {
      scheduleSave(state);
      if (runtime.activeUser && runtime.activeUser.toLowerCase() === user.toLowerCase()) {
        refreshUI();
      }
    }
    return added;
  }

  // ---------- 按主页网格的实际视觉顺序扫描 ----------
  function parseAnchorCode(a) {
    let pathname = '';
    try {
      pathname = new URL(a.href, location.href).pathname;
    } catch (_) {
      return '';
    }
    const m = /^\/(?:[^/]+\/)?(?:p|reels?|tv)\/([A-Za-z0-9_-]+)\/?$/.exec(pathname);
    return m && SHORTCODE_RE.test(m[1]) ? m[1] : '';
  }

  function scanDom() {
    const user = runtime.activeUser;
    if (!user) return 0;
    const root = document.querySelector('main') || document.body;
    if (!root) return 0;

    // 同一个帖子可能对应多个覆盖链接，保留位置最靠上的那个锚点。
    const byCode = new Map();
    const anchors = root.querySelectorAll('a[href*="/p/"], a[href*="/reel/"], a[href*="/reels/"], a[href*="/tv/"]');
    for (const a of anchors) {
      if (a.closest('#' + PANEL_ID)) continue;
      const code = parseAnchorCode(a);
      if (!code) continue;
      const rect = a.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const prev = byCode.get(code);
      if (!prev || rect.top < prev.top - 0.5 || (Math.abs(rect.top - prev.top) <= 0.5 && rect.left < prev.left)) {
        byCode.set(code, { code, top: rect.top, left: rect.left });
      }
    }

    const entries = Array.from(byCode.values());
    // 从上到下排序，同一行再从左到右；位置相同则用 DOM 顺序兜底。
    entries.sort((a, b) => {
      if (Math.abs(a.top - b.top) > 0.5) return a.top - b.top;
      if (Math.abs(a.left - b.left) > 0.5) return a.left - b.left;
      return 0;
    });

    const codes = entries.map((entry) => entry.code);
    return codes.length ? addLinks(user, codes) : 0;
  }

  // ---------- 采集滚动 ----------
  async function startCollecting() {
    const user = runtime.activeUser;
    if (!user || runtime.running) return;
    runtime.running = true;
    runtime.idleCount = 0;
    runtime.lastMessage = '';
    runtime.lastTone = '';

    try {
      const state = loadState(user);
      if (!state.links.length && window.scrollY > 0) {
        window.scrollTo(0, 0);
        await sleep(500);
      }
    } catch (_) {}

    try {
      scanDom();
    } catch (_) {}
    refreshUI();

    try {
      while (runtime.running && runtime.activeUser === user) {
        const state = loadState(user);
        const beforeCount = state.links.length;
        const beforeHeight = document.documentElement.scrollHeight;
        const beforeY = window.scrollY;

        const step = Math.max(320, Math.round(window.innerHeight * SCROLL_STEP_RATIO));
        window.scrollBy(0, step);
        await sleep(SCROLL_WAIT_MS + Math.floor(Math.random() * SCROLL_JITTER_MS));
        if (!runtime.running || runtime.activeUser !== user) break;

        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 500) {
          window.scrollTo(0, document.documentElement.scrollHeight);
        }
        try {
          scanDom();
        } catch (_) {}

        const gained = state.links.length - beforeCount;
        const grew = document.documentElement.scrollHeight > beforeHeight;
        const moved = window.scrollY !== beforeY;

        if (gained > 0) {
          runtime.idleCount = 0;
        } else if (grew) {
          runtime.idleCount = Math.max(0, runtime.idleCount - 1);
        } else if (!moved || window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
          runtime.idleCount++;
        } else {
          runtime.idleCount++;
        }

        refreshUI();
        if (runtime.idleCount >= IDLE_LIMIT) {
          stopCollecting(T.statusStoppedIdle);
          break;
        }
      }
    } catch (err) {
      if (runtime.activeUser === user) {
        stopCollecting(T.statusError(err && err.message ? err.message : String(err)));
      }
    }
  }

  function stopCollecting(message) {
    runtime.running = false;
    if (message) {
      runtime.lastMessage = message;
      runtime.lastTone = '';
    }
    refreshUI();
  }

  function toggleCollect() {
    if (runtime.running) {
      stopCollecting(T.statusPaused);
      return;
    }
    startCollecting();
  }

  // ---------- 复制 / 导出 / 清空 ----------
  async function copyText(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }

  async function copyBatch() {
    const user = runtime.activeUser;
    if (!user) return;
    const state = loadState(user);
    const total = state.links.length;
    if (!total) {
      setMessage(T.statusNothing, 'error');
      return;
    }
    if (state.sent >= total) {
      setMessage(T.statusAllCopied);
      return;
    }
    const from = state.sent;
    const to = Math.min(total, from + BATCH_SIZE);
    const text = state.links.slice(from, to).map(formatLink).join('\n');
    const ok = await copyText(text);
    if (!ok) {
      setMessage(T.statusCopyFailed, 'error');
      return;
    }
    state.sent = to;
    if (state.saveTimer) {
      clearTimeout(state.saveTimer);
      state.saveTimer = 0;
    }
    saveState(state);
    setMessage(T.statusCopied(from + 1, to, total), 'success');
  }

  async function copyAll() {
    const user = runtime.activeUser;
    if (!user) return;
    const state = loadState(user);
    const total = state.links.length;
    if (!total) {
      setMessage(T.statusNothing, 'error');
      return;
    }
    const text = state.links.map(formatLink).join('\n');
    const ok = await copyText(text);
    if (!ok) {
      setMessage(T.statusCopyFailed, 'error');
      return;
    }
    setMessage(T.statusCopiedAll(total), 'success');
  }

  function exportTxt() {
    const user = runtime.activeUser;
    if (!user) return;
    const state = loadState(user);
    const total = state.links.length;
    if (!total) {
      setMessage(T.statusNothing, 'error');
      return;
    }
    try {
      const text = state.links.map(formatLink).join('\n') + '\n';
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'instagram_' + user.replace(/[^A-Za-z0-9._-]/g, '_') + '_links.txt';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setMessage(T.statusExported(total), 'success');
    } catch (_) {
      setMessage(T.statusExportFailed, 'error');
    }
  }

  function clearLinks() {
    const user = runtime.activeUser;
    if (!user) return;
    const state = loadState(user);
    if (!state.links.length) return;
    let ok = false;
    try {
      ok = window.confirm(T.confirmClear(user, state.links.length));
    } catch (_) {
      ok = false;
    }
    if (!ok) return;
    state.links = [];
    state.set.clear();
    state.sent = 0;
    if (state.saveTimer) {
      clearTimeout(state.saveTimer);
      state.saveTimer = 0;
    }
    saveState(state);
    runtime.lastMessage = T.statusCleared;
    runtime.lastTone = '';
    refreshUI();
  }

  function setMessage(text, tone) {
    runtime.lastMessage = text;
    runtime.lastTone = tone || '';
    refreshUI();
  }

  // ---------- 界面 ----------
  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function buildPanel() {
    const root = makeEl('div', 'iglink-panel');
    root.id = PANEL_ID;
    root.setAttribute('data-iglink', '1');

    const head = makeEl('div', 'iglink-head');
    const heading = makeEl('div', 'iglink-heading');
    const title = makeEl('span', 'iglink-title', T.title);
    const user = makeEl('span', 'iglink-user', '');
    heading.append(title, user);

    const collapse = makeEl('button', 'iglink-collapse', '−');
    collapse.type = 'button';
    collapse.dataset.act = 'collapse';
    collapse.title = T.collapse;
    collapse.setAttribute('aria-label', T.collapse);
    collapse.setAttribute('aria-expanded', 'true');
    head.append(heading, collapse);

    const body = makeEl('div', 'iglink-body');
    const count = makeEl('div', 'iglink-count', '');
    const sub = makeEl('div', 'iglink-sub', '');
    const status = makeEl('div', 'iglink-status', '');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    const actions = makeEl('div', 'iglink-actions');
    const toggle = makeEl('button', 'iglink-btn iglink-primary', T.start);
    toggle.type = 'button';
    toggle.dataset.act = 'toggle';

    const row1 = makeEl('div', 'iglink-row');
    const batch = makeEl('button', 'iglink-btn', T.copyBatch);
    batch.type = 'button';
    batch.dataset.act = 'batch';
    const all = makeEl('button', 'iglink-btn', T.copyAll);
    all.type = 'button';
    all.dataset.act = 'all';
    row1.append(batch, all);

    const row2 = makeEl('div', 'iglink-row');
    const exp = makeEl('button', 'iglink-btn', T.exportTxt);
    exp.type = 'button';
    exp.dataset.act = 'export';
    const clear = makeEl('button', 'iglink-btn iglink-danger', T.clear);
    clear.type = 'button';
    clear.dataset.act = 'clear';
    row2.append(exp, clear);

    actions.append(toggle, row1, row2);
    body.append(count, sub, status, actions);
    root.append(head, body);

    root.addEventListener('click', (event) => {
      const target = event.target;
      const btn = target && target.closest ? target.closest('button[data-act]') : null;
      if (!btn || !root.contains(btn)) return;
      const act = btn.dataset.act;
      if (act === 'collapse') {
        const willCollapse = !body.hidden;
        body.hidden = willCollapse;
        root.classList.toggle('iglink-panel-collapsed', willCollapse);
        collapse.textContent = willCollapse ? '+' : '−';
        collapse.title = willCollapse ? T.expand : T.collapse;
        collapse.setAttribute('aria-label', collapse.title);
        collapse.setAttribute('aria-expanded', String(!willCollapse));
      } else if (act === 'toggle') {
        toggleCollect();
      } else if (act === 'batch') {
        copyBatch();
      } else if (act === 'all') {
        copyAll();
      } else if (act === 'export') {
        exportTxt();
      } else if (act === 'clear') {
        clearLinks();
      }
    });

    return {
      root, title, user, collapse, body, count, sub, status,
      toggle, batch, all, export: exp, clear,
    };
  }

  function refreshUI() {
    const ui = runtime.ui;
    const user = runtime.activeUser;
    if (!ui || !user) return;
    const state = loadState(user);
    const total = state.links.length;
    const sent = Math.min(state.sent, total);
    const remaining = total - sent;

    ui.user.textContent = '@' + user;
    ui.count.textContent = T.collected(total);
    ui.sub.textContent = T.copiedInfo(sent, total);
    ui.toggle.textContent = runtime.running ? T.pause : T.start;
    ui.batch.disabled = remaining <= 0;
    ui.all.disabled = total === 0;
    ui.export.disabled = total === 0;
    ui.clear.disabled = total === 0;

    let text;
    let tone = '';
    if (runtime.running) {
      text = T.statusRunning(runtime.idleCount);
    } else {
      text = runtime.lastMessage || T.statusIdle;
      tone = runtime.lastTone || '';
    }
    ui.status.textContent = text;
    ui.status.classList.toggle('is-ok', tone === 'success');
    ui.status.classList.toggle('is-error', tone === 'error');
  }

  function mountUI() {
    if (!runtime.activeUser || !document.body) return;
    if (document.getElementById(PANEL_ID)) return;
    injectStyle();
    const ui = buildPanel();
    document.body.appendChild(ui.root);
    runtime.ui = ui;
    refreshUI();
    scheduleDomScan(400);
    setTimeout(() => {
      try {
        if (runtime.activeUser) scanDom();
      } catch (_) {}
    }, 1600);
  }

  function scheduleDomScan(delay) {
    if (domScanTimer) clearTimeout(domScanTimer);
    domScanTimer = setTimeout(() => {
      domScanTimer = 0;
      try {
        scanDom();
      } catch (_) {}
    }, delay);
  }

  function whenBody() {
    return new Promise((resolve) => {
      if (document.body) {
        resolve(document.body);
        return;
      }
      let observer = null;
      const done = () => {
        try {
          if (observer) observer.disconnect();
        } catch (_) {}
        resolve(document.body);
      };
      observer = new MutationObserver(() => {
        if (document.body) done();
      });
      try {
        observer.observe(document.documentElement, { childList: true, subtree: true });
      } catch (_) {}
      document.addEventListener('DOMContentLoaded', () => {
        if (document.body) done();
      }, { once: true });
    });
  }

  // ---------- 路由与生命周期 ----------
  function ensureMounted() {
    if (!runtime.activeUser) return;
    whenBody().then(() => {
      if (!runtime.activeUser) return;
      if (document.getElementById(PANEL_ID)) return;
      mountUI();
    });
  }

  function teardown() {
    runtime.running = false;
    runtime.activeUser = null;
    runtime.idleCount = 0;
    runtime.lastMessage = '';
    runtime.lastTone = '';
    runtime.ui = null;
    if (domScanTimer) {
      clearTimeout(domScanTimer);
      domScanTimer = 0;
    }
    const panel = document.getElementById(PANEL_ID);
    if (panel) panel.remove();
    const style = document.getElementById(STYLE_ID);
    if (style) style.remove();
  }

  function syncRoute() {
    const user = getProfileUsername();
    if (!user) {
      if (runtime.activeUser) teardown();
      return;
    }
    if (runtime.activeUser && runtime.activeUser.toLowerCase() === user.toLowerCase()) {
      if (!document.getElementById(PANEL_ID)) ensureMounted();
      return;
    }
    teardown();
    runtime.activeUser = user;
    loadState(user);
    ensureMounted();
  }

  function hookHistory() {
    const notify = () => {
      try {
        syncRoute();
      } catch (_) {}
    };
    try {
      const origPush = history.pushState;
      const origReplace = history.replaceState;
      history.pushState = function () {
        const ret = origPush.apply(this, arguments);
        notify();
        return ret;
      };
      history.replaceState = function () {
        const ret = origReplace.apply(this, arguments);
        notify();
        return ret;
      };
    } catch (_) {}
    window.addEventListener('popstate', notify);
    window.addEventListener('hashchange', notify);
  }

  function boot() {
    hookHistory();
    syncRoute();
  }

  window.addEventListener('pagehide', flushStates);
  boot();
})();