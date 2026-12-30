// ==UserScript==
// @name         bsky 媒体下载（个人版）
// @name:zh-CN   bsky 媒体下载（个人版）
// @namespace    local.bsky.personal
// @version      1.1.0
// @updateURL   https://raw.githubusercontent.com/Nolan-0911/userscripts/main/scripts/bsky%20%E5%AA%92%E4%BD%93%E4%B8%8B%E8%BD%BD%EF%BC%88%E4%B8%AA%E4%BA%BA%E7%89%88%EF%BC%89.user.js
// @downloadURL https://raw.githubusercontent.com/Nolan-0911/userscripts/main/scripts/bsky%20%E5%AA%92%E4%BD%93%E4%B8%8B%E8%BD%BD%EF%BC%88%E4%B8%AA%E4%BA%BA%E7%89%88%EF%BC%89.user.js
// @description  个人自用：一键保存 bsky 图片/视频；不含自动更新和外链元数据。
// @author       个人自用
// @match        https://bsky.app/*
// @grant        GM_addValueChangeListener
// @grant        GM_unregisterMenuCommand
// @grant        GM_registerMenuCommand
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_xmlhttpRequest
// @connect      bsky.app
// @connect      public.api.bsky.app
// @connect      cdn.bsky.app
// @connect      video.bsky.app
// ==/UserScript==
/* jshint esversion: 8 */
/*
 * 个人自用版，改写自 MJ 的 bsky Media Downloader（MIT License）。
 * 与原版的差异：
 *   1. 已删除全部自动更新与安装来源元数据，脚本不会联网检查新版本；
 *   2. 去掉多语言、作者署名、许可等发行信息，只保留简体中文界面；
 *   3. @connect 只放行 bsky 官方域名，不再使用通配符；
 *   4. 删除旧版 localStorage 历史迁移等一次性代码；
 *   5. 兼容引用转发的媒体，处理空昵称、请求异常无提示、YY 年份等问题；
 *   6. 1.0.1 兼容新版画廊 embed（app.bsky.embed.gallery#view，多图帖），
 *      并支持 did:web 等其他 DID 方法。之前画廊帖点下载会提示“未找到可下载的媒体”。
 *   7. 1.0.2 加固下载记录：每次写入前先读存储再合并，避免多标签页用旧快照覆盖记录；
 *      标签页之间同步“下载完成”标记；设置里显示“已记录 N 条”。
 *   8. 1.1.0 移植 X下载插件 的下载记录功能：记录带作者/类型/发布时间/缩略图/大小；
 *      分块存储（每块 1000 条），写入前与盘上内容取并集，跨标签同步；
 *      左下角“下载记录”按钮打开记录弹窗（搜索、分页、缩略图懒加载、前往、删除、
 *      清除全部、补全缺失信息）；菜单新增导出/导入下载记录（JSON）。
 *      旧的 download_history 字符串数组会自动迁移成分块记录，不丢已有记录。
 */

const DEFAULT_FILENAME = 'bsky_{user-name}(@{user-id})_{date-time}_{rkey}_{file-type}';

