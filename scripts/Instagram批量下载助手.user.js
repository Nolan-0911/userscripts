// ==UserScript==
// @name         sssinstagram 批量下载助手
// @namespace    local.sssinstagram-batch
// @version      1.0.4
// @updateURL   https://raw.githubusercontent.com/Nolan-0911/userscripts/main/scripts/Instagram%E6%89%B9%E9%87%8F%E4%B8%8B%E8%BD%BD%E5%8A%A9%E6%89%8B.user.js
// @downloadURL https://raw.githubusercontent.com/Nolan-0911/userscripts/main/scripts/Instagram%E6%89%B9%E9%87%8F%E4%B8%8B%E8%BD%BD%E5%8A%A9%E6%89%8B.user.js
// @description  在 sssinstagram 页面批量解析 Instagram 链接，自动下载全部图片和视频；按导入顺序编号，文件名沿用标题样式（001_标题-1.png）；点「开始 / 继续」优先重试失败项并常驻显示失败原因
// @match        https://sssinstagram.com/*
// @match        https://www.sssinstagram.com/*
// @grant        GM_download
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @connect      media.sssinstagram.com
// @connect      sssinstagram.com
// @connect      *.cdninstagram.com
// @connect      *.fbcdn.net
// @connect      *.instagram.com
// @run-at       document-idle
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  const APP_ID = 'sssig-batch';
  const STORAGE_KEY = 'sssig_batch_v1';
  const PARSE_TIMEOUT_MS = 180000;
  const CHALLENGE_TIMEOUT_MS = 300000;
  const DOWNLOAD_TIMEOUT_MS = 600000;
  const STEP_DELAY_MS = 450;

  const SELECTORS = {
    input: '#input',
    submit: 'button.form__submit',
    clear: 'button.btn-clear',
    result: '.search-result',
    download: '.search-result .download-btn',
    loader: '.loader-component',
    turnstile: '.turnstile-component',
    captcha: '.captcha-component',
    error: '.error-message',
    trigger: '.search-result .output-list .trigger',
  };

  const TEXT = {
    zh: {
      title: 'sssinstagram 批量下载',
      collapse: '收起',
      expand: '展开',
      placeholder: '每行粘贴一条 Instagram 帖子链接（也支持导入 TXT）',
      importBtn: '导入 TXT',
      clearBtn: '清空',
      startBtn: '开始 / 继续',
      pauseBtn: '暂停',
      runningBtn: '运行中…',
      hint: '按导入顺序编号：001_标题-1.png（单图不加 -1，视频保留 .mp4）。文件存到浏览器默认下载目录；运行中请保持页面打开，不要手动操作页面。',
      stats: (total, done, failed) => `队列 ${total} · 完成 ${done} · 失败 ${failed}`,
      statusIdle: '粘贴或导入链接后点「开始」',
      statusRestored: (total, done) => `已恢复上次队列：完成 ${done} / ${total}`,
      statusImported: (n) => `已导入 ${n} 条，点「开始」运行`,
      statusEmpty: '请先粘贴或导入链接',
      statusAllDone: '全部链接已完成',
      statusProcessing: (i, total, code) => `[${i}/${total}] 正在解析 ${code}…`,
      statusRetryStart: (n) => `开始重试失败项：${n} 条…`,
      statusRetryProcessing: (i, total, code) => `[${i}/${total}] 正在重试失败项 ${code}…`,
      statusChallenge: '需要人机验证：请在页面完成验证（Cloudflare 验证码 / 图片验证码），脚本会自动继续…',
      statusDownloading: (i, total, j, m, name) => `[${i}/${total}] 下载 ${j}/${m}：${name}`,
      statusFailed: (i, code, msg) => `[${i}] ${code} 失败：${msg}`,
      statusPausing: '正在暂停，当前步骤结束后停止…',
      statusPaused: '已暂停；点「开始 / 继续」接着跑',
      statusRateLimited: '站点提示请求过多（限流），已暂停；等几分钟后点「开始 / 继续」重试失败项',
      statusFinished: (done, failed) => failed
        ? `结束：完成 ${done}，失败 ${failed}（点「开始 / 继续」可重试失败项）`
        : `全部完成：共 ${done} 条`,
      statusFailedDetail: (code, msg) => `；最近失败 ${code}：${msg}`,
      failureLine: (code, msg) => `最近失败：${code}：${msg || '未记录原因'}`,
      confirmClear: '清空队列和已完成记录？',
      errNoForm: '找不到页面上的输入框或下载按钮，请刷新 sssinstagram 页面后重试',
      errTimeout: '解析超时，请检查网络或页面是否有验证未完成',
      errNoMedia: '结果里没有可下载的文件',
      errPause: '已暂停',
      errDownload: (name, msg) => `下载 ${name} 失败：${msg}`,
      errVerifyTimeout: '等待人机验证超时',
      errDownloadUnsupported: '当前脚本环境不支持 GM_download，请安装/启用 Tampermonkey',
    },
  };
  const lang = TEXT.zh;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function isVisible(el) {
    if (!el || !el.getClientRects || el.getClientRects().length === 0) return false;
    const style = getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0;
  }

  function makePauseError() {
    const err = new Error(lang.errPause);
    err.code = 'PAUSED';
    return err;
  }

  const store = {
    get(key, fallback) {
      try {
        if (typeof GM_getValue === 'function') {
          const value = GM_getValue(key, undefined);
          return value === undefined ? fallback : value;
        }
        const raw = localStorage.getItem(`${APP_ID}:${key}`);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (_) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        if (typeof GM_setValue === 'function') {
          GM_setValue(key, value);
          return;
        }
        localStorage.setItem(`${APP_ID}:${key}`, JSON.stringify(value));
      } catch (_) {
        // Ignore storage failures; the running queue still works in memory.
      }
    },
  };

  function parseInstagramUrl(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;
    const match = text.match(/https?:\/\/(?:www\.)?instagram\.com\/(?:[^/\s]+\/)?(p|reel|tv)\/([A-Za-z0-9_-]+)/i);
    if (!match) return null;
    const kind = match[1].toLowerCase();
    const code = match[2];
    return { url: `https://www.instagram.com/${kind}/${code}/`, shortcode: code, kind };
  }

  function parseLinks(text) {
    const seen = new Set();
    const out = [];
    String(text || '').split(/\r?\n/).forEach((line) => {
      const parsed = parseInstagramUrl(line);
      if (!parsed) return;
      if (seen.has(parsed.url)) return;
      seen.add(parsed.url);
      out.push(parsed);
    });
    return out;
  }

  const ILLEGAL_MAP = {
    '\\': '＼',
    '/': '／',
    ':': '：',
    '*': '＊',
    '?': '？',
    '"': '＂',
    '<': '＜',
    '>': '＞',
    '|': '｜',
  };

  function sanitizeBaseName(input) {
    let s = String(input || '').replace(/[\x00-\x1f\x7f]/g, ' ');
    s = Array.from(s).map((ch) => ILLEGAL_MAP[ch] || ch).join('');
    s = s.replace(/\s+/g, ' ').trim();
    s = s.replace(/^[.\s]+|[.\s]+$/g, '');
    s = Array.from(s).slice(0, 80).join('').trim();
    if (!s) return '';
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(s)) s = `_${s}`;
    return s;
  }

  function isGenericFileName(base) {
    const s = String(base || '').trim();
    if (!s) return true;
    if (/^\d{5,}(?:_\d+)+_n$/i.test(s)) return true;
    if (/^[\d_\-.]+$/.test(s)) return true;
    if (/^[0-9a-f]{16,}$/i.test(s)) return true;
    return false;
  }

  function splitFileName(filename) {
    const name = String(filename || '').trim();
    const dot = name.lastIndexOf('.');
    let base = dot > 0 ? name.slice(0, dot) : name;
    let ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
    ext = ext.replace(/[^a-z0-9]/g, '');
    if (!ext) ext = 'jpg';
    return { base, ext };
  }

  function normalizeState(raw) {
    const state = raw && typeof raw === 'object' && Array.isArray(raw.queue)
      ? raw
      : { version: 1, queue: [] };
    state.queue = state.queue
      .filter((item) => item && typeof item.url === 'string')
      .map((item) => {
        const parsed = parseInstagramUrl(item.url);
        if (!parsed) return null;
        const status = ['done', 'failed', 'pending'].includes(item.status) ? item.status : 'pending';
        return {
          url: parsed.url,
          shortcode: parsed.shortcode,
          status,
          files: Array.isArray(item.files) ? item.files : [],
          downloaded: item.downloaded && typeof item.downloaded === 'object' ? item.downloaded : {},
          error: typeof item.error === 'string' ? item.error : '',
        };
      })
      .filter(Boolean);
    return state;
  }

  function injectStyle() {
    const id = `${APP_ID}-style`;
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = `
      #${APP_ID}-panel {
        position: fixed;
        right: 16px;
        bottom: 16px;
        z-index: 2147483000;
        width: 300px;
        max-width: calc(100vw - 24px);
        box-sizing: border-box;
        border: 1px solid rgba(15, 20, 25, 0.14);
        border-radius: 14px;
        background: #ffffff;
        color: #0f1419;
        font: 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
        box-shadow: 0 8px 28px rgba(0, 0, 0, 0.18);
        overflow: hidden;
      }
      #${APP_ID}-panel, #${APP_ID}-panel * { box-sizing: border-box; }
      #${APP_ID}-panel .${APP_ID}__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 12px;
        background: #f5f7f9;
        border-bottom: 1px solid rgba(15, 20, 25, 0.08);
      }
      #${APP_ID}-panel .${APP_ID}__title { font-weight: 700; font-size: 13px; }
      #${APP_ID}-panel button {
        font: inherit;
        color: inherit;
        border: 1px solid rgba(15, 20, 25, 0.16);
        border-radius: 8px;
        background: #ffffff;
        padding: 6px 9px;
        cursor: pointer;
      }
      #${APP_ID}-panel button:hover:not(:disabled) { background: #f0f3f6; }
      #${APP_ID}-panel button:disabled { opacity: 0.5; cursor: default; }
      #${APP_ID}-panel .${APP_ID}__collapse {
        flex: 0 0 auto;
        padding: 3px 8px;
        font-size: 12px;
        line-height: 1.3;
      }
      #${APP_ID}-panel .${APP_ID}__body { padding: 10px 12px 12px; }
      #${APP_ID}-panel[data-collapsed="true"] .${APP_ID}__body { display: none; }
      #${APP_ID}-panel .${APP_ID}__stats {
        font-weight: 600;
        margin-bottom: 4px;
      }
      #${APP_ID}-panel .${APP_ID}__status {
        min-height: 36px;
        margin-bottom: 7px;
        color: #344054;
        word-break: break-word;
      }
      #${APP_ID}-panel .${APP_ID}__failure {
        margin-bottom: 7px;
        padding: 6px 8px;
        border: 1px solid rgba(217, 45, 32, 0.28);
        border-radius: 8px;
        background: #fff3f2;
        color: #b42318;
        font-size: 12px;
        line-height: 1.4;
        word-break: break-word;
      }
      #${APP_ID}-panel .${APP_ID}__input {
        display: block;
        width: 100%;
        height: 92px;
        resize: vertical;
        padding: 7px 8px;
        border: 1px solid rgba(15, 20, 25, 0.2);
        border-radius: 8px;
        background: #ffffff;
        color: #0f1419;
        font: 12px/1.45 ui-monospace, SFMono-Regular, Consolas, monospace;
        margin-bottom: 7px;
      }
      #${APP_ID}-panel .${APP_ID}__input:disabled { background: #f5f7f9; color: #667085; }
      #${APP_ID}-panel .${APP_ID}__row {
        display: flex;
        gap: 6px;
        margin-bottom: 6px;
      }
      #${APP_ID}-panel .${APP_ID}__row button { flex: 1 1 0; }
      #${APP_ID}-panel .${APP_ID}__primary {
        border-color: #0064c8 !important;
        background: #0064c8 !important;
        color: #ffffff !important;
        font-weight: 700;
      }
      #${APP_ID}-panel .${APP_ID}__primary:hover:not(:disabled) { background: #0055ad !important; }
      #${APP_ID}-panel .${APP_ID}__hint {
        margin-top: 6px;
        color: #667085;
        font-size: 11px;
        line-height: 1.45;
      }
      @media (prefers-color-scheme: dark) {
        #${APP_ID}-panel {
          border-color: rgba(255, 255, 255, 0.16);
          background: #161b22;
          color: #f0f3f6;
          box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45);
        }
        #${APP_ID}-panel .${APP_ID}__head { background: #1f2630; border-bottom-color: rgba(255, 255, 255, 0.1); }
        #${APP_ID}-panel button { border-color: rgba(255, 255, 255, 0.2); background: #222b36; color: #f0f3f6; }
        #${APP_ID}-panel button:hover:not(:disabled) { background: #2b3542; }
        #${APP_ID}-panel .${APP_ID}__status { color: #c9d3df; }
        #${APP_ID}-panel .${APP_ID}__failure { border-color: rgba(255, 107, 97, 0.4); background: #3a1d1d; color: #ffb4ad; }
        #${APP_ID}-panel .${APP_ID}__input { border-color: rgba(255, 255, 255, 0.2); background: #0f1419; color: #f0f3f6; }
        #${APP_ID}-panel .${APP_ID}__input:disabled { background: #1c232c; color: #98a2b3; }
        #${APP_ID}-panel .${APP_ID}__hint { color: #98a2b3; }
        #${APP_ID}-panel .${APP_ID}__primary { background: #2f7fe0 !important; border-color: #2f7fe0 !important; }
        #${APP_ID}-panel .${APP_ID}__primary:hover:not(:disabled) { background: #1f6fd0 !important; }
      }
      @media (max-width: 480px) {
        #${APP_ID}-panel { right: 12px; bottom: 12px; width: calc(100vw - 24px); }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  class BatchApp {
    constructor() {
      this.state = normalizeState(store.get(STORAGE_KEY, null));
      this.running = false;
      this.stopRequested = false;
      this.statusText = this.state.queue.length
        ? lang.statusRestored(this.state.queue.length, this.countBy('done'))
        : lang.statusIdle;
      this.el = {};
    }

    countBy(status) {
      return this.state.queue.filter((item) => item.status === status).length;
    }

    save() {
      store.set(STORAGE_KEY, this.state);
    }

    mount() {
      if (document.getElementById(`${APP_ID}-panel`)) return;
      injectStyle();
      const host = document.createElement('div');
      host.id = `${APP_ID}-panel`;
      host.dataset.collapsed = 'false';
      host.innerHTML = `
        <div class="${APP_ID}__head">
          <span class="${APP_ID}__title">${lang.title}</span>
          <button type="button" class="${APP_ID}__collapse" data-action="collapse" aria-expanded="true">${lang.collapse}</button>
        </div>
        <div class="${APP_ID}__body">
          <div class="${APP_ID}__stats" data-role="stats"></div>
          <div class="${APP_ID}__status" data-role="status"></div>
          <div class="${APP_ID}__failure" data-role="failure" hidden></div>
          <textarea class="${APP_ID}__input" data-role="input" spellcheck="false" placeholder="${lang.placeholder}"></textarea>
          <div class="${APP_ID}__row">
            <input type="file" accept=".txt,text/plain" data-role="file" hidden>
            <button type="button" data-action="import">${lang.importBtn}</button>
            <button type="button" data-action="clear">${lang.clearBtn}</button>
          </div>
          <div class="${APP_ID}__row">
            <button type="button" class="${APP_ID}__primary" data-action="start">${lang.startBtn}</button>
            <button type="button" data-action="pause">${lang.pauseBtn}</button>
          </div>
          <div class="${APP_ID}__hint">${lang.hint}</div>
        </div>
      `;
      document.body.appendChild(host);
      this.el = {
        host,
        stats: host.querySelector('[data-role="stats"]'),
        status: host.querySelector('[data-role="status"]'),
        failure: host.querySelector('[data-role="failure"]'),
        input: host.querySelector('[data-role="input"]'),
        file: host.querySelector('[data-role="file"]'),
        collapse: host.querySelector('[data-action="collapse"]'),
        importBtn: host.querySelector('[data-action="import"]'),
        clearBtn: host.querySelector('[data-action="clear"]'),
        startBtn: host.querySelector('[data-action="start"]'),
        pauseBtn: host.querySelector('[data-action="pause"]'),
      };

      if (this.state.queue.length) {
        this.el.input.value = this.state.queue.map((item) => item.url).join('\n');
      }
      this.el.collapse.addEventListener('click', () => {
        const collapsed = host.dataset.collapsed === 'true';
        host.dataset.collapsed = collapsed ? 'false' : 'true';
        this.el.collapse.textContent = collapsed ? lang.collapse : lang.expand;
        this.el.collapse.setAttribute('aria-expanded', String(collapsed));
      });
      this.el.importBtn.addEventListener('click', () => {
        if (this.running) return;
        this.el.file.value = '';
        this.el.file.click();
      });
      this.el.file.addEventListener('change', async () => {
        const file = this.el.file.files && this.el.file.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          const links = parseLinks(text);
          this.el.input.value = links.map((item) => item.url).join('\n');
          this.setStatus(lang.statusImported(links.length));
          this.updateUi();
        } catch (err) {
          this.setStatus(`读取文件失败：${err && err.message ? err.message : err}`);
        }
      });
      this.el.clearBtn.addEventListener('click', () => {
        if (this.running) return;
        if (!window.confirm(lang.confirmClear)) return;
        this.state = { version: 1, queue: [] };
        this.el.input.value = '';
        this.save();
        this.setStatus(lang.statusIdle);
        this.updateUi();
      });
      this.el.startBtn.addEventListener('click', () => {
        this.start();
      });
      this.el.pauseBtn.addEventListener('click', () => {
        if (!this.running) {
          this.setStatus(lang.statusPaused);
          return;
        }
        this.stopRequested = true;
        this.setStatus(lang.statusPausing);
      });
      this.updateUi();
    }

    setStatus(text) {
      this.statusText = text;
      if (this.el.status) this.el.status.textContent = text;
    }

    updateUi() {
      if (!this.el.host) return;
      const total = this.state.queue.length;
      const done = this.countBy('done');
      const failed = this.countBy('failed');
      this.el.stats.textContent = lang.stats(total, done, failed);
      this.el.stats.dataset.total = String(total);
      this.el.stats.dataset.done = String(done);
      this.el.stats.dataset.failed = String(failed);
      this.el.status.textContent = this.statusText;
      this.el.status.dataset.running = String(this.running);
      const lastFailed = [...this.state.queue].reverse().find((item) => item.status === 'failed');
      if (lastFailed) {
        this.el.failure.hidden = false;
        this.el.failure.textContent = lang.failureLine(lastFailed.shortcode, lastFailed.error);
      } else {
        this.el.failure.hidden = true;
        this.el.failure.textContent = '';
      }
      this.el.input.disabled = this.running;
      this.el.importBtn.disabled = this.running;
      this.el.clearBtn.disabled = this.running;
      this.el.startBtn.disabled = this.running;
      this.el.pauseBtn.disabled = !this.running;
      this.el.startBtn.textContent = this.running ? lang.runningBtn : lang.startBtn;
    }

    syncQueueFromText() {
      const parsed = parseLinks(this.el.input.value);
      const previous = new Map(this.state.queue.map((item) => [item.url, item]));
      const queue = parsed.map((p) => {
        const old = previous.get(p.url);
        if (!old) {
          return { url: p.url, shortcode: p.shortcode, status: 'pending', files: [], downloaded: {}, error: '' };
        }
        if (old.status === 'processing') old.status = 'pending';
        old.url = p.url;
        old.shortcode = p.shortcode;
        return old;
      });
      this.state.queue = queue;
      this.save();
      return queue;
    }

    async start() {
      if (this.running) return;
      const queue = this.syncQueueFromText();
      if (!queue.length) {
        this.setStatus(lang.statusEmpty);
        this.updateUi();
        return;
      }
      if (queue.every((item) => item.status === 'done')) {
        this.setStatus(lang.statusAllDone);
        this.updateUi();
        return;
      }
      // 点「开始 / 继续」时把所有失败项明确放回待处理，并排到本轮最前面优先重试。
      const retryItems = [];
      for (const item of queue) {
        if (item.status === 'failed') {
          item.status = 'pending';
          item.error = '';
          retryItems.push(item);
        }
      }
      if (retryItems.length) this.save();
      const retrySet = new Set(retryItems);
      const orderOf = new Map(queue.map((item, i) => [item, i + 1]));
      const processOrder = retryItems.concat(
        queue.filter((item) => !retrySet.has(item) && item.status !== 'done')
      );
      this.running = true;
      this.stopRequested = false;
      if (retryItems.length) this.setStatus(lang.statusRetryStart(retryItems.length));
      this.updateUi();
      const total = queue.length;
      let rateLimited = false;
      try {
        for (const item of processOrder) {
          if (this.stopRequested) break;
          if (item.status === 'done') continue;
          const order = orderOf.get(item) || 0;
          const isRetry = retrySet.has(item);
          item.status = 'processing';
          item.error = '';
          this.save();
          this.setStatus(isRetry
            ? lang.statusRetryProcessing(order, total, item.shortcode)
            : lang.statusProcessing(order, total, item.shortcode));
          this.updateUi();
          try {
            const files = await this.processItem(item, order);
            if (!item.downloaded) item.downloaded = {};
            // 重试项若解析出的文件全部命中旧下载记录，会看起来“重试了但没下载就跳过”；
            // 失败项的旧记录不可靠（可能上次只解析到一部分），清空后重新下载完整文件。
            if (isRetry && files.length > 0 && files.every((file) => item.downloaded[file.name])) {
              item.downloaded = {};
              item.files = [];
              this.save();
            }
            for (let j = 0; j < files.length; j++) {
              if (this.stopRequested) {
                // Finish the current post's downloads, then stop at the next post.
                this.stopRequested = true;
              }
              const file = files[j];
              if (item.downloaded[file.name]) continue;
              this.setStatus(lang.statusDownloading(order, total, j + 1, files.length, file.name));
              try {
                await this.downloadOne(file.url, file.name);
              } catch (downloadErr) {
                const msg = downloadErr && downloadErr.message ? downloadErr.message : String(downloadErr);
                throw new Error(`下载 ${file.name} 失败：${msg}`);
              }
              item.downloaded[file.name] = true;
              item.files = Object.keys(item.downloaded);
              this.save();
              await sleep(180);
            }
            item.status = 'done';
            item.error = '';
            this.save();
            await sleep(STEP_DELAY_MS);
          } catch (err) {
            if (err && err.code === 'PAUSED') {
              item.status = 'pending';
              item.error = '';
              this.save();
              break;
            }
            item.status = 'failed';
            item.error = err && err.message ? err.message : String(err);
            this.save();
            this.setStatus(lang.statusFailed(order, item.shortcode, item.error));
            this.updateUi();
            if (/too many requests|rate limit|\b429\b/i.test(item.error)) {
              rateLimited = true;
              break;
            }
            await sleep(900);
          }
        }
        if (rateLimited) {
          this.setStatus(lang.statusRateLimited);
        } else if (this.stopRequested) {
          this.setStatus(lang.statusPaused);
        } else {
          const done = this.countBy('done');
          const failed = this.countBy('failed');
          let summary = lang.statusFinished(done, failed);
          if (failed) {
            const lastFailed = [...queue].reverse().find((item) => item.status === 'failed');
            if (lastFailed) summary += lang.statusFailedDetail(lastFailed.shortcode, lastFailed.error || '');
          }
          this.setStatus(summary);
        }
      } finally {
        this.running = false;
        this.stopRequested = false;
        this.updateUi();
      }
    }

    async waitTill(predicate, timeoutMs, intervalMs = 100) {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (predicate()) return true;
        await sleep(intervalMs);
      }
      return predicate();
    }

    async waitForStableAnchors(timeoutMs = 1800, quietMs = 600, intervalMs = 150) {
      const start = Date.now();
      let lastCount = -1;
      let lastChangeAt = Date.now();
      while (Date.now() - start < timeoutMs) {
        const count = this.visibleDownloadAnchors().length;
        if (count !== lastCount) {
          lastCount = count;
          lastChangeAt = Date.now();
        } else if (Date.now() - lastChangeAt >= quietMs) {
          return count;
        }
        await sleep(intervalMs);
      }
      return this.visibleDownloadAnchors().length;
    }

    visibleDownloadAnchors() {
      return Array.from(document.querySelectorAll(SELECTORS.download)).filter(isVisible);
    }

    setInputValue(url) {
      const input = document.querySelector(SELECTORS.input);
      if (!input) throw new Error(lang.errNoForm);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, url);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    async processItem(item, order) {
      const input = document.querySelector(SELECTORS.input);
      const submit = document.querySelector(SELECTORS.submit);
      if (!input || !submit) throw new Error(lang.errNoForm);

      const clearBtn = document.querySelector(SELECTORS.clear);
      if (clearBtn && isVisible(clearBtn)) {
        clearBtn.click();
        await this.waitTill(() => this.visibleDownloadAnchors().length === 0, 1200, 80);
      }
      const beforeHrefs = new Set(this.visibleDownloadAnchors().map((a) => a.href));

      this.setInputValue(item.url);
      await sleep(60);
      if (submit.disabled) await this.waitTill(() => !submit.disabled, 2000, 80);
      if (submit.disabled) throw new Error(lang.errNoForm);
      submit.click();

      const startedAt = Date.now();
      let challengeStartedAt = 0;
      while (Date.now() - startedAt < PARSE_TIMEOUT_MS) {
        if (this.stopRequested) throw makePauseError();
        const turnstileVisible = isVisible(document.querySelector(SELECTORS.turnstile));
        const captchaVisible = isVisible(document.querySelector(SELECTORS.captcha));
        if (turnstileVisible || captchaVisible) {
          if (!challengeStartedAt) challengeStartedAt = Date.now();
          if (Date.now() - challengeStartedAt > CHALLENGE_TIMEOUT_MS) throw new Error(lang.errVerifyTimeout);
          this.setStatus(lang.statusChallenge);
          await sleep(500);
          continue;
        }
        challengeStartedAt = 0;

        const errEl = document.querySelector(SELECTORS.error);
        if (isVisible(errEl)) {
          const errText = (errEl.innerText || errEl.textContent || '').trim();
          if (errText) throw new Error(errText);
        }

        const loading = isVisible(document.querySelector(SELECTORS.loader));
        const inputMatches = input.value.trim() === item.url;
        if (!loading && inputMatches) {
          const anchors = this.visibleDownloadAnchors().filter((a) => !beforeHrefs.has(a.href));
          if (anchors.length > 0) {
            // 轮播帖的多个下载按钮可能不是同一帧渲染完，等数量稳定后再收集，避免只下第一张。
            await this.waitForStableAnchors();
            await this.expandLazyList();
            await this.waitForStableAnchors(900, 350);
            return this.collectFiles(item, order);
          }
        }
        await sleep(280);
      }
      throw new Error(lang.errTimeout);
    }

    async expandLazyList() {
      const prevScrollY = window.scrollY;
      let lastCount = this.visibleDownloadAnchors().length;
      for (let i = 0; i < 8; i++) {
        const trigger = document.querySelector(SELECTORS.trigger);
        if (!trigger) break;
        trigger.scrollIntoView({ block: 'center' });
        await sleep(220);
        const count = this.visibleDownloadAnchors().length;
        if (count <= lastCount) break;
        lastCount = count;
      }
      window.scrollTo(0, prevScrollY);
      await sleep(60);
    }

    collectFiles(item, order) {
      const anchors = this.visibleDownloadAnchors();
      if (!anchors.length) throw new Error(lang.errNoMedia);
      const total = anchors.length;
      const pad = Math.max(3, String(this.state.queue.length).length);
      const seq = String(order).padStart(pad, '0');
      const count = total;
      return anchors.map((anchor, index) => {
        const href = anchor.href;
        let filename = '';
        try {
          filename = new URL(href, location.href).searchParams.get('filename') || '';
        } catch (_) {}
        const parts = splitFileName(filename);
        let base = parts.base;
        if (!base || isGenericFileName(base)) base = item.shortcode;
        base = sanitizeBaseName(base) || sanitizeBaseName(item.shortcode) || 'media';
        const suffix = count > 1 ? `-${index + 1}` : '';
        const name = `${seq}_${base}${suffix}.${parts.ext}`;
        return { url: href, name, original: filename };
      });
    }

    async downloadOne(url, name) {
      if (typeof GM_download !== 'function') {
        throw new Error(lang.errDownloadUnsupported);
      }
      try {
        await this.gmDownload(url, name);
        return;
      } catch (err) {
        // Tampermonkey 的 GM_download 偶尔会对可访问的 CDN 图片返回 {"error":"unknown"}；
        // 此时改用 GM_xmlhttpRequest 取回 Blob，再用 <a download> 按原文件名保存。
        if (typeof GM_xmlhttpRequest !== 'function') throw err;
        const blob = await this.xhrBlob(url);
        // Tampermonkey 5.4.6226+ 支持直接把 Blob 交给 GM_download 并指定文件名；
        // 避免在沙箱里用 <a download> 保存 Blob 时丢失序号和标题。
        try {
          await this.gmDownload(blob, name);
          return;
        } catch (_) {
          this.saveBlob(blob, name);
        }
      }
    }

    gmDownload(url, name) {
      return new Promise((resolve, reject) => {
        let finished = false;
        const timer = setTimeout(() => {
          if (finished) return;
          finished = true;
          reject(new Error('下载超时'));
        }, DOWNLOAD_TIMEOUT_MS);
        const done = (err) => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          if (err) reject(err instanceof Error ? err : new Error(String(err)));
          else resolve();
        };
        try {
          GM_download({
            url,
            name,
            saveAs: false,
            onload: () => done(),
            onerror: (err) => {
              let detail = '';
              try { detail = JSON.stringify(err); } catch (_) { detail = String(err); }
              done(new Error(detail || 'GM_download 报错'));
            },
            ontimeout: () => done(new Error('下载超时')),
          });
        } catch (err) {
          done(err);
        }
      });
    }

    xhrBlob(url) {
      return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method: 'GET',
          url,
          responseType: 'blob',
          timeout: DOWNLOAD_TIMEOUT_MS,
          onload: (res) => {
            if (res.status >= 200 && res.status < 300 && res.response) {
              resolve(res.response);
            } else {
              reject(new Error(`备用下载 HTTP ${res.status || 0}`));
            }
          },
          onerror: () => reject(new Error('备用下载网络错误')),
          ontimeout: () => reject(new Error('备用下载超时')),
        });
      });
    }

    saveBlob(blob, name) {
      // 尽量使用页面上下文的 URL，避免 Blob 地址带沙箱源导致 download 文件名被忽略。
      const pageUrl = (typeof unsafeWindow !== 'undefined' && unsafeWindow && unsafeWindow.URL)
        ? unsafeWindow.URL
        : URL;
      const href = pageUrl.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => pageUrl.revokeObjectURL(href), 60000);
    }
  }

  function init() {
    if (window.__sssigBatchLoaded) return;
    window.__sssigBatchLoaded = true;
    const app = new BatchApp();
    app.mount();
    window.__sssigBatchApp = app;
  }

  if (document.body) {
    init();
  } else {
    window.addEventListener('DOMContentLoaded', init, { once: true });
  }
})();