const TMD = (function () {
  const HIST_META_KEY = 'tmd_hist_meta';
  const HIST_CHUNK_PREFIX = 'tmd_hist_c';
  const HIST_CHUNK_SIZE = 1000;
  const HIST_LEGACY_KEY = 'download_history';
  const HIST_THUMB_PREFIX = 'https://cdn.bsky.app/img/';

  // 下载记录存储，移植自 X下载插件：
  //   - 记录按 1000 条一块存在 tmd_hist_c0、c1…，元数据在 tmd_hist_meta；
  //   - 每次写块前先读盘上的内容再与内存取并集，旧标签页不会覆盖别处新增的记录；
  //   - 删除的 id 在写入落地前不参与合并；导出/导入仍用可读的 JSON 记录格式。
  class HistoryStore {
    constructor() {
      this.history = [];
      this.historyIds = new Set();
      this.chunks = [];
      this.idChunk = new Map();
      this.dirtyChunks = new Set();
      this.removedIds = new Set();
      this.remoteDirty = false;
      this.metaDirty = false;
      this.flushChain = Promise.resolve();
      this.legacyStore = true;
      this.legacyDirty = false;
      this.chunkSize = HIST_CHUNK_SIZE;
      this.onRemoteChange = null;
    }

    async init() {
      const meta = await GM_getValue(HIST_META_KEY, null);
      if (meta && meta.v === 2) {
        const chunks = [];
        for (let i = 0; i < meta.chunks; i++) {
          const stored = await GM_getValue(HIST_CHUNK_PREFIX + i, []);
          chunks.push((Array.isArray(stored) ? stored : []).map(record => this.unpackRecord(record)).filter(Boolean));
        }
        this.applyChunks(chunks);
        this.chunkSize = Number(meta.size) || HIST_CHUNK_SIZE;
        this.legacyStore = false;
        if (this.history.length !== meta.count) {
          // 有分块丢了：旧的单键副本还在就先用它重新分块
          const raw = await GM_getValue(HIST_LEGACY_KEY, null);
          if (Array.isArray(raw) && raw.length) {
            this.loadLegacy(raw);
            await this.migrateLegacy();
          } else {
            // 旧副本已释放：保留恢复出来的记录并修正计数，不整库清空
            this.metaDirty = true;
            await this.flushHistory();
          }
        } else {
          // 分块副本确认完整后，释放旧的单键记录
          const legacy = await GM_getValue(HIST_LEGACY_KEY, null);
          if (legacy != null && !(Array.isArray(legacy) && legacy.length === 0)) {
            await GM_setValue(HIST_LEGACY_KEY, []);
          }
        }
      } else {
        const raw = await GM_getValue(HIST_LEGACY_KEY, []);
        this.loadLegacy(raw);
        await this.migrateLegacy();
      }
    }

    watchRemoteHistory() {
      if (typeof GM_addValueChangeListener !== 'function') return;
      try {
        GM_addValueChangeListener(HIST_META_KEY, (name, oldValue, newValue, remote) => {
          if (!remote) return;
          this.remoteDirty = true;
          if (typeof this.onRemoteChange === 'function') this.onRemoteChange();
        });
      } catch (error) {
        console.warn('[bsky下载] 无法监听下载记录变更：', error);
      }
    }

    // 新记录总落在尾部块里，读最后两块就够知道别的标签页刚写了什么
    async syncRecent() {
      if (!this.remoteDirty || this.legacyStore) return;
      this.remoteDirty = false;
      const meta = await GM_getValue(HIST_META_KEY, null);
      if (!meta || meta.v !== 2) return;
      const total = Math.max(0, Number(meta.chunks) || 0);
      for (let i = Math.max(0, total - 2); i < total; i++) {
        const stored = await GM_getValue(HIST_CHUNK_PREFIX + i, []);
        if (Array.isArray(stored) && stored.length) this.absorbChunk(i, stored);
      }
    }

    // 盘上有、内存里没有的记录收进来，本标签页就不会再把别的标签页下过的帖当成没下过
    absorbChunk(index, storedPacked) {
      const fresh = [];
      for (const raw of storedPacked) {
        const record = this.unpackRecord(raw);
        if (!record) continue;
        const id = String(record.id);
        if (!id || this.historyIds.has(id)) continue;
        record.id = id;
        fresh.push(record);
      }
      if (!fresh.length) return 0;
      while (this.chunks.length <= index) this.chunks.push([]);
      for (const record of fresh) {
        this.chunks[index].push(record);
        this.history.push(record);
        this.historyIds.add(record.id);
        this.idChunk.set(record.id, index);
      }
      this.metaDirty = true;
      return fresh.length;
    }

    // 要写的行与盘上已有行取并集；同一个 id 以内存为准，这样补全的缩略图也能写下去
    mergeChunkRows(index, rows, stored) {
      if (!stored.length) return rows;
      const known = new Set(rows.map(row => String(Array.isArray(row) ? row[0] : (row?.id ?? ''))));
      const missing = [];
      for (const raw of stored) {
        const id = String(Array.isArray(raw) ? raw[0] : (raw != null && typeof raw === 'object' ? raw.id : raw));
        if (!id || id === 'undefined' || known.has(id) || this.removedIds.has(id)) continue;
        known.add(id);
        missing.push(raw);
      }
      if (!missing.length) return rows;
      this.absorbChunk(index, missing);
      return rows.concat(missing);
    }

    packThumb(url) {
      if (!url) return null;
      return url.startsWith(HIST_THUMB_PREFIX) ? url.slice(HIST_THUMB_PREFIX.length) : url;
    }

    unpackThumb(value) {
      if (!value) return '';
      return value.includes('://') || value.startsWith('data:') ? value : HIST_THUMB_PREFIX + value;
    }

    packRecord(item) {
      const extra = {};
      for (const [key, value] of Object.entries(item)) {
        if (!['id', 'user', 'type', 'postTime', 'thumb', 'size', 'time'].includes(key) && value !== undefined) {
          extra[key] = value;
        }
      }
      return [
        String(item.id),
        item.user ?? null,
        item.type ?? null,
        item.postTime ?? null,
        this.packThumb(item.thumb),
        item.size ?? null,
        item.time ?? null,
        Object.keys(extra).length ? extra : null
      ];
    }

    unpackRecord(record) {
      if (typeof record === 'string' || typeof record === 'number') return this.legacyEntry(record);
      if (!Array.isArray(record) || !record[0]) return null;
      const [id, user, type, postTime, thumb, size, time, extra] = record;
      const item = extra && typeof extra === 'object' ? { ...extra } : {};
      item.id = String(id);
      if (user != null) item.user = user;
      if (type != null) item.type = type;
      if (postTime != null) item.postTime = postTime;
      if (thumb) item.thumb = this.unpackThumb(thumb);
      if (size != null) item.size = size;
      if (time != null) item.time = time;
      return item;
    }

    // 旧格式：字符串 "handle_rkey"，或更早的 { h_r } / { key } 对象
    legacyEntry(entry) {
      const item = typeof entry === 'string' || typeof entry === 'number'
        ? { id: String(entry), time: null }
        : { ...entry };
      if (item.id == null && typeof item.h_r === 'string') item.id = item.h_r;
      if (item.id == null && typeof item.key === 'string') item.id = item.key;
      if (item.id == null || item.id === '') return null;
      item.id = String(item.id);
      if (item.handle == null || item.rkey == null) {
        const at = item.id.lastIndexOf('_');
        if (at > 0) {
          if (item.handle == null) item.handle = item.id.slice(0, at);
          if (item.rkey == null) item.rkey = item.id.slice(at + 1);
        }
      }
      return item;
    }

    loadLegacy(raw) {
      this.history = [];
      this.historyIds = new Set();
      this.chunks = [];
      this.idChunk.clear();
      for (const entry of Array.isArray(raw) ? raw : []) {
        const item = entry && typeof entry === 'object' ? this.legacyEntry(entry) : this.legacyEntry(entry);
        if (!item || this.historyIds.has(item.id)) continue;
        this.history.push(item);
        this.historyIds.add(item.id);
      }
      this.legacyStore = true;
      this.legacyDirty = false;
    }

    applyChunks(chunks) {
      this.chunks = [];
      this.history = [];
      this.historyIds = new Set();
      this.idChunk.clear();
      for (const chunk of chunks) {
        const kept = [];
        for (const item of chunk) {
          const id = String(item.id);
          if (!id || this.historyIds.has(id)) continue;
          item.id = id;
          kept.push(item);
          this.history.push(item);
          this.historyIds.add(id);
          this.idChunk.set(id, this.chunks.length);
        }
        this.chunks.push(kept);
      }
    }

    async migrateLegacy() {
      if (!this.legacyStore) return;
      const chunks = [];
      for (let i = 0; i < this.history.length; i += this.chunkSize) {
        chunks.push(this.history.slice(i, i + this.chunkSize));
      }
      try {
        for (let i = 0; i < chunks.length; i++) {
          await GM_setValue(HIST_CHUNK_PREFIX + i, chunks[i].map(item => this.packRecord(item)));
        }
        await GM_setValue(HIST_META_KEY, {
          v: 2, size: this.chunkSize, chunks: chunks.length, count: this.history.length
        });
        this.chunks = chunks;
        this.idChunk.clear();
        this.chunks.forEach((chunk, index) => chunk.forEach(item => this.idChunk.set(String(item.id), index)));
        this.legacyStore = false;
        this.legacyDirty = false;
        this.dirtyChunks.clear();
        this.metaDirty = false;
      } catch (error) {
        // 分块没写成：继续把旧的单键值当作唯一来源，下次加载再试
        this.chunks = [];
        this.idChunk.clear();
        this.legacyStore = true;
        console.warn('[bsky下载] 下载记录分块迁移失败，暂用旧的单键存储：', error);
      }
    }

    appendRecord(record) {
      const id = String(record.id);
      if (!id || this.historyIds.has(id)) return false;
      let index = this.chunks.length - 1;
      if (index < 0 || this.chunks[index].length >= this.chunkSize) {
        this.chunks.push([]);
        index = this.chunks.length - 1;
      }
      record.id = id;
      this.chunks[index].push(record);
      this.history.push(record);
      this.historyIds.add(id);
      this.idChunk.set(id, index);
      this.dirtyChunks.add(index);
      this.metaDirty = true;
      this.legacyDirty = true;
      return true;
    }

    markDirty(id) {
      const index = this.idChunk.get(String(id));
      if (index == null) return;
      this.dirtyChunks.add(index);
      this.metaDirty = true;
      this.legacyDirty = true;
    }

    // 所有写入串成一条链，旧的快照永远不会最后落地把新的盖掉
    flushHistory() {
      this.flushChain = this.flushChain.then(() => this.flushNow(), () => this.flushNow());
      return this.flushChain;
    }

    async flushNow() {
      if (this.legacyStore) {
        if (!this.legacyDirty) return;
        const payload = this.toStored();
        this.legacyDirty = false;
        this.metaDirty = false;
        try {
          await GM_setValue(HIST_LEGACY_KEY, payload);
        } catch (error) {
          this.legacyDirty = true;
          throw error;
        }
        return;
      }
      for (const index of [...this.dirtyChunks]) {
        // 先快照再清标记：写的过程中新加的行会把块重新标脏，不会丢
        const rows = (this.chunks[index] || []).map(item => this.packRecord(item));
        this.dirtyChunks.delete(index);
        try {
          // 读-改-写：保留别的标签页在这块里追加过的行
          const stored = await GM_getValue(HIST_CHUNK_PREFIX + index, []);
          const payload = this.mergeChunkRows(index, rows, Array.isArray(stored) ? stored : []);
          await GM_setValue(HIST_CHUNK_PREFIX + index, payload);
        } catch (error) {
          this.dirtyChunks.add(index);
          throw error;
        }
      }
      if (!this.dirtyChunks.size) this.removedIds.clear();
      if (this.metaDirty && !this.dirtyChunks.size) {
        const meta = {
          v: 2, size: this.chunkSize, chunks: this.chunks.length, count: this.history.length
        };
        this.metaDirty = false;
        try {
          await GM_setValue(HIST_META_KEY, meta);
        } catch (error) {
          this.metaDirty = true;
          throw error;
        }
      }
    }

    async addHistory(infoObj) {
      if (!infoObj || infoObj.id == null || infoObj.id === '') return false;
      if (!this.appendRecord({ ...infoObj, time: Date.now() })) return false;
      await this.flushHistory();
      return true;
    }

    isDownloaded(key) {
      return this.historyIds.has(String(key));
    }

    async clearHistory() {
      await this.flushChain.catch(() => {});
      const meta = await GM_getValue(HIST_META_KEY, null);
      const count = Math.max(Number(meta && meta.chunks) || 0, this.chunks.length);
      for (let i = 0; i < count; i++) await GM_setValue(HIST_CHUNK_PREFIX + i, []);
      await GM_setValue(HIST_META_KEY, { v: 2, size: this.chunkSize, chunks: 0, count: 0 });
      await GM_setValue(HIST_LEGACY_KEY, []);
      this.chunks = [];
      this.history = [];
      this.historyIds.clear();
      this.idChunk.clear();
      this.dirtyChunks.clear();
      this.removedIds.clear();
      this.remoteDirty = false;
      this.metaDirty = false;
      this.legacyStore = false;
      this.legacyDirty = false;
    }

    async removeHistory(id) {
      const key = String(id);
      const index = this.idChunk.get(key);
      if (index == null) {
        const at = this.history.findIndex(item => String(item.id) === key);
        if (at < 0) return;
        this.history.splice(at, 1);
        this.historyIds.delete(key);
        this.metaDirty = true;
        this.legacyDirty = true;
        await this.flushHistory();
        return;
      }
      const chunk = this.chunks[index] || [];
      const chunkAt = chunk.findIndex(item => String(item.id) === key);
      if (chunkAt >= 0) chunk.splice(chunkAt, 1);
      const historyAt = this.history.findIndex(item => String(item.id) === key);
      if (historyAt >= 0) this.history.splice(historyAt, 1);
      this.idChunk.delete(key);
      this.historyIds.delete(key);
      this.dirtyChunks.add(index);
      // 写入落地前不让并集合并把这个 id 又带回来
      this.removedIds.add(key);
      this.metaDirty = true;
      this.legacyDirty = true;
      await this.flushHistory();
    }

    async saveHistory() {
      await this.flushHistory();
    }

    // 导出仍是可读的单条记录数组；没有详情的旧记录导出成字符串
    toStored() {
      return this.history.map(item => {
        const keys = Object.keys(item).filter(key => item[key] !== undefined);
        return keys.length <= 2 && keys.every(key => key === 'id' || key === 'time') && item.time == null
          ? String(item.id) : item;
      });
    }

    importHistory(entries) {
      const index = new Map(this.history.map(item => [String(item.id), item]));
      let added = 0;
      let enriched = 0;
      for (const entry of entries) {
        const source = typeof entry === 'string' || typeof entry === 'number'
          ? this.legacyEntry(entry)
          : (entry && typeof entry === 'object' ? this.legacyEntry(entry) : null);
        if (!source || !source.id) continue;
        const id = String(source.id);
        const existing = index.get(id);
        if (!existing) {
          const record = { ...source, id };
          if (this.appendRecord(record)) {
            index.set(id, record);
            added++;
          }
        } else if (!existing.thumb && source.thumb) {
          const patch = {};
          for (const key of ['user', 'handle', 'did', 'rkey', 'type', 'postTime', 'thumb', 'size']) {
            if (source[key] != null) patch[key] = source[key];
          }
          if (source.time != null) patch.time = source.time;
          Object.assign(existing, patch);
          this.markDirty(id);
          enriched++;
        }
      }
      return { added, enriched, total: this.history.length };
    }
  }

  const store = new HistoryStore();
  let showSensitive = false;
  let historyBtn = null;
  let historyOverlay = null;

  const TEXT = {
    download: '下载',
    completed: '下载完成',
    settings: '下载设置',
    history: '下载记录',
    historyButtonHide: '隐藏下载记录按钮',
    historyButtonShow: '显示下载记录按钮',
    dialog: {
      title: '下载设置',
      save: '保存',
      saveHistory: '保存下载记录',
      clearHistory: '(清除)',
      clearConfirm: '确认要清除下载记录？',
      historyCount: n => '已记录 ' + n + ' 条',
      showSensitive: '自动展开敏感内容',
      pattern: '文件名格式'
    },
    historyDialog: {
      title: '下载记录',
      empty: '暂无下载记录',
      search: '搜索帖子 ID / 用户 / 类型',
      matches: n => '匹配 ' + n + ' 条',
      prev: '上一页',
      next: '下一页',
      pageInfo: (a, b) => '第 ' + a + ' / ' + b + ' 页',
      goPage: '跳转',
      backfillPage: '补全本页',
      backfillPageHint: '为缺少缩略图、作者或发布时间的记录补全信息（每条 1～2 个公开接口请求）',
      backfillEmpty: '本页没有需要补全的记录',
      backfillQueued: n => '已加入补全队列：' + n + ' 条',
      noMatch: '没有匹配的记录',
      clear: '清除全部',
      clearConfirm: '确认要清除全部下载记录？',
      copied: '已复制',
      colThumb: '缩略图',
      colUser: '用户',
      colType: '类型',
      colSize: '大小',
      colPostTime: '发布时间',
      colDownTime: '下载时间',
      colId: '帖子',
      colAction: '操作',
      go: '前往',
      del: '删除',
      unknownDate: '未知',
      unknownSize: '未知',
      unavailable: '缩略图不可用',
      types: { photo: '图片', video: '视频', gallery: '图集', gif: '动图' },
      importDone: (added, enriched, total) => `导入完成：新增 ${added} 条，补全 ${enriched} 条，共 ${total} 条记录。`
    }
  };

  const INVALID_CHARS = {
    '\\': '＼',
    '/': '／',
    '|': '｜',
    '<': '＜',
    '>': '＞',
    ':': '：',
    '*': '＊',
    '?': '？',
    '"': '＂'
  };

  const stripUnsafe = value => String(value)
    .replace(/[\\/|<>*?:"\u0000-\u001f]/g, ch => (INVALID_CHARS[ch] !== undefined ? INVALID_CHARS[ch] : ''))
    .replace(/\u200b|\u200c|\u200d|\u2060|\ufeff|🔞/g, '');

  return {
    historyStore: store,
    rowFillers: new Map(),
    thumbLoaders: new Map(),
    thumbObserver: null,
    detailsQueue: [],
    detailsPending: new Set(),
    detailsRunning: false,
    historyMenuId: null,
    historyBtnVisible: true,

    init: async function () {
      showSensitive = await GM_getValue('show_sensitive', false);
      try {
        GM_registerMenuCommand(TEXT.settings, () => this.settings());
        GM_registerMenuCommand(TEXT.history, () => this.showHistory());
        GM_registerMenuCommand('导出下载记录（备份为 JSON 文件）', () => this.exportHistoryFile());
        GM_registerMenuCommand('导入下载记录（选择 JSON 文件）', () => this.importHistoryFile());
      } catch (e) {}

      const baseStyle = document.createElement('style');
      baseStyle.textContent = this.css;
      document.head.appendChild(baseStyle);

      this.sensitiveStyle = document.createElement('style');
      this.sensitiveStyle.textContent = showSensitive ? this.cssSensitive : '';
      document.head.appendChild(this.sensitiveStyle);

      await store.init();
      store.onRemoteChange = () => {
        store.syncRecent().then(() => {
          this.refreshDone();
          this.updateHistoryCount();
        }).catch(() => {});
      };
      store.watchRemoteHistory();

      await this.registerHistoryButtonMenu();
      this.renderHistoryButton();

      new MutationObserver(records => {
        records.forEach(record => record.addedNodes.forEach(node => this.detect(node)));
      }).observe(document.body, {
        childList: true,
        subtree: true
      });
    },

    detect: function (node) {
      if (!node || typeof node.querySelector !== 'function') return;
      const path = window.location.pathname;

      if (path.includes('/post/')) {
        const item = node.querySelector('div[data-testid*="postThreadItem"]');
        if (item && item.lastChild) this.addButtonTo(item.lastChild);
        return;
      }

      if (path.includes('/hashtag/') || path.includes('/search')) {
        const first = node.querySelector('div[role="link"]>div');
        if (!first || !node.lastChild || !node.lastChild.children) return;
        const children = node.lastChild.children;
        for (let i = 1; i < children.length; i++) {
          const link = children[i].querySelector('div[role="link"]');
          if (!link || !link.lastChild) continue;
          const target = link.lastChild.lastChild;
          if (target) this.addButtonTo(target);
        }
        return;
      }

      const link = node.querySelector('div[role="link"]>div');
      if (link && link.lastChild) this.addButtonTo(link.lastChild.lastChild);
    },

    extractPostInfo: function (postUrl, mediaUrl) {
      const info = { handle: '', did: '', rkey: '', key: '' };

      const postMatch = String(postUrl).match(/bsky\.app\/profile\/([^/]+)\/post\/([^/?#]+)/);
      if (postMatch) {
        info.handle = decodeURIComponent(postMatch[1]);
        info.rkey = postMatch[2];
      } else {
        const localMatch = window.location.pathname.match(/\/profile\/([^/]+)\/post\/([^/?#]+)/);
        if (localMatch) {
          info.handle = decodeURIComponent(localMatch[1]);
          info.rkey = localMatch[2];
        }
      }

      const mediaMatch = decodeURIComponent(mediaUrl).match(/did:([a-z]+):([^/]+)\//);
      if (mediaMatch) info.did = 'did:' + mediaMatch[1] + ':' + mediaMatch[2];

      if (info.handle && info.rkey) info.key = info.handle + '_' + info.rkey;
      return info;
    },

    addButtonTo: function (nodediv) {
      if (!nodediv) return;
      if (nodediv.dataset.tmdDetected) return;
      nodediv.dataset.tmdDetected = 'true';

      const tryAdd = () => {
        const media = nodediv.querySelector('img, video');
        if (!media) return false;
        const mediaUrl = media.tagName === 'VIDEO' ? (media.poster || media.src) : media.src;
        if (!mediaUrl) return false;

        let btnGroup = nodediv.lastChild;
        const postLink = nodediv.querySelector('a[href*="/post/"]');
        const postUrl = postLink ? postLink.href : window.location.href;
        if (!postLink) {
          if (!btnGroup) return false;
          btnGroup = btnGroup.lastChild;
        }
        if (!btnGroup) return false;
        if (btnGroup.dataset.tmdDetected) return true;

        const btnMore = btnGroup.lastChild;
        if (!btnMore || !btnMore.querySelector('svg')) return false;

        const postInfo = this.extractPostInfo(postUrl, mediaUrl);
        if (!postInfo.did || !postInfo.rkey) return false;
        btnGroup.dataset.tmdDetected = 'true';

        const btnDown = btnMore.cloneNode(true);
        const svg = btnDown.lastChild && btnDown.lastChild.querySelector('svg');
        if (!svg) return false;
        svg.innerHTML = this.svg;

        const isDone = store.isDownloaded(postInfo.key);
        btnDown.dataset.tmdKey = postInfo.key;
        this.status(btnDown, 'tmd-down');
        this.status(btnDown, isDone ? 'completed' : 'download', isDone ? TEXT.completed : TEXT.download);
        btnGroup.appendChild(btnDown);
        btnDown.addEventListener('click', event => this.click(event, btnDown, postInfo, isDone));

        if (showSensitive) {
          const reveal = nodediv.querySelector(
            'div[aria-labelledby] div[role="button"][tabindex="0"]:not([data-testid]) > div[dir] > span > span'
          );
          if (reveal) reveal.click();
        }
        return true;
      };

      if (tryAdd()) return;

      const observer = new MutationObserver(() => {
        if (tryAdd()) observer.disconnect();
      });
      observer.observe(nodediv, {
        childList: true,
        subtree: true
      });
    },

    click: async function (event, btn, postInfo, isDone) {
      event.preventDefault();
      event.stopPropagation();
      if (btn.classList.contains('loading')) return;
      this.status(btn, 'loading', '获取中…');

      let pattern = String(await GM_getValue('filename', DEFAULT_FILENAME)).split('\n').join('');
      if (!pattern.trim()) pattern = DEFAULT_FILENAME;
      const saveHistory = await GM_getValue('save_history', true);

      // 开了很久的标签页不知道别的标签页刚存了什么，下载前先同步尾部记录
      try {
        await store.syncRecent();
        if (store.isDownloaded(postInfo.key)) isDone = true;
      } catch (e) {}

      try {
        const json = await this.fetchJson(postInfo);
        const post = json.thread && json.thread.post;
        if (!post) throw new Error('帖子不存在或已删除');

        const mediaUrls = this.collectMedia(post);
        if (!mediaUrls.length) throw new Error('未找到可下载的媒体');

        const createdAt = (post.record && post.record.createdAt) || post.indexedAt || new Date().toISOString();
        const dateMatch = pattern.match(/{date-time(?:-local)?:([^{}]+)}/);
        const dateFormat = dateMatch ? stripUnsafe(dateMatch[1]) : 'YYYYMMDD-hhmmss';

        const author = post.author || {};
        const displayName = stripUnsafe(author.displayName || author.handle || 'bsky');
        const handle = String(author.handle || 'unknown').replace(/[^a-z0-9_\-]/gi, '_');

        const baseTokens = {
          'user-name': displayName,
          'user-id': handle,
          'date-time': this.formatDate(createdAt, dateFormat),
          'date-time-local': this.formatDate(createdAt, dateFormat, true),
          'rkey': postInfo.rkey
        };

        let remaining = mediaUrls.length;
        let totalBytes = 0;
        const results = [];

        mediaUrls.forEach((url, index) => {
          const rawName = decodeURIComponent(url.split('/').pop() || '').split('?')[0];
          let fileName = 'media';
          let ext = url.includes('m3u8') ? 'mp4' : 'jpg';
          if (rawName.includes('.')) {
            fileName = rawName.split(/[.@]/)[0];
            ext = rawName.split(/[.@]/).pop().toLowerCase();
            if (ext === 'jpeg') ext = 'jpg';
            else if (ext === 'm3u8') ext = 'mp4';
          }
          const fileType = ext === 'mp4' ? 'video' : 'photo';
          const tokens = Object.assign({}, baseTokens, {
            'url': url,
            'file': rawName,
            'file-name': fileName,
            'file-ext': ext,
            'file-type': fileType
          });

          let outName = pattern +
            (mediaUrls.length > 1 && !pattern.includes('{file-name}') ? '-' + index : '') +
            '.{file-ext}';
          outName = outName.replace(/{([^{}:]+)(:[^{}]+)?}/g, (match, name) => (
            tokens[name] !== undefined ? tokens[name] : match
          ));

          let lastPercent = -1;
          this.downloader.add({
            url: url,
            name: outName,
            type: fileType,
            onprogress: progress => {
              const percent = Math.floor(progress * 100);
              if (percent === lastPercent) return;
              lastPercent = percent;
              this.status(btn, null, '下载中 ' + percent + '%');
            },
            onload: blob => {
              if (blob && blob.size) totalBytes += blob.size;
              remaining -= 1;
              results.push((mediaUrls.length > 1 ? index + 1 + ': ' : '') + TEXT.completed);
              this.status(btn, null, results.sort().join('\n'));
              if (remaining === 0) {
                this.status(btn, 'completed', TEXT.completed);
                if (saveHistory && !isDone) this.recordHistory(postInfo, post, mediaUrls, totalBytes);
              }
            },
            onerror: error => {
              remaining = -1;
              const message = (error && (error.message || error.error)) || '下载失败';
              results.push((mediaUrls.length > 1 ? index + 1 + ': ' : '') + message);
              this.status(btn, 'failed', results.sort().join('\n'));
            }
          });
        });
      } catch (error) {
        this.status(btn, 'failed', (error && error.message) || String(error));
      }
    },

    // 一组媒体全部下载成功后写一条记录（字段与 X下载插件 的记录对齐）
    recordHistory: async function (postInfo, post, mediaUrls, totalBytes) {
      if (!postInfo || !postInfo.key) return;
      try {
        const author = (post && post.author) || {};
        const createdAt = (post && ((post.record && post.record.createdAt) || post.indexedAt)) || '';
        const postMs = createdAt ? new Date(createdAt).getTime() : 0;
        let type = 'photo';
        if (mediaUrls.length > 1) type = 'gallery';
        else if (String(mediaUrls[0] || '').includes('m3u8')) type = 'video';
        const size = totalBytes > 0 ? (totalBytes / (1024 * 1024)).toFixed(2) + ' MB' : TEXT.historyDialog.unknownSize;
        await store.addHistory({
          id: postInfo.key,
          user: stripUnsafe(author.displayName || author.handle || ''),
          handle: author.handle || postInfo.handle || '',
          did: author.did || postInfo.did || '',
          rkey: postInfo.rkey || '',
          type: type,
          postTime: postMs && !isNaN(postMs) ? postMs : null,
          thumb: this.collectThumb(post) || '',
          size: size
        });
      } catch (error) {
        console.warn('[bsky下载] 写入下载记录失败：', error);
      }
      this.refreshDone();
      this.updateHistoryCount();
    },

    collectMedia: function (post) {
      const urls = [];
      const push = url => {
        if (url && urls.indexOf(url) < 0) urls.push(url);
      };

      const collectEmbed = embed => {
        if (!embed) return;
        const type = String(embed.$type || '');

        // 引用帖附带媒体：只看 media 部分
        if (type === 'app.bsky.embed.recordWithMedia#view') {
          collectEmbed(embed.media);
          return;
        }
        // 链接卡片：缩略图不算媒体
        if (type === 'app.bsky.embed.external#view') return;

        // 视频：video#view 以及画廊里的视频条目都带 playlist
        if (embed.playlist) {
          push(embed.playlist);
          return;
        }

        // 图片：images#view 用 images[]，新版画廊 gallery#view 用 items[]
        const list = Array.isArray(embed.items) ? embed.items
          : (Array.isArray(embed.images) ? embed.images : null);
        if (list) {
          list.forEach(item => {
            if (!item) return;
            push(item.fullsize || item.playlist || item.thumbnail);
          });
        }
      };

      // 新版协议允许一条帖子带多个 embed（embeds 数组）
      if (Array.isArray(post.embeds)) post.embeds.forEach(collectEmbed);
      collectEmbed(post.embed);
      return urls;
    },

    // 取第一张媒体的缩略图地址，给下载记录当封面
    collectThumb: function (post) {
      if (!post) return '';
      let thumb = '';
      const fromEmbed = embed => {
        if (!embed || thumb) return;
        const type = String(embed.$type || '');
        if (type === 'app.bsky.embed.recordWithMedia#view') {
          fromEmbed(embed.media);
          return;
        }
        if (type === 'app.bsky.embed.external#view') return;
        if (embed.thumbnail) {
          thumb = embed.thumbnail;
          return;
        }
        const list = Array.isArray(embed.items) ? embed.items
          : (Array.isArray(embed.images) ? embed.images : null);
        if (list) {
          for (const item of list) {
            if (!item) continue;
            const candidate = item.thumbnail || item.thumb;
            if (candidate) {
              thumb = candidate;
              return;
            }
          }
        }
      };
      if (Array.isArray(post.embeds)) post.embeds.forEach(fromEmbed);
      if (!thumb) fromEmbed(post.embed);
      return thumb;
    },

    status: function (btn, css, title) {
      if (css) {
        btn.classList.remove('download', 'completed', 'loading', 'failed');
        btn.classList.add(css);
      }
      if (title) btn.title = title;
    },

    // 左下角“下载记录”按钮：数字是记录条数，点击打开记录弹窗
    renderHistoryButton: function () {
      if (historyBtn) historyBtn.remove();
      const btn = document.createElement('div');
      btn.className = 'tmd-history-btn';
      btn.title = TEXT.history;
      const label = document.createElement('label');
      label.innerText = '0';
      btn.appendChild(label);
      btn.onclick = () => this.showHistory();
      document.body.appendChild(btn);
      historyBtn = btn;
      this.updateHistoryCount();
    },

    updateHistoryCount: function () {
      if (historyBtn) {
        const label = historyBtn.querySelector('label');
        if (label) label.innerText = String(store.history.length);
      }
    },

    registerHistoryButtonMenu: async function () {
      let visible = true;
      try {
        visible = (await GM_getValue('tmd_show_history_button', true)) !== false;
      } catch (e) {}
      this.historyBtnVisible = visible;
      const updateMenu = () => {
        document.documentElement.classList.toggle('tmd-hide-history-btn', !visible);
        if (this.historyMenuId !== null && this.historyMenuId !== undefined) {
          try {
            GM_unregisterMenuCommand(this.historyMenuId);
          } catch (e) {}
        }
        try {
          this.historyMenuId = GM_registerMenuCommand(
            visible ? TEXT.historyButtonHide : TEXT.historyButtonShow,
            async () => {
              visible = !visible;
              this.historyBtnVisible = visible;
              await GM_setValue('tmd_show_history_button', visible);
              updateMenu();
            }
          );
        } catch (e) {}
      };
      updateMenu();
    },

    refreshDone: function () {
      const buttons = document.querySelectorAll('.tmd-down[data-tmd-key]');
      buttons.forEach(btn => {
        if (btn.classList.contains('loading')) return;
        const done = store.isDownloaded(btn.dataset.tmdKey);
        this.status(btn, done ? 'completed' : 'download', done ? TEXT.completed : TEXT.download);
      });
    },

    // 记录里缺缩略图、作者、类型或发布时间的旧记录需要补全
    needsDetails: function (item) {
      return !!(item && (!item.thumb || !item.user || !item.type || !item.postTime || !item.did));
    },

    // 用公开接口补全一条记录所需的信息；未登录也能用
    fetchDetails: async function (item) {
      let handle = item.handle || '';
      let rkey = item.rkey || '';
      if ((!handle || !rkey) && item.id && item.id.includes('_')) {
        const at = item.id.lastIndexOf('_');
        handle = handle || item.id.slice(0, at);
        rkey = rkey || item.id.slice(at + 1);
      }
      let did = item.did || '';
      if (!did && handle) {
        if (handle.startsWith('did:')) {
          did = handle;
        } else {
          const res = await fetch(
            'https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=' + encodeURIComponent(handle)
          );
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const data = await res.json();
          did = (data && data.did) || '';
        }
      }
      if (!did || !rkey) return null;
      const json = await this.fetchJson({ did: did, rkey: rkey });
      const post = json && json.thread && json.thread.post;
      if (!post) return null;
      const mediaUrls = this.collectMedia(post);
      const author = post.author || {};
      const createdAt = (post.record && post.record.createdAt) || post.indexedAt || '';
      const ms = createdAt ? new Date(createdAt).getTime() : 0;
      let type = 'photo';
      if (mediaUrls.length > 1) type = 'gallery';
      else if (String(mediaUrls[0] || '').includes('m3u8')) type = 'video';
      return {
        user: stripUnsafe(author.displayName || author.handle || ''),
        handle: author.handle || handle,
        did: author.did || did,
        rkey: rkey,
        type: type,
        postTime: ms && !isNaN(ms) ? ms : null,
        thumb: this.collectThumb(post) || ''
      };
    },

    fillDetails: function (items, onUpdated) {
      let queued = 0;
      for (const item of items) {
        if (!this.needsDetails(item)) continue;
        const id = String(item.id);
        if (this.detailsPending.has(id)) continue;
        this.detailsPending.add(id);
        this.detailsQueue.push({ item: item, onUpdated: onUpdated });
        queued++;
      }
      if (queued && !this.detailsRunning) this.runDetails();
      return queued;
    },

    // 顺序逐条补全，避免对公开接口并发太多请求
    runDetails: async function () {
      if (this.detailsRunning) return;
      this.detailsRunning = true;
      try {
        while (this.detailsQueue.length) {
          const job = this.detailsQueue.shift();
          const item = job.item;
          const id = String(item.id);
          try {
            const patch = await this.fetchDetails(item);
            const record = store.history.find(r => String(r.id) === id);
            if (patch && record) {
              for (const key of ['user', 'handle', 'did', 'rkey', 'type', 'postTime', 'thumb']) {
                const current = record[key];
                if (patch[key] !== undefined && patch[key] !== null && patch[key] !== '' &&
                    (current === undefined || current === null || current === '')) {
                  record[key] = patch[key];
                }
              }
              store.markDirty(id);
              await store.flushHistory();
              if (typeof job.onUpdated === 'function') {
                try { job.onUpdated(record); } catch (e) {}
              }
            }
          } catch (error) {
            console.warn('[bsky下载] 补全记录失败：', error);
          }
          this.detailsPending.delete(id);
        }
      } finally {
        this.detailsRunning = false;
      }
    },

    showHistory: async function () {
      const lang = TEXT.historyDialog;
      try { await store.syncRecent(); } catch (e) {}
      if (historyOverlay && historyOverlay.isConnected) {
        // 已经开着就重新画一遍，拿最新记录
        historyOverlay.remove();
        historyOverlay = null;
      }
      this.thumbObserver?.disconnect();
      this.thumbObserver = null;
      this.thumbLoaders.clear();

      const el = (parent, tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.innerText = text;
        parent.appendChild(node);
        return node;
      };
      const formatDt = ts => {
        if (!ts) return lang.unknownDate;
        const d = new Date(ts);
        const pad = n => String(n).padStart(2, '0');
        return d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + ' ' +
          pad(d.getHours()) + ':' + pad(d.getMinutes());
      };

      const overlay = document.createElement('div');
      overlay.className = 'tmd-hist-wrapper';
      document.body.appendChild(overlay);
      historyOverlay = overlay;

      const close = () => {
        this.thumbObserver?.disconnect();
        this.thumbObserver = null;
        this.thumbLoaders.clear();
        this.rowFillers.clear();
        if (historyOverlay === overlay) historyOverlay = null;
        overlay.remove();
      };
      let pressedOnOverlay = false;
      overlay.addEventListener('mousedown', event => {
        pressedOnOverlay = event.target === overlay;
      });
      overlay.addEventListener('mouseup', event => {
        if (pressedOnOverlay && event.target === overlay) close();
      });

      const dialog = el(overlay, 'div', 'tmd-hist-dialog');
      const header = el(dialog, 'div', 'tmd-hist-header');
      const titleEl = el(header, 'h3', 'tmd-hist-title', '');
      const actions = el(header, 'div', 'tmd-hist-actions');
      const clearBtn = el(actions, 'button', 'tmd-hist-icon-btn danger', lang.clear);
      clearBtn.type = 'button';
      const closeBtn = el(actions, 'button', 'tmd-hist-icon-btn', '✕');
      closeBtn.type = 'button';
      closeBtn.onclick = close;
      const content = el(dialog, 'div', 'tmd-hist-content');

      const typeLabel = raw => {
        const key = String(raw || '').toLowerCase();
        return lang.types[key] || raw || '-';
      };

      let searchTerm = '';
      let page = 0;
      const pageSize = 100;
      let historyCopy = [];
      let filtered = [];
      let totalPages = 1;
      let currentPageItems = [];

      const renderAll = () => {
        this.thumbObserver?.disconnect();
        this.thumbObserver = null;
        this.thumbLoaders.clear();
        this.rowFillers.clear();
        content.innerHTML = '';
        historyCopy = store.history.slice().reverse();
        titleEl.innerText = lang.title + ' (' + store.history.length + ')';
        if (!store.history.length) {
          el(content, 'p', 'tmd-hist-empty', lang.empty);
          return;
        }

        const toolbar = el(content, 'div', 'tmd-hist-toolbar');
        const searchInput = el(toolbar, 'input');
        searchInput.type = 'search';
        searchInput.placeholder = lang.search;
        searchInput.value = searchTerm;
        const matchInfo = el(toolbar, 'span', 'tmd-hist-muted', '');
        const prevBtn = el(toolbar, 'button', 'tmd-hist-btn', lang.prev);
        prevBtn.type = 'button';
        const pageInfo = el(toolbar, 'span', '', '');
        const jumpInput = el(toolbar, 'input');
        jumpInput.type = 'number';
        jumpInput.min = '1';
        jumpInput.className = 'tmd-hist-jump';
        const jumpBtn = el(toolbar, 'button', 'tmd-hist-btn', lang.goPage);
        jumpBtn.type = 'button';
        const nextBtn = el(toolbar, 'button', 'tmd-hist-btn', lang.next);
        nextBtn.type = 'button';
        const detailStatus = el(toolbar, 'span', 'tmd-hist-muted', '');
        const backfillBtn = el(toolbar, 'button', 'tmd-hist-btn', lang.backfillPage);
        backfillBtn.type = 'button';
        backfillBtn.title = lang.backfillPageHint;

        const card = el(content, 'div', 'tmd-hist-card');
        const tableWrap = el(card, 'div', 'tmd-hist-table-wrap');
        const table = el(tableWrap, 'table', 'tmd-hist-table');
        const thead = el(table, 'thead');
        const trHead = el(thead, 'tr');
        [lang.colThumb, lang.colUser, lang.colType, lang.colSize, lang.colPostTime,
          lang.colDownTime, lang.colId, lang.colAction].forEach((label, idx) => {
          const th = el(trHead, 'th');
          const inner = el(th, 'div', 'tmd-hist-th', label);
          // 拖右边缘调列宽
          if (idx < 7) {
            const grip = document.createElement('div');
            grip.className = 'tmd-hist-grip';
            inner.appendChild(grip);
            grip.addEventListener('pointerdown', ev => {
              if (ev.button !== 0) return;
              ev.preventDefault();
              ev.stopPropagation();
              try { grip.setPointerCapture(ev.pointerId); } catch (error) {}
              const cell = grip.parentElement;
              const startX = ev.clientX;
              const startW = cell.getBoundingClientRect().width;
              const onMove = move => {
                cell.style.width = Math.max(48, Math.round(startW + move.clientX - startX)) + 'px';
              };
              const onUp = () => {
                grip.removeEventListener('pointermove', onMove);
                grip.removeEventListener('pointerup', onUp);
                grip.removeEventListener('pointercancel', onUp);
              };
              grip.addEventListener('pointermove', onMove);
              grip.addEventListener('pointerup', onUp);
              grip.addEventListener('pointercancel', onUp);
            });
          }
        });
        const tbody = el(table, 'tbody');

        const applyFilter = (keepPage = false) => {
          const q = String(searchInput.value || '').trim().toLowerCase();
          searchTerm = q;
          filtered = q ? historyCopy.filter(item =>
            String(item.id || '').includes(q) ||
            String(item.user || '').toLowerCase().includes(q) ||
            String(item.handle || '').toLowerCase().includes(q) ||
            String(item.type || '').toLowerCase().includes(q) ||
            typeLabel(item.type).toLowerCase().includes(q) ||
            String(item.size || '').toLowerCase().includes(q)
          ) : historyCopy;
          totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
          if (!keepPage) page = 0;
          matchInfo.innerText = q ? lang.matches(filtered.length) : '';
          renderPage();
        };

        const redrawAfterDelete = () => {
          const pageScroll = content.scrollTop;
          const sideScroll = tableWrap ? tableWrap.scrollLeft : 0;
          historyCopy = store.history.slice().reverse();
          titleEl.innerText = lang.title + ' (' + store.history.length + ')';
          applyFilter(true);
          content.scrollTop = pageScroll;
          if (tableWrap) tableWrap.scrollLeft = sideScroll;
        };

        const renderPage = () => {
          page = Math.min(Math.max(page, 0), totalPages - 1);
          tbody.innerHTML = '';
          this.rowFillers.clear();
          this.thumbLoaders.clear();
          this.thumbObserver?.disconnect();
          this.thumbObserver = null;
          if (typeof IntersectionObserver === 'function') {
            const observer = new IntersectionObserver(entries => {
              for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                observer.unobserve(entry.target);
                const load = this.thumbLoaders.get(entry.target);
                if (load) load();
              }
            }, { root: content, rootMargin: '300px 0px' });
            this.thumbObserver = observer;
          }
          if (!filtered.length) {
            const emptyRow = el(tbody, 'tr');
            const emptyCell = el(emptyRow, 'td', 'tmd-hist-empty', lang.noMatch);
            emptyCell.colSpan = 8;
            pageInfo.innerText = '';
            prevBtn.disabled = true;
            nextBtn.disabled = true;
            prevBtn.style.opacity = '.5';
            nextBtn.style.opacity = '.5';
            currentPageItems = [];
            return;
          }
          pageInfo.innerText = lang.pageInfo(page + 1, totalPages);
          jumpInput.max = String(totalPages);
          jumpInput.value = String(page + 1);
          prevBtn.disabled = page === 0;
          nextBtn.disabled = page >= totalPages - 1;
          prevBtn.style.opacity = prevBtn.disabled ? '.5' : '1';
          nextBtn.style.opacity = nextBtn.disabled ? '.5' : '1';

          currentPageItems = filtered.slice(page * pageSize, (page + 1) * pageSize);
          currentPageItems.forEach(item => {
            const tr = el(tbody, 'tr');
            const tdThumb = el(tr, 'td');
            const tdUser = el(tr, 'td');
            const tdType = el(tr, 'td');
            el(tr, 'td', '', item.size || lang.unknownSize);
            const tdPostTime = el(tr, 'td', '', formatDt(item.postTime));
            el(tr, 'td', '', formatDt(item.time));

            const tdId = el(tr, 'td', 'tmd-hist-id', item.id);
            tdId.title = item.id;
            tdId.onclick = async e => {
              e.stopPropagation();
              try {
                await navigator.clipboard.writeText(item.id);
              } catch (error) {
                const range = document.createRange();
                range.selectNodeContents(tdId);
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
                try { document.execCommand('copy'); } catch (err) {}
                selection.removeAllRanges();
              }
              const original = tdId.innerText;
              tdId.innerText = lang.copied;
              const idToRestore = String(item.id);
              setTimeout(() => { if (tdId.isConnected) tdId.innerText = idToRestore; }, 900);
            };

            const fillRow = () => {
              tdThumb.innerHTML = '';
              tdThumb.title = '';
              this.thumbLoaders.delete(tr);
              this.thumbObserver?.unobserve(tr);
              if (item.thumb) {
                const thumb = el(tdThumb, 'div', 'tmd-hist-thumb');
                const src = item.thumb;
                const load = () => {
                  const probe = new Image();
                  probe.onload = () => { thumb.style.backgroundImage = 'url("' + src + '")'; };
                  probe.onerror = () => { tdThumb.innerHTML = '-'; tdThumb.title = lang.unavailable; };
                  probe.src = src;
                };
                if (this.thumbObserver) {
                  this.thumbLoaders.set(tr, load);
                  this.thumbObserver.observe(tr);
                } else {
                  load();
                }
              } else {
                tdThumb.innerText = '-';
              }
              tdUser.innerText = item.user || item.handle || '-';
              tdUser.title = item.handle ? '@' + item.handle : '';
              tdType.innerText = typeLabel(item.type);
              tdPostTime.innerText = formatDt(item.postTime);
            };
            fillRow();
            this.rowFillers.set(String(item.id), fillRow);

            const tdAction = el(tr, 'td');
            const goBtn = el(tdAction, 'button', 'tmd-hist-btn', lang.go);
            goBtn.type = 'button';
            goBtn.onclick = () => {
              let handle = item.handle || '';
              let rkey = item.rkey || '';
              if (!handle || !rkey) {
                const at = String(item.id).lastIndexOf('_');
                if (at > 0) {
                  handle = handle || item.id.slice(0, at);
                  rkey = rkey || item.id.slice(at + 1);
                }
              }
              window.open(
                'https://bsky.app/profile/' + encodeURIComponent(handle || '') + '/post/' + encodeURIComponent(rkey || item.id),
                '_blank'
              );
            };

            const delBtn = el(tdAction, 'button', 'tmd-hist-btn del', lang.del);
            delBtn.type = 'button';
            delBtn.onclick = async () => {
              try { await store.removeHistory(item.id); } catch (e) {}
              this.refreshDone();
              this.updateHistoryCount();
              redrawAfterDelete();
            };

            // 只对当前页里缺信息的旧记录自动补全一次
            if (this.needsDetails(item)) {
              this.fillDetails([item], () => {
                const filler = this.rowFillers.get(String(item.id));
                if (filler) filler();
              });
            }
          });
        };

        prevBtn.onclick = () => { page--; renderPage(); };
        nextBtn.onclick = () => { page++; renderPage(); };
        const jumpTo = () => {
          const target = parseInt(jumpInput.value, 10);
          if (!target) return;
          page = target - 1;
          renderPage();
        };
        jumpBtn.onclick = jumpTo;
        jumpInput.onkeydown = e => {
          e.stopPropagation();
          if (e.key === 'Enter') jumpTo();
        };
        let searchTimer = null;
        searchInput.oninput = () => {
          clearTimeout(searchTimer);
          searchTimer = setTimeout(() => applyFilter(), 180);
        };
        searchInput.onkeydown = e => {
          e.stopPropagation();
          if (e.key === 'Enter') { clearTimeout(searchTimer); applyFilter(); }
          if (e.key === 'Escape') { searchInput.value = ''; applyFilter(); }
        };
        backfillBtn.onclick = () => {
          const todo = currentPageItems.filter(item => this.needsDetails(item));
          if (!todo.length) {
            detailStatus.innerText = lang.backfillEmpty;
            setTimeout(() => { if (detailStatus.isConnected) detailStatus.innerText = ''; }, 2500);
            return;
          }
          const queued = this.fillDetails(todo, () => {
            for (const it of todo) {
              const filler = this.rowFillers.get(String(it.id));
              if (filler) filler();
            }
          });
          detailStatus.innerText = queued ? lang.backfillQueued(queued) : '';
        };
        applyFilter();
      };

      clearBtn.onclick = async () => {
        if (!confirm(lang.clearConfirm)) return;
        try { await store.clearHistory(); } catch (e) {}
        searchTerm = '';
        page = 0;
        this.refreshDone();
        this.updateHistoryCount();
        renderAll();
      };

      renderAll();
    },

    exportHistoryFile: function () {
      const blob = new Blob([JSON.stringify(store.toStored())], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'bsky_download_history_' + new Date().toISOString().slice(0, 10) + '.json';
      document.documentElement.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => {
        try { URL.revokeObjectURL(url); } catch (e) {}
      }, 60000);
    },

    importHistoryFile: function () {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.style.display = 'none';
      document.body.appendChild(input);
      input.onchange = async () => {
        const file = input.files && input.files[0];
        input.remove();
        if (!file) return;
        let data;
        try {
          data = JSON.parse(await file.text());
        } catch (error) {
          alert('这个文件不是有效的 JSON，导入已取消。');
          return;
        }
        const isBundle = data && !Array.isArray(data) && typeof data === 'object';
        const entries = Array.isArray(data) ? data
          : (isBundle && Array.isArray(data.download_history) ? data.download_history : null);
        if (!entries) {
          alert('文件里没有找到下载记录。');
          return;
        }
        const result = store.importHistory(entries);
        await store.saveHistory();
        this.updateHistoryCount();
        this.refreshDone();
        alert(TEXT.historyDialog.importDone(result.added, result.enriched, result.total));
      };
      input.click();
    },

    settings: async function () {
      try { await store.syncRecent(); } catch (e) {}
      const make = (parent, tag, style, content) => {
        const node = document.createElement(tag);
        if (style) node.style.cssText = style;
        if (content !== undefined) {
          if (tag === 'input') {
            if (content === 'checkbox') node.type = 'checkbox';
            else node.value = content;
          } else if (tag === 'textarea') {
            node.value = content;
          } else {
            node.innerHTML = content;
          }
        }
        parent.appendChild(node);
        return node;
      };

      const overlay = make(
        document.body,
        'div',
        'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:2147483000;'
      );
      let pressedOverlay = false;
      overlay.addEventListener('mousedown', event => {
        pressedOverlay = event.target === overlay;
      });
      overlay.addEventListener('mouseup', event => {
        if (pressedOverlay && event.target === overlay) overlay.remove();
      });

      const dialog = make(
        overlay,
        'div',
        'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,calc(100vw - 40px));' +
        'background:#fff;color:#111;border-radius:12px;box-shadow:0 16px 48px rgba(0,0,0,.28);' +
        'font:14px/1.55 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;overflow:hidden;'
      );

      const head = make(
        dialog,
        'div',
        'display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #e8e8e8;'
      );
      make(head, 'strong', 'font-size:16px;', TEXT.dialog.title);
      const close = make(
        head,
        'button',
        'border:0;background:transparent;color:#666;font-size:18px;line-height:1;cursor:pointer;padding:4px 6px;',
        '✕'
      );
      close.type = 'button';
      close.onclick = () => overlay.remove();

      const body = make(dialog, 'div', 'padding:16px 18px 18px;display:grid;gap:14px;');

      const historyRow = make(body, 'label', 'display:flex;align-items:center;gap:8px;margin:0;');
      const historyInput = make(historyRow, 'input', 'margin:0;', 'checkbox');
      historyInput.checked = await GM_getValue('save_history', true);
      historyInput.onchange = () => GM_setValue('save_history', historyInput.checked);
      make(historyRow, 'span', '', TEXT.dialog.saveHistory);
      const historyCount = make(historyRow, 'span', 'margin-left:auto;color:#777;font-size:12px;', '');
      const refreshCount = () => {
        historyCount.textContent = TEXT.dialog.historyCount(store.history.length);
      };
      refreshCount();
      const clear = make(
        historyRow,
        'span',
        'margin-left:8px;color:#1d9bf0;cursor:pointer;font-size:13px;',
        TEXT.dialog.clearHistory
      );
      clear.onclick = async event => {
        event.preventDefault();
        if (confirm(TEXT.dialog.clearConfirm)) {
          try { await store.clearHistory(); } catch (e) {}
          refreshCount();
          this.refreshDone();
          this.updateHistoryCount();
        }
      };

      const sensitiveRow = make(body, 'label', 'display:flex;align-items:center;gap:8px;margin:0;');
      const sensitiveInput = make(sensitiveRow, 'input', 'margin:0;', 'checkbox');
      sensitiveInput.checked = showSensitive;
      sensitiveInput.onchange = () => {
        showSensitive = sensitiveInput.checked;
        GM_setValue('show_sensitive', showSensitive);
        if (this.sensitiveStyle) {
          this.sensitiveStyle.textContent = showSensitive ? this.cssSensitive : '';
        }
      };
      make(sensitiveRow, 'span', '', TEXT.dialog.showSensitive);

      const field = make(body, 'div', 'display:grid;gap:8px;');
      make(field, 'div', 'font-weight:600;', TEXT.dialog.pattern);

      const textarea = make(
        field,
        'textarea',
        'width:100%;box-sizing:border-box;min-height:88px;padding:8px 10px;border:1px solid #d6d6d6;border-radius:8px;' +
        'font:13px/1.5 ui-monospace,Consolas,"Courier New",monospace;color:#111;background:#fafafa;resize:vertical;',
        await GM_getValue('filename', DEFAULT_FILENAME)
      );

      const tags = make(field, 'div', 'display:flex;flex-wrap:wrap;gap:6px;');
      [
        ['{user-name}', '作者昵称'],
        ['{user-id}', '作者 handle'],
        ['{rkey}', '帖子 rkey'],
        ['{date-time}', 'UTC 发布时间'],
        ['{date-time-local}', '本地发布时间'],
        ['{file-type}', 'video 或 photo'],
        ['{file-name}', '原始文件名']
      ].forEach(([token, tip]) => {
        const chip = make(
          tags,
          'button',
          'border:1px solid #cfe8ff;background:#f3f9ff;color:#1d9bf0;border-radius:999px;padding:2px 10px;' +
          'cursor:pointer;font-size:12px;line-height:1.6;',
          token
        );
        chip.type = 'button';
        chip.title = tip;
        chip.onclick = () => {
          const start = textarea.selectionStart;
          const end = textarea.selectionEnd;
          textarea.value = textarea.value.slice(0, start) + token + textarea.value.slice(end);
          textarea.selectionStart = textarea.selectionEnd = start + token.length;
          textarea.focus();
        };
      });

      make(
        field,
        'div',
        'color:#777;font-size:12px;',
        '示例：{date-time:YYYY-MM-DD} 会输出 2026-12-12；默认时间为 UTC，用 {date-time-local} 换成本地时间。'
      );

      const footer = make(dialog, 'div', 'display:flex;justify-content:flex-end;padding:12px 18px;border-top:1px solid #eee;background:#fafafa;');
      const save = make(
        footer,
        'button',
        'border:0;background:#1d9bf0;color:#fff;border-radius:999px;padding:8px 24px;font-size:14px;cursor:pointer;',
        TEXT.dialog.save
      );
      save.type = 'button';
      save.onclick = () => {
        GM_setValue('filename', textarea.value);
        overlay.remove();
      };
    },

    fetchJson: async function (postInfo) {
      const postUri = 'at://' + postInfo.did + '/app.bsky.feed.post/' + postInfo.rkey;
      const response = await fetch(
        'https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?uri=' +
        encodeURIComponent(postUri) + '&depth=0'
      );
      if (!response.ok) throw new Error('接口请求失败：HTTP ' + response.status);
      return response.json();
    },

    formatDate: function (input, pattern, local) {
      const date = new Date(input);
      if (local) date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
      const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
      const values = {
        YYYY: date.getUTCFullYear(),
        YY: date.getUTCFullYear() % 100,
        MM: date.getUTCMonth() + 1,
        MMM: months[date.getUTCMonth()],
        DD: date.getUTCDate(),
        hh: date.getUTCHours(),
        mm: date.getUTCMinutes(),
        ss: date.getUTCSeconds(),
        h2: date.getUTCHours() % 12,
        ap: date.getUTCHours() < 12 ? 'AM' : 'PM'
      };
      return pattern.replace(/(YY(YY)?|MMM?|DD|hh|mm|ss|h2|ap)/g, token => (
        ('0' + values[token]).slice(-token.length)
      ));
    },

    downloader: (function () {
      const queue = [];
      let active = 0;
      const maxThread = 2;
      let failed = 0;
      let notifier = null;
      let hasFailed = false;

      return {
        add: function (task) {
          queue.push(task);
          if (active < maxThread) {
            active += 1;
            this.next();
          } else {
            this.update();
          }
        },

        next: async function () {
          const task = queue.shift();
          if (!task) {
            active = Math.max(0, active - 1);
            this.update();
            return;
          }
          await this.start(task);
          if (queue.length > 0) this.next();
          else {
            active -= 1;
            this.update();
          }
        },

        start: async function (task) {
          this.update();
          try {
            let blob;
            if (task.type === 'video') {
              blob = await this.downloadVideo(task.url, task.onprogress);
            } else {
              blob = await this.downloadImage(task.url);
            }

            const mime = (blob.type || '').toLowerCase();
            let realExt = 'jpg';
            if (mime.includes('png')) realExt = 'png';
            else if (mime.includes('webp')) realExt = 'webp';
            else if (mime.includes('gif')) realExt = 'gif';
            else if (mime.includes('mp4') || mime.includes('mpeg')) realExt = 'mp4';

            let baseName = task.name;
            if (baseName.includes('.')) baseName = baseName.slice(0, baseName.lastIndexOf('.'));
            task.name = baseName + '.' + realExt;

            this.saveBlob(blob, task.name);
            task.onload(blob);
          } catch (error) {
            const message = String((error && error.message) || error);
            this.fail(task, message);
          }
        },

        downloadImage: function (url) {
          return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
              method: 'GET',
              url: url,
              responseType: 'blob',
              timeout: 60000,
              onload: response => {
                if (response.status >= 200 && response.status < 300 && response.response) {
                  const data = response.response;
                  resolve(data instanceof Blob ? data : new Blob([data], { type: 'image/jpeg' }));
                } else {
                  reject(new Error('HTTP ' + response.status));
                }
              },
              onerror: () => reject(new Error('网络错误')),
              ontimeout: () => reject(new Error('请求超时'))
            });
          });
        },

        downloadVideo: async function (url, onprogress) {
          const masterResponse = await fetch(url);
          if (!masterResponse.ok) throw new Error('HTTP ' + masterResponse.status);
          const master = await masterResponse.text();

          let playlistUrl = url;
          let playlist = master;

          if (master.includes('#EXT-X-STREAM-INF')) {
            playlistUrl = this.pickBestVariant(master, url);
            const mediaResponse = await fetch(playlistUrl);
            if (!mediaResponse.ok) throw new Error('HTTP ' + mediaResponse.status);
            playlist = await mediaResponse.text();
          }

          const parsed = this.parsePlaylist(playlist, playlistUrl);
          if (!parsed.segments.length) throw new Error('播放列表为空');

          const chunks = [];
          if (parsed.init) {
            const initResponse = await fetch(parsed.init);
            if (!initResponse.ok) throw new Error('HTTP ' + initResponse.status);
            chunks.push(await initResponse.arrayBuffer());
          }

          for (let i = 0; i < parsed.segments.length; i++) {
            const response = await fetch(parsed.segments[i]);
            if (!response.ok) throw new Error('HTTP ' + response.status);
            chunks.push(await response.arrayBuffer());
            if (onprogress) onprogress((i + 1) / parsed.segments.length);
          }

          return new Blob(chunks, { type: 'video/mp4' });
        },

        pickBestVariant: function (master, baseUrl) {
          const lines = master.split(/\r?\n/);
          let best = '';
          let bestBandwidth = -1;

          for (let i = 0; i < lines.length; i++) {
            if (!lines[i].startsWith('#EXT-X-STREAM-INF')) continue;
            const match = lines[i].match(/BANDWIDTH=(\d+)/i);
            const bandwidth = match ? parseInt(match[1], 10) : 0;
            const next = lines[i + 1] && lines[i + 1].trim();
            if (next && !next.startsWith('#') && bandwidth > bestBandwidth) {
              bestBandwidth = bandwidth;
              best = next;
            }
          }
          return new URL(best || baseUrl, baseUrl).toString();
        },

        parsePlaylist: function (playlist, baseUrl) {
          const segments = [];
          let init = null;
          playlist.split(/\r?\n/).forEach(line => {
            const value = line.trim();
            if (!value) return;
            const mapMatch = value.match(/^#EXT-X-MAP:.*URI="([^"]+)"/);
            if (mapMatch) {
              init = new URL(mapMatch[1], baseUrl).toString();
              return;
            }
            if (value.startsWith('#')) return;
            segments.push(new URL(value, baseUrl).toString());
          });
          return { init: init, segments: segments };
        },

        saveBlob: function (blob, name) {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = name;
          link.style.display = 'none';
          document.body.appendChild(link);
          link.click();
          link.remove();

          setTimeout(() => {
            try {
              URL.revokeObjectURL(url);
            } catch (e) {}
          }, 60000);
        },

        fail: function (task, message) {
          try {
            task.onerror({ message: message });
          } catch (e) {
            console.error('[bsky下载] onerror 处理失败：', e);
          }
          failed += 1;
          this.update();
        },

        update: function () {
          if (!notifier) {
            notifier = document.createElement('div');
            notifier.title = 'bsky 媒体下载';
            notifier.classList.add('tmd-notifier');
            notifier.innerHTML = '<label>0</label>|<label>0</label>';
            document.body.appendChild(notifier);
          }

          if (failed > 0 && !hasFailed) {
            hasFailed = true;
            notifier.innerHTML += '|';
            const clear = document.createElement('label');
            notifier.appendChild(clear);
            clear.onclick = () => {
              notifier.innerHTML = '<label>0</label>|<label>0</label>';
              failed = 0;
              hasFailed = false;
              this.update();
            };
          }

          notifier.firstChild.innerText = active;
          notifier.firstChild.nextElementSibling.innerText = queue.length;
          if (failed > 0) notifier.lastChild.innerText = failed;
          if (active > 0 || queue.length > 0 || failed > 0) notifier.classList.add('running');
          else notifier.classList.remove('running');
        }
      };
    })(),

    css: `
.tmd-down {margin-left: 12px; order: 99;}
.tmd-down:hover > div > div > div > div {color: rgba(29, 161, 242, 1.0);}
.tmd-down:hover > div > div > div > div > div {background-color: rgba(29, 161, 242, 0.1);}
.tmd-down:active > div > div > div > div > div {background-color: rgba(29, 161, 242, 0.2);}
.tmd-down:hover svg {color: rgba(29, 161, 242, 1.0);}
.tmd-down:hover div:first-child:not(:last-child) {background-color: rgba(29, 161, 242, 0.1);}
.tmd-down:active div:first-child:not(:last-child) {background-color: rgba(29, 161, 242, 0.2);}
.tmd-down.tmd-media {position: absolute; right: 0;}
.tmd-down.tmd-media > div {display: flex; border-radius: 99px; margin: 2px;}
.tmd-down.tmd-media > div > div {display: flex; margin: 6px; color: #fff;}
.tmd-down.tmd-media:hover > div {background-color: rgba(255,255,255, 0.6);}
.tmd-down.tmd-media:hover > div > div {color: rgba(29, 161, 242, 1.0);}
.tmd-down.tmd-media:not(:hover) > div > div {filter: drop-shadow(0 0 1px #000);}
.tmd-down g {display: none;}
.tmd-down.download g.download, .tmd-down.completed g.completed, .tmd-down.loading g.loading, .tmd-down.failed g.failed {display: unset;}
.tmd-down.loading svg {animation: spin 1s linear infinite;}
@keyframes spin {0% {transform: rotate(0deg);} 100% {transform: rotate(360deg);}}
.tmd-btn {display: inline-block; background-color: #1DA1F2; color: #FFFFFF; padding: 0 20px; border-radius: 99px;}
.tmd-tag {display: inline-block; background-color: #FFFFFF; color: #1DA1F2; padding: 0 10px; border-radius: 10px; border: 1px solid #1DA1F2; font-weight: bold; margin: 5px;}
.tmd-btn:hover {background-color: rgba(29, 161, 242, 0.9);}
.tmd-tag:hover {background-color: rgba(29, 161, 242, 0.1);}
.tmd-notifier {display: none; position: fixed; left: 16px; bottom: 62px; color: #000; background: #fff; border: 1px solid #ccc; border-radius: 8px; padding: 4px; z-index: 2147483000;}
.tmd-notifier.running {display: flex; align-items: center;}
.tmd-notifier label {display: inline-flex; align-items: center; margin: 0 8px;}
.tmd-notifier label:before {content: " "; width: 32px; height: 16px; background-position: center; background-repeat: no-repeat;}
.tmd-notifier label:nth-child(1):before {background-image:url("data:image/svg+xml;charset=utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22><path d=%22M3,14 v5 q0,2 2,2 h14 q2,0 2,-2 v-5 M7,10 l4,4 q1,1 2,0 l4,-4 M12,3 v11%22 fill=%22none%22 stroke=%22%23666%22 stroke-width=%222%22 stroke-linecap=%22round%22 /></svg>");}
.tmd-notifier label:nth-child(2):before {background-image:url("data:image/svg+xml;charset=utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22><path d=%22M12,2 a1,1 0 0 1 0,20 a1,1 0 0 1 0,-20 M12,5 v7 h6%22 fill=%22none%22 stroke=%22%23999%22 stroke-width=%222%22 stroke-linejoin=%22round%22 stroke-linecap=%22round%22 /></svg>");}
.tmd-notifier label:nth-child(3):before {background-image:url("data:image/svg+xml;charset=utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22><path d=%22M12,0 a2,2 0 0 0 0,24 a2,2 0 0 0 0,-24%22 fill=%22%23f66%22 stroke=%22none%22 /><path d=%22M14.5,5 a1,1 0 0 0 -5,0 l0.5,9 a1,1 0 0 0 4,0 z M12,17 a2,2 0 0 0 0,5 a2,2 0 0 0 0,-5%22 fill=%22%23fff%22 stroke=%22none%22 /></svg>");}
.tmd-down.tmd-img {position: absolute; right: 0; bottom: 0; display: none !important;}
.tmd-down.tmd-img > div {display: flex; border-radius: 99px; margin: 2px; background-color: rgba(255,255,255, 0.6);}
.tmd-down.tmd-img > div > div {display: flex; margin: 6px; color: #fff !important;}
.tmd-down.tmd-img:not(:hover) > div > div {filter: drop-shadow(0 0 1px #000);}
.tmd-down.tmd-img:hover > div > div {color: rgba(29, 161, 242, 1.0);}
:hover > .tmd-down.tmd-img, .tmd-img.loading, .tmd-img.completed, .tmd-img.failed {display: block !important;}

/* ---- 下载记录：左下角按钮 + 弹窗（移植自 X下载插件） ---- */
html.tmd-hide-history-btn .tmd-history-btn {display: none !important;}
.tmd-history-btn {position: fixed; left: 16px; bottom: 16px; display: flex; align-items: center; color: #000; background: #fff; border: 1px solid #ccc; border-radius: 8px; padding: 4px; cursor: pointer; z-index: 9999; box-shadow: 0 2px 5px rgba(0,0,0,.2); transition: .2s;}
.tmd-history-btn:hover {background: #f0f0f0;}
.tmd-history-btn label {display: inline-flex; align-items: center; margin: 0 8px; cursor: pointer; font-family: monospace; font-size: 14px;}
.tmd-history-btn label::before {content: ""; display: inline-block; width: 18px; height: 18px; margin-right: 6px; background: center / contain no-repeat url("data:image/svg+xml;charset=utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2218%22 height=%2218%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23666%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><path d=%22M5,3 h11 l3,3 v15 h-14 z%22/><path d=%22M8,10 h8 M8,14 h8 M8,18 h5%22/></svg>");}
.tmd-hist-wrapper {position: fixed; inset: 0; background: rgba(0,0,0,.5); z-index: 2147483000; display: flex; justify-content: center; align-items: center; font-family: system-ui,-apple-system,"Segoe UI","Microsoft YaHei UI","Microsoft YaHei","PingFang SC",sans-serif; font-size: 13px; color: #0f1419;}
.tmd-hist-dialog {background: #fff; border-radius: 12px; width: min(1200px, 96vw); height: auto; max-height: 92vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 16px 48px rgba(0,0,0,.28);}
.tmd-hist-header {padding: 13px 18px; border-bottom: 1px solid #e8e8e8; display: flex; justify-content: space-between; align-items: center; background: #f7f9f9; flex: 0 0 auto;}
.tmd-hist-title {margin: 0; font-size: 16px; font-weight: 600;}
.tmd-hist-actions {display: flex; align-items: center; gap: 12px;}
.tmd-hist-icon-btn {cursor: pointer; display: inline-flex; align-items: center; color: #536471; background: none; border: none; padding: 4px 6px; font-size: 14px; line-height: 1; border-radius: 6px;}
.tmd-hist-icon-btn:hover {color: #0f1419; background: #e8e8e8;}
.tmd-hist-icon-btn.danger {color: #f4212e; font-size: 13px;}
.tmd-hist-icon-btn.danger:hover {color: #c50f1a; background: #fce8e8;}
.tmd-hist-content {flex: 1 1 auto; min-height: 0; overflow: auto; padding: 14px 16px 16px;}
.tmd-hist-empty {text-align: center; color: #536471; margin: 20px 0; padding: 20px;}
.tmd-hist-toolbar {display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 16px; border: 1px solid #eff3f4; border-radius: 12px; background: #fff; margin-bottom: 12px; font-size: 13px;}
.tmd-hist-toolbar input[type="search"] {flex: 1 1 320px; min-width: 200px; max-width: 560px; padding: 7px 12px; border: 1px solid #cfd9de; border-radius: 8px; font-size: 13px; background: #f7f9f9; color: #0f1419;}
.tmd-hist-toolbar input[type="search"]:focus {outline: none; border-color: #1d9bf0; background: #fff;}
.tmd-hist-jump {width: 58px; padding: 5px 8px; border: 1px solid #cfd9de; border-radius: 8px; font-size: 13px; text-align: center;}
.tmd-hist-muted {color: #536471; font-size: 12px;}
.tmd-hist-toolbar span:empty {display: none;}
.tmd-hist-card {border: 1px solid #eff3f4; border-radius: 12px; background: #fff; overflow: hidden;}
.tmd-hist-table-wrap {width: 100%; overflow: auto;}
.tmd-hist-table {width: max-content; min-width: 100%; border-collapse: collapse; text-align: left; font-size: 13px; white-space: nowrap;}
.tmd-hist-table th, .tmd-hist-table td {border-bottom: 1px solid #eff3f4; vertical-align: middle; position: relative;}
.tmd-hist-table td {font-variant-numeric: tabular-nums; padding: 10px 14px; max-width: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;}
.tmd-hist-table td:last-child {max-width: none; overflow: visible; text-align: right; padding-right: 20px;}
.tmd-hist-table th {background: #fbfcfd; color: #536471; position: sticky; top: 0; z-index: 10; font-weight: bold; font-size: 12px; padding: 0;}
.tmd-hist-table th:nth-child(1) .tmd-hist-th {width: 62px;}
.tmd-hist-table th:nth-child(2) .tmd-hist-th {width: 150px;}
.tmd-hist-table th:nth-child(3) .tmd-hist-th {width: 64px;}
.tmd-hist-table th:nth-child(4) .tmd-hist-th {width: 86px;}
.tmd-hist-table th:nth-child(5) .tmd-hist-th {width: 126px;}
.tmd-hist-table th:nth-child(6) .tmd-hist-th {width: 126px;}
.tmd-hist-table th:nth-child(7) .tmd-hist-th {width: 210px;}
.tmd-hist-table th:nth-child(8) .tmd-hist-th {width: auto; min-width: 140px; text-align: right; padding-right: 24px;}
.tmd-hist-th {display: block; padding: 10px 14px; min-width: 40px; overflow: hidden; box-sizing: border-box;}
.tmd-hist-grip {position: absolute; top: 0; right: 0; width: 9px; height: 100%; cursor: col-resize; touch-action: none;}
.tmd-hist-grip::after {content: ''; position: absolute; right: 4px; top: 30%; height: 40%; width: 2px; border-radius: 2px; background: transparent; transition: background .15s;}
.tmd-hist-grip:hover::after {background: #cfd9de;}
.tmd-hist-table tbody tr:hover {background: #f7f9f9;}
.tmd-hist-thumb {width: 44px; height: 44px; border-radius: 6px; background-color: #eee; background-size: cover; background-position: center; background-repeat: no-repeat; display: block; pointer-events: none; box-sizing: border-box;}
.tmd-hist-id {cursor: pointer; color: #536471; font-variant-numeric: tabular-nums;}
.tmd-hist-btn {background: #eff3f4; border: 1px solid #cfd9de; padding: 5px 12px; border-radius: 999px; cursor: pointer; color: #0f1419; font-size: 12px; font-weight: bold; margin-left: 6px; transition: .2s;}
.tmd-hist-btn:hover {background: #e1e8ed;}
.tmd-hist-btn.del {color: #f4212e; border-color: #fcaeb4; background: #fff;}
.tmd-hist-btn.del:hover {background: #fce8e8;}
.tmd-hist-btn:disabled {opacity: .5; cursor: default;}
`,
    cssSensitive: `
/* 自动展开敏感内容的辅助样式 */
li[role="listitem"]>div>div>div>div:not(:last-child) {filter: none;}
li[role="listitem"]>div>div>div>div+div:last-child {display: none;}
`,

    svg: `
<g class="download"><path d="M3,14 v5 q0,2 2,2 h14 q2,0 2,-2 v-5 M7,10 l4,4 q1,1 2,0 l4,-4 M12,3 v11" fill="none" stroke="#788EA5" stroke-width="2" stroke-linecap="round" /></g>
<g class="completed"><path d="M3,14 v5 q0,2 2,2 h14 q2,0 2,-2 v-5 M7,10 l3,4 q1,1 2,0 l8,-11" fill="none" stroke="#1DA1F2" stroke-width="2" stroke-linecap="round" /></g>
<g class="loading"><circle cx="12" cy="12" r="10" fill="none" stroke="#1DA1F2" stroke-width="4" opacity="0.4" /><path d="M12,2 a10,10 0 0 1 10,10" fill="none" stroke="#1DA1F2" stroke-width="4" stroke-linecap="round" /></g>
<g class="failed"><circle cx="12" cy="12" r="11" fill="#f33" stroke="#788EA5" stroke-width="2" opacity="0.8" /><path d="M14,5 a1,1 0 0 0 -4,0 l0.5,9.5 a1.5,1.5 0 0 0 3,0 z M12,17 a2,2 0 0 0 0,4 a2,2 0 0 0 0,-4" fill="#fff" stroke="none" /></g>
`
  };
})();

if (document.body) TMD.init();
else window.addEventListener('DOMContentLoaded', () => TMD.init(), { once: true });