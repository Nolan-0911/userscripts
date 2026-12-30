// ==UserScript==
// @name         B站动态图片批量导出
// @namespace    local.bilibili.dynamic-image-export
// @version      1.0.7
// @updateURL   https://raw.githubusercontent.com/Nolan-0911/userscripts/main/scripts/B%E7%AB%99%E5%8A%A8%E6%80%81%E5%9B%BE%E7%89%87%E6%89%B9%E9%87%8F%E5%AF%BC%E5%87%BA.user.js
// @downloadURL https://raw.githubusercontent.com/Nolan-0911/userscripts/main/scripts/B%E7%AB%99%E5%8A%A8%E6%80%81%E5%9B%BE%E7%89%87%E6%89%B9%E9%87%8F%E5%AF%BC%E5%87%BA.user.js
// @description  在 UP 主空间动态页批量导出全部动态里的图片；命名格式、变量与打包方式沿用 Bilibili-Evolved「图片批量导出」组件
// @author       个人自用
// @match        https://space.bilibili.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      api.bilibili.com
// @connect      hdslb.com
// @connect      i0.hdslb.com
// @connect      i1.hdslb.com
// @connect      i2.hdslb.com
// @connect      biliimg.com
// @run-at       document-idle
// ==/UserScript==
/* jshint esversion: 11 */
/*
 * B站动态图片批量导出（个人自用）
 *
 * 背景：Bilibili-Evolved 的「图片批量导出」组件（imageExporter）只能在每条动态右上角菜单里
 * 逐条点「导出图片」，没有「导出某 UP 全部动态」的入口。本脚本在空间动态页补上批量入口：
 *   1. 调用的就是空间动态页自己的翻页接口（x/polymer/web-dynamic/v1/feed/space），
 *      与插件导出单条时用的 detail 接口是同一套数据结构；
 *   2. 取图逻辑照抄插件：module_dynamic.major.draw.items[].src / opus.pics[].url，
 *      转发动态自己没图就取 orig 的图（动态页含转发内容），专栏动态回退文章接口的图片；
 *   3. 命名完全按插件默认（feedFormat 默认 `[user][ - id][ - n]`，可在面板里改成插件里
 *      自定义过的格式），变量与内置规则同插件：方括号可选段、空值省略、Windows 非法
 *      字符替换为空格；每张图去掉 @... 缩略后缀取原图，扩展名同插件；
 *   4. 每条动态的图片按插件方式打包成一个 zip：`[user][ - id].zip`，内含
 *      `[user][ - id] - 1.jpg` 等。
 *   5. 1.0.1 单张图片下载失败（如 B站 CDN 原图已失效返回 404）不再让整条动态失败：
 *      能下的图片照常打包导出，日志里标 ⚠ 并指出缺第几张；全部图片都失败才计为失败。
 *   6. 1.0.2 支持只重试失败项：整轮导出失败的动态会记入失败清单，面板出现「重试失败 (N)」
 *      按钮，按动态 ID 走 detail 接口逐条补导出（不重新翻列表）；另有「重试指定动态」
 *      输入框可手动填动态 ID 只导出那一条。重试优先写回本次页面会话里选过的文件夹，
 *      否则走直接下载 ZIP。
 *   7. 1.0.4 直接过滤已导出：不勾选「完整扫描」时，翻列表过程中只要整页动态都是
 *      “已导出”或“无图”，就立即提前结束，不再每次翻完所有页（不需要先跑一轮建立索引）；
 *      页面里还有新的图片动态会照常导出，导出后再翻一页确认边界。还没有任何导出记录
 *      的首次导出会自动完整扫一遍。需要强制翻完所有页时勾选「完整扫描」。
 *      清空记录会同时清空失败清单。
 *   8. 1.0.5 优化提示说法：没有新动态时，状态栏和上方统计直接写“全部动态都已下载过，
 *      没有新动态需要导出（检查 X 页共 Y 条：已下载过 A 条、无图 B 条）”，不再堆叠
 *      “已导出 0 条 / 跳过”之类数字；有新动态时写“本次导出 X 条 / Y 张图片，
 *      此前已下载 A 条…”。浏览器多文件下载提示只在真正开始下载第一个 zip 时才写。
 *   9. 1.0.7 按当前所在页签抓取：
 *      - 「动态」页（/dynamic 等）：抓取所有动态里的图片，包含转发内容（转发时按插件规则取
 *        orig 的图，命名变量里的 user/发布时间跟随原作者）；
 *      - 「投稿 → 图文」页（/upload/opus）：抓取投稿图文列表，逐条取详情，只提取 UP 自己
 *        发布的图片（转发动态或作者不是该 UP 的跳过，不取 orig 的图）；
 *      - 「投稿 → 视频」页（/upload/video）：暂不处理，点击导出时提示切换到动态或图文页；
 *      其他页面默认按「动态」处理。面板顶部会显示当前识别到的页面类型；命名格式与导出记录
 *      两种页面共用（图文详情的 id 就是 opus_id，与动态 id 同一套）。
 *
 * 用法：打开任意 UP 主空间（https://space.bilibili.com/123456/dynamic），右下角点
 * 「动态图片批量导出」，确认 UID 后选择「选择文件夹并导出」（Chrome，直接写文件，
 * 无批量下载提示）或「直接下载 ZIP」。已导出动态会按 UID 记在 GM 存储里，重跑自动跳过，
 * 面板里可清空记录。翻页间隔默认 1500ms + 随机抖动，遇到 -352 风控会退避重试。
 */
(() => {
  'use strict'

  const pageWindow = (() => {
    try {
      return typeof unsafeWindow !== 'undefined' ? unsafeWindow : window
    } catch (e) {
      return window
    }
  })()

  // ===== 纯函数区：与 Bilibili-Evolved 对齐的命名 / 取图逻辑 + 简易 ZIP 打包（无外部依赖） =====

  const DEFAULT_FEED_FORMAT = '[user][ - id][ - n]'
  const FEED_FEATURES =
    'itemOpusStyle,listOnlyfans,opusBigCover,onlyfansVote,forwardListHidden,decorationCard,commentsNewVersion,onlyfansAssetsV2,ugcDelete,onlyfansQaCard'

  /** 同 Bilibili-Evolved src/core/utils/title.ts 的 tokenSplit */
  function tokenSplit(format) {
    let startIndex = 0
    let depth = 0
    const tokens = []
    format.split('').forEach((char, index) => {
      if (char === '[') {
        if (depth === 0) {
          tokens.push(format.substring(startIndex, index))
          startIndex = index
        } else {
          depth++
        }
      }
      if (char === ']') {
        if (depth === 0) {
          tokens.push(format.substring(startIndex, index + 1))
          startIndex = index + 1
        } else {
          depth--
        }
      }
    })
    if (startIndex < format.length) {
      tokens.push(format.substring(startIndex))
    }
    return tokens.filter(it => it !== '')
  }

  /** 同 Bilibili-Evolved getTitleVariablesFromDate（使用本地时区，与插件在浏览器里一致） */
  function getTitleVariablesFromDate(date = new Date(), padStartLength = 2) {
    return {
      year: date.getFullYear().toString(),
      month: (date.getMonth() + 1).toString().padStart(padStartLength, '0'),
      day: date.getDate().toString().padStart(padStartLength, '0'),
      hour: date.getHours().toString().padStart(padStartLength, '0'),
      minute: date.getMinutes().toString().padStart(padStartLength, '0'),
      second: date.getSeconds().toString().padStart(padStartLength, '0'),
      millisecond: date.getMilliseconds().toString().substring(0, 3),
    }
  }

  /** 同 Bilibili-Evolved src/core/utils/formatters.ts 的 formatFilename */
  function formatFilename(filename, replacement = '') {
    return filename.replace(/[\/\\:\*\?"<>\|]/g, replacement)
  }

  /** 同 Bilibili-Evolved formatVariables：方括号可选段，变量值为空则整段省略 */
  function formatVariables(format, variables) {
    const tokens = tokenSplit(format)
    const sortedVariables = Object.entries(variables).sort((a, b) => b[0].length - a[0].length)
    const processedTokens = tokens.map(token => {
      if (!token.startsWith('[') || !token.endsWith(']')) {
        return token
      }
      for (const [name, value] of sortedVariables) {
        const regex = new RegExp(`^\\[([^\\[\\]]*?)${name}([^\\[\\]]*?)\\]$`)
        const match = token.match(regex)
        if (match && Boolean(value)) {
          return `${match[1] ?? ''}${value}${match[2] ?? ''}`
        }
      }
      return ''
    })
    const finalValue = processedTokens.join('')
    return formatFilename(finalValue, ' ')
  }

  /** 同 Bilibili-Evolved src/core/utils/index.ts 的 retrieveImageUrl（字符串分支）：
   *  https 化、去掉 ? 参数、去掉 @... 缩略后缀，返回原图链接和扩展名 */
  function retrieveImageUrl(source) {
    if (typeof source !== 'string') {
      return null
    }
    const url = source.replace(/^http:/, 'https:').split('?')[0]
    if (!url) {
      return null
    }
    const thumbMatch = url.match(/^(.+)(\..+?)(@.+)$/)
    if (thumbMatch) {
      return {
        url: thumbMatch[1] + thumbMatch[2],
        extension: thumbMatch[2],
      }
    }
    const noThumbMatch = url.match(/^(.+)(\..+?)$/)
    if (!noThumbMatch) {
      return null
    }
    return {
      url: noThumbMatch[1] + noThumbMatch[2],
      extension: noThumbMatch[2],
    }
  }

  /** 同插件 imageExporter 里的 m()：从 major 中取图片链接 */
  function getImageUrlsFromMajor(major) {
    if (!major) {
      return []
    }
    if (major.draw && major.draw.items) {
      return major.draw.items.flatMap(item => {
        const r = retrieveImageUrl(item.src)
        return r ? [r.url] : []
      })
    }
    if (major.opus && major.opus.pics) {
      return major.opus.pics.flatMap(pic => {
        const r = retrieveImageUrl(pic.url)
        return r ? [r.url] : []
      })
    }
    return []
  }

  /** 同插件 imageExporter 的 p() 中变量取值部分（不依赖 DOM）
   *  authorModule 为最终取图所属动态的作者模块（转发时是 orig 的作者），与插件一致 */
  function buildDynamicVariables(item, info) {
    const authorModule = (info && info.authorModule) || {}
    const titleModule = (info && info.titleModule) || {}
    const origItem = (info && info.origItem) || null
    const publishTime = getTitleVariablesFromDate(new Date((authorModule.pub_ts || 0) * 1000))
    const origAuthor = (origItem && origItem.modules && origItem.modules.module_author) || authorModule
    const origPublishTime = getTitleVariablesFromDate(new Date((origAuthor.pub_ts || 0) * 1000))
    const authorName = authorModule.name ?? ''
    const authorMid = authorModule.mid != null ? String(authorModule.mid) : ''
    const origAuthorModule = origItem && origItem.modules && origItem.modules.module_author
    return {
      id: item.id_str,
      title: titleModule.text ?? '',
      user: authorName,
      userID: authorMid,
      originalUser: origItem ? (origAuthorModule && origAuthorModule.name) ?? '' : authorName,
      originalUserID: origItem
        ? origAuthorModule && origAuthorModule.mid != null
          ? String(origAuthorModule.mid)
          : ''
        : authorMid,
      originalID: (origItem && origItem.id_str) ?? item.id_str,
      publishYear: publishTime.year,
      publishMonth: publishTime.month,
      publishDay: publishTime.day,
      publishHour: publishTime.hour,
      publishMinute: publishTime.minute,
      publishSecond: publishTime.second,
      publishMillisecond: publishTime.millisecond,
      originalPublishYear: origPublishTime.year,
      originalPublishMonth: origPublishTime.month,
      originalPublishDay: origPublishTime.day,
      originalPublishHour: origPublishTime.hour,
      originalPublishMinute: origPublishTime.minute,
      originalPublishSecond: origPublishTime.second,
      originalPublishMillisecond: origPublishTime.millisecond,
    }
  }

  /** 同插件：formatTitle(format, false, variables) 的等价写法 */
  function applyFeedFormat(format, variables) {
    return formatVariables(format, variables)
  }

  // ---- 简易 ZIP（STORE 存储，不压缩；图片本身已压缩）----

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      }
      table[n] = c >>> 0
    }
    return table
  })()

  function crc32(bytes) {
    let c = 0xffffffff
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
    }
    return (c ^ 0xffffffff) >>> 0
  }

  function dosDateTime(date = new Date()) {
    const time =
      ((date.getHours() & 0x1f) << 11) |
      ((date.getMinutes() & 0x3f) << 5) |
      ((date.getSeconds() >> 1) & 0x1f)
    const day =
      (((date.getFullYear() - 1980) & 0x7f) << 9) |
      (((date.getMonth() + 1) & 0x0f) << 5) |
      (date.getDate() & 0x1f)
    return { time, day }
  }

  /** entries: [{ name: string, data: Uint8Array }] -> Blob(application/zip) */
  function createZip(entries) {
    const encoder = new TextEncoder()
    const { time, day } = dosDateTime()
    const chunks = []
    const central = []
    let offset = 0
    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name)
      const data = entry.data
      const crc = crc32(data)
      const local = new Uint8Array(30 + nameBytes.length)
      const lv = new DataView(local.buffer)
      lv.setUint32(0, 0x04034b50, true)
      lv.setUint16(4, 20, true)
      lv.setUint16(6, 0x0800, true) // UTF-8 文件名
      lv.setUint16(8, 0, true) // STORE
      lv.setUint16(10, time, true)
      lv.setUint16(12, day, true)
      lv.setUint32(14, crc, true)
      lv.setUint32(18, data.length, true)
      lv.setUint32(22, data.length, true)
      lv.setUint16(26, nameBytes.length, true)
      lv.setUint16(28, 0, true)
      local.set(nameBytes, 30)
      chunks.push(local, data)

      const cd = new Uint8Array(46 + nameBytes.length)
      const cv = new DataView(cd.buffer)
      cv.setUint32(0, 0x02014b50, true)
      cv.setUint16(4, 20, true)
      cv.setUint16(6, 20, true)
      cv.setUint16(8, 0x0800, true)
      cv.setUint16(10, 0, true)
      cv.setUint16(12, time, true)
      cv.setUint16(14, day, true)
      cv.setUint32(16, crc, true)
      cv.setUint32(20, data.length, true)
      cv.setUint32(24, data.length, true)
      cv.setUint16(28, nameBytes.length, true)
      cv.setUint16(30, 0, true)
      cv.setUint16(32, 0, true)
      cv.setUint16(34, 0, true)
      cv.setUint16(36, 0, true)
      cv.setUint32(38, 0, true)
      cv.setUint32(42, offset, true)
      cd.set(nameBytes, 46)
      central.push(cd)
      offset += local.length + data.length
    }
    const centralSize = central.reduce((sum, c) => sum + c.length, 0)
    const eocd = new Uint8Array(22)
    const ev = new DataView(eocd.buffer)
    ev.setUint32(0, 0x06054b50, true)
    ev.setUint16(4, 0, true)
    ev.setUint16(6, 0, true)
    ev.setUint16(8, entries.length, true)
    ev.setUint16(10, entries.length, true)
    ev.setUint32(12, centralSize, true)
    ev.setUint32(16, offset, true)
    ev.setUint16(20, 0, true)
    return new Blob([...chunks, ...central, eocd], { type: 'application/zip' })
  }

  // ===== 纯函数区结束 =====

  // ---------- 通用小工具 ----------

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

  const state = {
    running: false,
    paused: false,
    stopRequested: false,
    stats: { pages: 0, scanned: 0, noImage: 0, skipped: 0, exported: 0, images: 0, failed: 0, partial: 0 },
    currentUid: '',
  }

  // 本次页面会话最近一次选择的输出文件夹（供「重试失败」直接写回同一文件夹）
  let lastDirectory = null

  const KEYS = {
    format: 'bzDynExport.feedFormat',
    delay: 'bzDynExport.delayMs',
    record: uid => `bzDynExport.exported.${uid}`,
    failed: uid => `bzDynExport.failed.${uid}`,
  }

  function gmGet(key, fallback) {
    try {
      const v = GM_getValue(key, fallback)
      return v === undefined ? fallback : v
    } catch (e) {
      return fallback
    }
  }

  function gmSet(key, value) {
    try {
      GM_setValue(key, value)
    } catch (e) {
      /* 忽略存储异常 */
    }
  }

  function loadRecord(uid) {
    try {
      const raw = gmGet(KEYS.record(uid), '[]')
      const arr = typeof raw === 'string' ? JSON.parse(raw) : raw
      return new Set(Array.isArray(arr) ? arr.map(String) : [])
    } catch (e) {
      return new Set()
    }
  }

  function saveRecord(uid, set) {
    gmSet(KEYS.record(uid), JSON.stringify([...set]))
  }

  function loadFailed(uid) {
    try {
      const raw = gmGet(KEYS.failed(uid), '[]')
      const arr = typeof raw === 'string' ? JSON.parse(raw) : raw
      return new Set(Array.isArray(arr) ? arr.map(String) : [])
    } catch (e) {
      return new Set()
    }
  }

  function saveFailed(uid, set) {
    gmSet(KEYS.failed(uid), JSON.stringify([...set]))
  }

  // ---------- 网络请求 ----------

  function gmRequest(options) {
    return new Promise((resolve, reject) => {
      try {
        GM_xmlhttpRequest({
          method: options.method || 'GET',
          url: options.url,
          responseType: options.responseType || 'text',
          timeout: 30000,
          onload: resolve,
          onerror: () => reject(new Error('网络请求失败')),
          ontimeout: () => reject(new Error('请求超时')),
        })
      } catch (e) {
        reject(e)
      }
    })
  }

  async function fetchJson(url) {
    try {
      const res = await fetch(url, {
        credentials: 'include',
        headers: { Accept: 'application/json, text/plain, */*' },
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      return await res.json()
    } catch (e) {
      // 页面 fetch 失败（CORS / 网络等）时退回 GM_xmlhttpRequest
      const res = await gmRequest({ url, responseType: 'text' })
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`HTTP ${res.status}`)
      }
      return JSON.parse(res.responseText)
    }
  }

  async function fetchBlob(url) {
    try {
      const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      return await res.blob()
    } catch (e) {
      // 明确的 HTTP 状态错误（如图片已失效返回 404）直接抛出；
      // 只有网络 / CORS 类失败才退回 GM_xmlhttpRequest
      if (/^HTTP \d+$/.test((e && e.message) || '')) {
        throw e
      }
      const res = await gmRequest({ url, responseType: 'blob' })
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`HTTP ${res.status}`)
      }
      return res.response
    }
  }

  async function fetchBlobWithRetry(url, attempts = 3) {
    let lastError = null
    for (let i = 1; i <= attempts; i++) {
      if (state.stopRequested) {
        throw new Error('已停止')
      }
      try {
        return await fetchBlob(url)
      } catch (e) {
        lastError = e
        const msg = String((e && e.message) || '')
        // 404 这类永久性 4xx 不重试（408/429 除外）
        if (/^HTTP 4\d\d$/.test(msg) && msg !== 'HTTP 408' && msg !== 'HTTP 429') {
          break
        }
        if (i < attempts) {
          await sleep(700 * i)
        }
      }
    }
    throw lastError || new Error('图片下载失败')
  }

  /** 请求空间动态列表（翻页），带 -352 等风控的退避重试 */
  async function fetchSpacePage(uid, offset) {
    const params = new URLSearchParams({
      host_mid: uid,
      timezone_offset: '-480',
      platform: 'web',
      features: FEED_FEATURES,
    })
    if (offset) {
      params.set('offset', offset)
    }
    const url = `https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/space?${params.toString()}`
    let lastError = null
    for (let attempt = 1; attempt <= 4; attempt++) {
      if (state.stopRequested) {
        throw new Error('已停止')
      }
      await pauseGate()
      try {
        const json = await fetchJson(url)
        if (json.code === 0) {
          return json.data
        }
        if ([-352, -412, -799, -509].includes(json.code)) {
          lastError = new Error(`B站接口返回 ${json.code}（${json.message || '风控校验'}）`)
          ui.log(`遇到风控（code ${json.code}），${attempt * 5} 秒后重试…`)
          await interruptibleSleep(attempt * 5000)
          continue
        }
        throw new Error(`B站接口返回 ${json.code}（${json.message || ''}）`)
      } catch (e) {
        lastError = e
        if (state.stopRequested) {
          throw e
        }
        if (attempt >= 4) {
          break
        }
        await interruptibleSleep(2000 * attempt)
      }
    }
    throw lastError || new Error('获取动态列表失败')
  }

  async function fetchText(url) {
    try {
      const res = await fetch(url, {
        credentials: 'include',
        headers: { Accept: 'application/json, text/plain, */*' },
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      return await res.text()
    } catch (e) {
      const res = await gmRequest({ url, responseType: 'text' })
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`HTTP ${res.status}`)
      }
      return res.responseText
    }
  }

  /** 请求空间投稿图文列表（投稿 → 图文 页，type=all 即“全部图文”）；offset 可能超过 JS 安全整数，按原始文本保留 */
  async function fetchOpusPage(uid, offset) {
    const params = new URLSearchParams({ host_mid: uid, type: 'all' })
    if (offset) {
      params.set('offset', String(offset))
    }
    const url = `https://api.bilibili.com/x/polymer/web-dynamic/v1/opus/feed/space?${params.toString()}`
    let lastError = null
    for (let attempt = 1; attempt <= 4; attempt++) {
      if (state.stopRequested) {
        throw new Error('已停止')
      }
      await pauseGate()
      try {
        const text = await fetchText(url)
        const json = JSON.parse(text)
        if (json.code === 0) {
          const data = json.data || {}
          const m = text.match(/"offset"\s*:\s*"?(\d+)"?/)
          data.offset = m ? m[1] : ''
          return data
        }
        if ([-352, -412, -799, -509].includes(json.code)) {
          lastError = new Error(`B站接口返回 ${json.code}（${json.message || '风控校验'}）`)
          ui.log(`遇到风控（code ${json.code}），${attempt * 5} 秒后重试…`)
          await interruptibleSleep(attempt * 5000)
          continue
        }
        throw new Error(`B站接口返回 ${json.code}（${json.message || ''}）`)
      } catch (e) {
        lastError = e
        if (state.stopRequested) {
          throw e
        }
        if (attempt >= 4) {
          break
        }
        await interruptibleSleep(2000 * attempt)
      }
    }
    throw lastError || new Error('获取投稿图文列表失败')
  }

  /** 按动态 ID 取详情（与 Bilibili-Evolved 插件导出单条时同一个 detail 接口），用于只重试失败项 */
  async function fetchDynamicDetail(id) {
    const url = `https://api.bilibili.com/x/polymer/web-dynamic/v1/detail?id=${encodeURIComponent(id)}`
    let lastError = null
    for (let attempt = 1; attempt <= 4; attempt++) {
      if (state.stopRequested) {
        throw new Error('已停止')
      }
      await pauseGate()
      try {
        const json = await fetchJson(url)
        if (json.code === 0 && json.data && json.data.item) {
          return json.data.item
        }
        if ([-352, -412, -799, -509].includes(json.code)) {
          lastError = new Error(`B站接口返回 ${json.code}（${json.message || '风控校验'}）`)
          ui.log(`遇到风控（code ${json.code}），${attempt * 5} 秒后重试…`)
          await interruptibleSleep(attempt * 5000)
          continue
        }
        throw new Error(`B站接口返回 ${json.code}（${json.message || ''}）`)
      } catch (e) {
        lastError = e
        if (state.stopRequested) {
          throw e
        }
        if (attempt >= 4) {
          break
        }
        await interruptibleSleep(2000 * attempt)
      }
    }
    throw lastError || new Error('获取动态详情失败')
  }

  /** 同插件 754 模块：专栏动态（MAJOR_TYPE_ARTICLE）通过文章接口取图 */
  async function getArticleImageUrls(articleId) {
    try {
      const json = await fetchJson(`https://api.bilibili.com/x/article/view?id=${articleId}`)
      if (json.code !== 0 || !json.data) {
        return []
      }
      const data = json.data
      const set = new Set()
      const add = url => {
        if (url && url.includes('/article/') && !url.includes('/face/')) {
          const r = retrieveImageUrl(url)
          if (r) {
            set.add(r.url)
          }
        }
      }
      if (data.type === 3) {
        try {
          const parsed = JSON.parse(data.content)
          ;(parsed.ops || []).forEach(op => {
            const native = op.insert && (op.insert.nativeImage || op.insert['native-image'])
            if (native && native.url) {
              add(native.url)
            }
          })
        } catch (e) {
          /* 忽略解析失败 */
        }
      } else {
        try {
          const doc = new DOMParser().parseFromString(data.content || '', 'text/html')
          doc.querySelectorAll('img').forEach(img => add(img.getAttribute('src')))
        } catch (e) {
          /* 忽略解析失败 */
        }
      }
      if (Array.isArray(data.image_urls)) {
        data.image_urls.forEach(add)
      }
      if (Array.isArray(data.origin_image_urls)) {
        data.origin_image_urls.forEach(add)
      }
      return [...set]
    } catch (e) {
      return []
    }
  }

  /** 是否为转发动态（不论是否带文字/自己有无图，一律不导出被转发的原动态图片） */
  function isForwardDynamic(item) {
    if (!item) {
      return false
    }
    if (item.type === 'DYNAMIC_TYPE_FORWARD') {
      return true
    }
    const major = item.modules && item.modules.module_dynamic && item.modules.module_dynamic.major
    if (major && major.type === 'MAJOR_TYPE_FORWARD') {
      return true
    }
    return !!item.orig
  }

  /** 当前页面识别：动态 / 投稿图文 / 投稿视频 */
  function detectPageMode() {
    const path = location.pathname || ''
    if (/^\/\d+\/upload\/opus(?:\/|$)/.test(path)) {
      return { kind: 'opus', label: '投稿图文' }
    }
    if (/^\/\d+\/upload\/video(?:\/|$)/.test(path)) {
      return { kind: 'video', label: '投稿视频' }
    }
    return { kind: 'dynamic', label: '动态' }
  }

  /** 同插件 p()：按动态 item 提取图片，返回 { urls, authorModule, titleModule, origItem } */
  async function extractDynamic(item) {
    const modules = item.modules || {}
    const authorModule = modules.module_author || {}
    const titleModule = modules.module_title || {}
    const major = modules.module_dynamic && modules.module_dynamic.major
    let urls = getImageUrlsFromMajor(major)
    let usedAuthor = authorModule
    let origItem = null
    if (urls.length === 0 && item.orig) {
      const origUrls = getImageUrlsFromMajor(item.orig.modules && item.orig.modules.module_dynamic && item.orig.modules.module_dynamic.major)
      if (origUrls.length > 0) {
        urls = origUrls
        usedAuthor = (item.orig.modules && item.orig.modules.module_author) || authorModule
        origItem = item.orig
      }
    }
    if (urls.length === 0 && major && major.type === 'MAJOR_TYPE_ARTICLE') {
      const articleId = major.article && major.article.id
      if (articleId) {
        urls = await getArticleImageUrls(articleId)
      }
    }
    return { urls, authorModule: usedAuthor, titleModule, origItem }
  }

  // ---------- 暂停 / 停止 ----------

  async function pauseGate() {
    while (state.paused && !state.stopRequested) {
      await sleep(250)
    }
  }

  async function interruptibleSleep(ms) {
    const end = Date.now() + ms
    while (Date.now() < end && !state.stopRequested) {
      await sleep(Math.min(250, Math.max(0, end - Date.now())))
    }
  }

  // ---------- 导出单条动态 ----------

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }

  async function writeFileToDirectory(directory, filename, blob) {
    const handle = await directory.getFileHandle(filename, { create: true })
    const writable = await handle.createWritable()
    await writable.write(blob)
    await writable.close()
  }

  /**
   * 导出单条动态的图片并打包：命名规则完全按插件
   * - zip 名：[user][ - id]（n 为空时可选段省略）
   * - 图名：[user][ - id] - 1.jpg …
   */
  async function exportOneDynamic(item, info, format, mode, directory) {
    const vars = buildDynamicVariables(item, info)
    const zipBase = applyFeedFormat(format, Object.assign({}, vars, { n: '' })).trim()
    const zipName = `${zipBase || `动态-${item.id_str}`}.zip`

    const entries = new Array(info.urls.length)
    const failedImages = []
    let nextIndex = 0

    const worker = async () => {
      while (!state.stopRequested) {
        await pauseGate()
        if (state.stopRequested) {
          return
        }
        const idx = nextIndex++
        if (idx >= info.urls.length) {
          return
        }
        try {
          const url = info.urls[idx]
          const blob = await fetchBlobWithRetry(url)
          const extInfo = retrieveImageUrl(url)
          const ext = (extInfo && extInfo.extension) || '.jpg'
          let baseName = applyFeedFormat(format, Object.assign({}, vars, { n: String(idx + 1) })).trim()
          if (!baseName) {
            baseName = `${vars.user || '动态'} - ${item.id_str} - ${idx + 1}`
          }
          entries[idx] = {
            name: `${baseName}${ext}`,
            data: new Uint8Array(await blob.arrayBuffer()),
          }
          state.stats.images++
          ui.updateStats()
        } catch (e) {
          if (state.stopRequested) {
            return
          }
          // 单张失败不拖垮整条动态：记录编号和原因，继续下张
          failedImages.push({ n: idx + 1, error: (e && e.message) || String(e) })
        }
      }
    }

    const workerCount = Math.min(3, Math.max(1, info.urls.length))
    await Promise.all(Array.from({ length: workerCount }, () => worker()))
    if (state.stopRequested) {
      throw new Error('已停止')
    }
    const okEntries = entries.filter(Boolean)
    failedImages.sort((a, b) => a.n - b.n)
    if (okEntries.length === 0) {
      const reason = failedImages.map(f => `第 ${f.n} 张 ${f.error}`).join('；')
      throw new Error(`全部图片下载失败（${reason}）`)
    }

    const zipBlob = createZip(okEntries)
    if (mode === 'folder' && directory) {
      await writeFileToDirectory(directory, zipName, zipBlob)
    } else {
      triggerDownload(zipBlob, zipName)
      await sleep(350)
    }
    return { total: info.urls.length, ok: okEntries.length, failedImages }
  }

  // ---------- 主流程 ----------

  /** 重试时优先沿用本次页面会话选过的文件夹；没选过或权限没了就走直接下载 ZIP */
  async function resolveRetryTarget() {
    if (lastDirectory) {
      try {
        let perm = 'granted'
        if (lastDirectory.queryPermission) {
          perm = await lastDirectory.queryPermission({ mode: 'readwrite' })
        }
        if (perm !== 'granted' && lastDirectory.requestPermission) {
          perm = await lastDirectory.requestPermission({ mode: 'readwrite' })
        }
        if (perm === 'granted') {
          return { mode: 'folder', directory: lastDirectory }
        }
      } catch (e) {
        /* 权限不可用时退回下载 */
      }
    }
    return { mode: 'download', directory: null }
  }

  async function runExport(uid, mode, directory, pageKind = 'dynamic') {
    if (state.running) {
      return
    }
    const isOpusMode = pageKind === 'opus'
    const itemNoun = isOpusMode ? '图文' : '动态'
    const format = (ui.formatInput.value.trim() || DEFAULT_FEED_FORMAT)
    const delayMs = Math.max(500, Number(ui.delayInput.value) || 1500)
    const fullScan = !!(ui.fullScanInput && ui.fullScanInput.checked)
    gmSet(KEYS.format, format)
    gmSet(KEYS.delay, String(delayMs))

    const record = loadRecord(uid)
    const failedSet = loadFailed(uid)
    // 已有导出记录且未要求完整扫描时：整页都是已导出/无图就提前结束
    const canEarlyStop = !fullScan && record.size > 0
    state.currentUid = uid
    state.itemNoun = itemNoun
    state.stats = { pages: 0, scanned: 0, noImage: 0, other: 0, skipped: 0, exported: 0, images: 0, failed: 0, partial: 0 }
    state.running = true
    state.paused = false
    state.stopRequested = false
    ui.setRunning(true)
    ui.setStatus('准备导出…')
    ui.updateRecordCount(uid)
    ui.updateFailedCount(uid)
    ui.updateStats()
    ui.log(`开始导出 UID ${uid}（${isOpusMode ? '投稿图文' : '动态'} · ${mode === 'folder' ? '保存到所选文件夹' : '直接下载 ZIP'}），命名格式：${format}`)
    if (canEarlyStop) {
      ui.log(`已过滤已导出：整页${itemNoun}都是此前下载过或无图时会自动提前结束。`)
    } else if (fullScan) {
      ui.log('已勾选完整扫描：本次会翻完所有页。')
    }

    const seenIds = new Set()
    const seenOffsets = new Set()
    let offset = ''
    let interrupted = null
    let earlyStopped = false
    let downloadHintLogged = false

    try {
      while (!state.stopRequested) {
        await pauseGate()
        if (state.stopRequested) {
          break
        }
        ui.setStatus(`正在获取第 ${state.stats.pages + 1} 页${isOpusMode ? '图文' : '动态'}列表…`)
        const data = isOpusMode ? await fetchOpusPage(uid, offset) : await fetchSpacePage(uid, offset)
        state.stats.pages++
        const items = Array.isArray(data.items) ? data.items : []
        let pageHasPending = false

        for (const rawItem of items) {
          if (state.stopRequested) {
            break
          }
          await pauseGate()
          const id = isOpusMode
            ? rawItem.opus_id != null ? String(rawItem.opus_id) : ''
            : rawItem.id_str != null ? String(rawItem.id_str) : ''
          if (!id || seenIds.has(id)) {
            continue
          }
          seenIds.add(id)
          state.stats.scanned++
          if (record.has(id)) {
            state.stats.skipped++
            ui.updateStats()
            continue
          }
          let item = rawItem
          if (isOpusMode) {
            try {
              ui.setStatus(`获取图文 ${id} 详情…`)
              item = await fetchDynamicDetail(id)
            } catch (e) {
              if (state.stopRequested) {
                break
              }
              pageHasPending = true
              state.stats.failed++
              failedSet.add(id)
              saveFailed(uid, failedSet)
              ui.updateFailedCount(uid)
              ui.log(`✗ ${id} 导出失败：${(e && e.message) || e}`)
              ui.updateStats()
              continue
            }
            // 投稿图文页只取 UP 自己发布的图片：转发动态或作者不是该 UP 的跳过，不取 orig 的图
            const detailAuthor = (item.modules && item.modules.module_author) || {}
            const notUp = detailAuthor.mid != null && String(detailAuthor.mid) !== String(uid)
            if (isForwardDynamic(item) || notUp) {
              state.stats.other++
              ui.updateStats()
              continue
            }
          }
          let info
          try {
            info = await extractDynamic(item)
          } catch (e) {
            info = { urls: [] }
          }
          if (!info.urls || info.urls.length === 0) {
            state.stats.noImage++
            ui.updateStats()
            continue
          }
          pageHasPending = true
          const author = (info && info.authorModule) || (item.modules && item.modules.module_author) || {}
          try {
            if (mode !== 'folder' && !downloadHintLogged) {
              downloadHintLogged = true
              ui.log('若浏览器提示“是否允许下载多个文件”，请点允许。')
            }
            ui.setStatus(`导出 ${author.name || ''} - ${id}（${info.urls.length} 张）`)
            const result = await exportOneDynamic(item, info, format, mode, directory)
            state.stats.exported++
            record.add(id)
            saveRecord(uid, record)
            ui.updateRecordCount(uid)
            if (failedSet.delete(id)) {
              saveFailed(uid, failedSet)
              ui.updateFailedCount(uid)
            }
            if (result && result.failedImages && result.failedImages.length > 0) {
              state.stats.partial++
              const detail = result.failedImages.map(f => `第 ${f.n} 张 ${f.error}`).join('；')
              ui.log(`⚠ ${author.name || ''} - ${id}：${result.ok}/${result.total} 张成功，${detail}（已导出其余图片）`)
            } else {
              ui.log(`✓ ${author.name || ''} - ${id}：${info.urls.length} 张`)
            }
          } catch (e) {
            if (state.stopRequested) {
              break
            }
            state.stats.failed++
            failedSet.add(id)
            saveFailed(uid, failedSet)
            ui.updateFailedCount(uid)
            ui.log(`✗ ${id} 导出失败：${(e && e.message) || e}`)
          }
          ui.updateStats()
        }
        ui.updateStats()

        if (canEarlyStop && !pageHasPending) {
          earlyStopped = true
          ui.log(`当前页都是此前已下载过或无图的${itemNoun}，没有新内容，提前结束。`)
          break
        }

        if (!data.has_more) {
          break
        }
        const nextOffset = data.offset
        if (!nextOffset || nextOffset === offset || seenOffsets.has(nextOffset)) {
          break
        }
        seenOffsets.add(nextOffset)
        offset = nextOffset
        const wait = delayMs + Math.floor(Math.random() * 600)
        ui.setStatus(`第 ${state.stats.pages} 页完成，${wait}ms 后继续…`)
        await interruptibleSleep(wait)
      }
    } catch (e) {
      if (!state.stopRequested) {
        interrupted = e
        ui.log(`✗ 导出中断：${(e && e.message) || e}`)
        ui.log('若持续返回 -352：请确认已登录 B 站并刷新页面后重试，或把翻页间隔调大。')
      }
    } finally {
      state.running = false
      state.paused = false
      ui.setRunning(false)
      const s = state.stats
      const noNew = s.exported === 0 && s.failed === 0 && s.partial === 0 && s.skipped > 0
      let summary
      if (noNew) {
        summary = `全部${itemNoun}都已下载过，没有新${itemNoun}需要导出（检查 ${s.pages} 页共 ${s.scanned} 条：已下载过 ${s.skipped} 条、无图 ${s.noImage} 条${s.other ? `、非UP/转发跳过 ${s.other} 条` : ''}${earlyStopped ? '，已提前结束' : ''}）`
      } else {
        const parts = [`共检查 ${s.pages} 页 ${s.scanned} 条${itemNoun}`, `本次导出 ${s.exported} 条 / ${s.images} 张图片`]
        if (s.partial) parts.push(`其中 ${s.partial} 条有图片缺失（已导出其余图片）`)
        if (s.skipped) parts.push(`此前已下载 ${s.skipped} 条`)
        if (s.other) parts.push(`非UP/转发跳过 ${s.other} 条`)
        if (s.noImage) parts.push(`无图 ${s.noImage} 条`)
        if (s.failed) parts.push(`失败 ${s.failed} 条`)
        if (earlyStopped) parts.push('已提前结束')
        summary = parts.join('，')
      }
      if (interrupted) {
        ui.setStatus(`已中断：${(interrupted && interrupted.message) || interrupted}。${summary}`)
      } else if (state.stopRequested) {
        ui.setStatus(`已停止。${summary}`)
      } else {
        ui.setStatus(`完成。${summary}`)
      }
      ui.log(ui.statusEl.textContent)
      ui.updateStats()
      ui.updateFailedCount(uid)
    }
  }

  /** 只导出指定的若干动态（「重试失败」/「重试指定动态」），走 detail 接口，不重新翻列表 */
  async function runRetryIds(uid, ids, label) {
    if (state.running) {
      return
    }
    const uniqueIds = [...new Set(ids.map(s => String(s).trim()).filter(Boolean))]
    if (uniqueIds.length === 0) {
      ui.log('没有可重试的动态。')
      return
    }
    const format = (ui.formatInput.value.trim() || DEFAULT_FEED_FORMAT)
    gmSet(KEYS.format, format)
    const target = await resolveRetryTarget()
    const record = loadRecord(uid)
    const failedSet = loadFailed(uid)
    state.currentUid = uid
    state.itemNoun = '动态'
    state.stats = { pages: 0, scanned: 0, noImage: 0, other: 0, skipped: 0, exported: 0, images: 0, failed: 0, partial: 0 }
    state.running = true
    state.paused = false
    state.stopRequested = false
    ui.setRunning(true)
    ui.setStatus(`准备${label}…`)
    ui.updateRecordCount(uid)
    ui.updateFailedCount(uid)
    ui.updateStats()
    ui.log(`开始${label}：共 ${uniqueIds.length} 条动态（${target.mode === 'folder' ? '写回刚才选的文件夹' : '直接下载 ZIP'}）`)

    let interrupted = null
    try {
      for (const id of uniqueIds) {
        if (state.stopRequested) {
          break
        }
        await pauseGate()
        state.stats.scanned++
        if (record.has(id)) {
          state.stats.skipped++
          if (failedSet.delete(id)) {
            saveFailed(uid, failedSet)
            ui.updateFailedCount(uid)
          }
          ui.updateStats()
          continue
        }
        try {
          ui.setStatus(`获取动态 ${id} 详情…`)
          const item = await fetchDynamicDetail(id)
          let info
          try {
            info = await extractDynamic(item)
          } catch (e) {
            info = { urls: [] }
          }
          if (!info.urls || info.urls.length === 0) {
            state.stats.noImage++
            if (failedSet.delete(id)) {
              saveFailed(uid, failedSet)
              ui.updateFailedCount(uid)
            }
            ui.log(`- ${id}：这条动态没有图片，已移出失败列表`)
            ui.updateStats()
            continue
          }
          const author = (info && info.authorModule) || (item.modules && item.modules.module_author) || {}
          ui.setStatus(`导出 ${author.name || ''} - ${id}（${info.urls.length} 张）`)
          const result = await exportOneDynamic(item, info, format, target.mode, target.directory)
          state.stats.exported++
          record.add(id)
          saveRecord(uid, record)
          ui.updateRecordCount(uid)
          if (failedSet.delete(id)) {
            saveFailed(uid, failedSet)
            ui.updateFailedCount(uid)
          }
          if (result && result.failedImages && result.failedImages.length > 0) {
            state.stats.partial++
            const detail = result.failedImages.map(f => `第 ${f.n} 张 ${f.error}`).join('；')
            ui.log(`⚠ ${author.name || ''} - ${id}：${result.ok}/${result.total} 张成功，${detail}（已导出其余图片）`)
          } else {
            ui.log(`✓ ${author.name || ''} - ${id}：${info.urls.length} 张`)
          }
        } catch (e) {
          if (state.stopRequested) {
            break
          }
          state.stats.failed++
          failedSet.add(id)
          saveFailed(uid, failedSet)
          ui.updateFailedCount(uid)
          ui.log(`✗ ${id} 导出失败：${(e && e.message) || e}`)
        }
        ui.updateStats()
        await interruptibleSleep(400 + Math.floor(Math.random() * 400))
      }
    } catch (e) {
      if (!state.stopRequested) {
        interrupted = e
        ui.log(`✗ 重试中断：${(e && e.message) || e}`)
      }
    } finally {
      state.running = false
      state.paused = false
      ui.setRunning(false)
      const s = state.stats
      const parts = [`重试 ${s.scanned} 条动态`, `导出 ${s.exported} 条 / ${s.images} 张图片`]
      if (s.partial) parts.push(`其中 ${s.partial} 条有图片缺失（已导出其余图片）`)
      if (s.skipped) parts.push(`已在导出记录中，跳过 ${s.skipped} 条`)
      if (s.other) parts.push(`非UP/转发跳过 ${s.other} 条`)
      if (s.noImage) parts.push(`无图 ${s.noImage} 条`)
      if (s.failed) parts.push(`仍失败 ${s.failed} 条`)
      const summary = parts.join('，')
      if (interrupted) {
        ui.setStatus(`已中断：${(interrupted && interrupted.message) || interrupted}。${summary}`)
      } else if (state.stopRequested) {
        ui.setStatus(`已停止。${summary}`)
      } else {
        ui.setStatus(`完成。${summary}`)
      }
      ui.log(ui.statusEl.textContent)
      ui.updateStats()
      ui.updateFailedCount(uid)
    }
  }

  // ---------- 界面 ----------

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; }
    .wrap { position: fixed; right: 16px; bottom: 110px; z-index: 2147483647; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
    .launcher { border: 0; border-radius: 8px; padding: 8px 12px; background: #fb7299; color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    .launcher:hover { background: #fc8bab; }
    .panel { width: 372px; max-width: calc(100vw - 24px); max-height: 82vh; overflow: auto; background: #fff; color: #222; border-radius: 10px; box-shadow: 0 8px 30px rgba(0,0,0,.3); border: 1px solid #e5e5e5; }
    .panel[hidden] { display: none; }
    .titlebar { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; background: #fb7299; color: #fff; border-radius: 9px 9px 0 0; font-size: 14px; font-weight: 600; position: sticky; top: 0; z-index: 2; }
    .titlebar button { border: 0; background: transparent; color: #fff; font-size: 18px; line-height: 1; cursor: pointer; padding: 0 4px; }
    .content { padding: 10px 12px 12px; font-size: 12px; }
    .row { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
    .row label { flex: 0 0 auto; width: 96px; color: #444; }
    .row label.wide { width: auto; }
    .row input { flex: 1 1 auto; min-width: 0; border: 1px solid #ccc; border-radius: 6px; padding: 5px 7px; font-size: 12px; background: #fff; color: #222; }
    .row input:focus { outline: none; border-color: #fb7299; }
    .row input:disabled { background: #f3f3f3; color: #888; }
    .row input[type="checkbox"] { flex: 0 0 auto; width: 15px; height: 15px; margin: 0; }
    .row label.check { flex: 1 1 auto; width: auto; color: #555; display: flex; align-items: center; gap: 5px; cursor: pointer; }
    .row button, .mini { flex: 0 0 auto; border: 1px solid #d0d0d0; background: #fff; color: #333; border-radius: 6px; padding: 5px 10px; font-size: 12px; cursor: pointer; }
    .row button:hover:not(:disabled), .mini:hover:not(:disabled) { border-color: #fb7299; color: #fb7299; }
    .row button:disabled, .mini:disabled { opacity: .5; cursor: not-allowed; }
    details.vars { margin: 0 0 8px; border: 1px dashed #ddd; border-radius: 6px; padding: 4px 8px; background: #fafafa; }
    details.vars summary { cursor: pointer; color: #666; }
    .vars-body { margin-top: 6px; line-height: 1.7; color: #555; word-break: break-all; }
    .vars-body code { background: #eef1f5; border-radius: 3px; padding: 0 3px; font-family: Consolas, monospace; font-size: 11px; color: #333; }
    .buttons { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
    .buttons button { border: 1px solid #d0d0d0; background: #fff; color: #333; border-radius: 6px; padding: 5px 10px; font-size: 12px; cursor: pointer; }
    .buttons button:hover:not(:disabled) { border-color: #fb7299; color: #fb7299; }
    .buttons button.primary { background: #fb7299; border-color: #fb7299; color: #fff; }
    .buttons button.primary:hover:not(:disabled) { background: #fc8bab; color: #fff; }
    .buttons button:disabled { opacity: .5; cursor: not-allowed; }
    .status { color: #333; font-size: 12px; line-height: 1.5; word-break: break-all; min-height: 18px; margin-bottom: 6px; }
    .bar { height: 4px; background: #f0f0f0; border-radius: 2px; overflow: hidden; margin-bottom: 6px; }
    .bar-fill { height: 100%; width: 0; background: #fb7299; transition: width .2s; }
    .bar-fill.active { width: 100%; background-image: linear-gradient(45deg, rgba(255,255,255,.35) 25%, transparent 25%, transparent 50%, rgba(255,255,255,.35) 50%, rgba(255,255,255,.35) 75%, transparent 75%, transparent); background-size: 18px 18px; animation: bzmove 1s linear infinite; }
    @keyframes bzmove { from { background-position: 0 0; } to { background-position: 18px 0; } }
    .stats { color: #666; font-size: 11px; line-height: 1.6; margin-bottom: 6px; word-break: break-all; }
    .log { height: 108px; overflow: auto; background: #1e1e1e; color: #d8d8d8; border-radius: 6px; padding: 6px 7px; font-family: Consolas, "Courier New", monospace; font-size: 11px; line-height: 1.55; white-space: pre-wrap; word-break: break-all; margin-bottom: 8px; }
    .recordRow { color: #555; font-size: 11px; display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
    .recordRow button { border: 1px solid #d0d0d0; background: #fff; color: #555; border-radius: 5px; padding: 2px 7px; font-size: 11px; cursor: pointer; }
    .pageMode { color: #8a8a8a; font-size: 11px; line-height: 1.5; margin: -2px 0 8px; }
    .foot { color: #999; font-size: 11px; line-height: 1.6; }
  `

  const ui = (() => {
    let host = null
    let root = null
    let els = null

    function ensure() {
      if (host) {
        return
      }
      host = document.createElement('div')
      host.id = 'bz-dyn-export-host'
      document.documentElement.appendChild(host)
      root = host.attachShadow({ mode: 'open' })
      root.innerHTML = `
        <style>${CSS}</style>
        <div class="wrap">
          <div class="panel" id="panel" hidden>
            <div class="titlebar">
              <span>动态图片批量导出</span>
              <button id="closeBtn" title="收起">×</button>
            </div>
            <div class="content">
              <div class="row">
                <label for="uid">UP 主 UID</label>
                <input id="uid" type="text" inputmode="numeric" placeholder="如 2095498218">
              </div>
              <div id="pageMode" class="pageMode"></div>
              <div class="row">
                <label for="format" title="同 Bilibili-Evolved「图片批量导出」组件的动态图片命名格式">命名格式</label>
                <input id="format" type="text" spellcheck="false">
              </div>
              <details class="vars">
                <summary>可用变量（同插件）</summary>
                <div class="vars-body">
                  <code>n</code> 第 n 张图 · <code>id</code> 动态 ID · <code>title</code> 标题 · <code>user</code> 用户名 · <code>userID</code> 用户 ID<br>
                  <code>publishYear</code> / <code>publishMonth</code> / <code>publishDay</code> / <code>publishHour</code> / <code>publishMinute</code> / <code>publishSecond</code> / <code>publishMillisecond</code> 发布时间<br>
                  <code>originalID</code> / <code>originalUser</code> / <code>originalUserID</code> / <code>originalPublishYear</code> … 转发时原动态信息<br>
                  方括号内为可选段，值为空时整段省略（如 <code>[ - n]</code>）；Windows 非法字符按插件规则替换为空格；每张图取原图并沿用原扩展名。
                </div>
              </details>
              <div class="row">
                <label for="delay">翻页间隔(ms)</label>
                <input id="delay" type="number" min="500" step="100">
              </div>
              <div class="row">
                <label for="fullScan" title="不勾选：遇到整页都是已导出或无图动态就提前结束；勾选：每次完整扫完所有页">完整扫描</label>
                <label class="check"><input id="fullScan" type="checkbox"> 每次都扫完所有页（不提前结束）</label>
              </div>
              <div class="row">
                <label for="singleId" title="填动态 ID，多个用逗号分隔；只导出这些动态，不重新翻列表">重试指定动态</label>
                <input id="singleId" type="text" spellcheck="false" placeholder="动态 ID，多个用逗号分隔">
                <button id="singleIdBtn">只导出</button>
              </div>
              <div class="buttons">
                <button id="startFolder" class="primary">选择文件夹并导出</button>
                <button id="startDownload" class="primary">直接下载 ZIP</button>
                <button id="retryFailed" class="mini">重试失败 (0)</button>
                <button id="pauseBtn" hidden>暂停</button>
                <button id="stopBtn" hidden>停止</button>
              </div>
              <div id="status" class="status">就绪</div>
              <div class="bar"><div id="barFill" class="bar-fill"></div></div>
              <div id="stats" class="stats"></div>
              <div id="log" class="log"></div>
              <div class="recordRow">
                已导出记录：<span id="recordCount">0</span> 条
                <button id="clearRecord">清空记录</button>
              </div>
              <div class="foot">每条动态图片按插件规则打包成一个 zip；选择文件夹可直接写入（Chrome），避免浏览器批量下载提示。</div>
            </div>
          </div>
          <button class="launcher" id="launcher">动态图片批量导出</button>
        </div>
      `
      els = {
        panel: root.getElementById('panel'),
        launcher: root.getElementById('launcher'),
        closeBtn: root.getElementById('closeBtn'),
        uid: root.getElementById('uid'),
        pageMode: root.getElementById('pageMode'),
        format: root.getElementById('format'),
        delay: root.getElementById('delay'),
        fullScan: root.getElementById('fullScan'),
        singleId: root.getElementById('singleId'),
        singleIdBtn: root.getElementById('singleIdBtn'),
        retryFailed: root.getElementById('retryFailed'),
        startFolder: root.getElementById('startFolder'),
        startDownload: root.getElementById('startDownload'),
        pauseBtn: root.getElementById('pauseBtn'),
        stopBtn: root.getElementById('stopBtn'),
        status: root.getElementById('status'),
        barFill: root.getElementById('barFill'),
        stats: root.getElementById('stats'),
        log: root.getElementById('log'),
        recordCount: root.getElementById('recordCount'),
        clearRecord: root.getElementById('clearRecord'),
      }

      els.format.value = gmGet(KEYS.format, DEFAULT_FEED_FORMAT)
      els.delay.value = gmGet(KEYS.delay, '1500')
      syncUidFromLocation()
      updateFailedCount(els.uid.value.trim())
      updatePageMode()

      if (typeof pageWindow.showDirectoryPicker !== 'function') {
        els.startFolder.disabled = true
        els.startFolder.title = '当前浏览器不支持 File System Access API，请用「直接下载 ZIP」'
      }

      els.launcher.addEventListener('click', () => {
        syncUidFromLocation()
        updatePageMode()
        els.panel.hidden = !els.panel.hidden
        if (!els.panel.hidden) {
          updateRecordCount(els.uid.value.trim())
          updateFailedCount(els.uid.value.trim())
        }
      })
      els.closeBtn.addEventListener('click', () => {
        els.panel.hidden = true
      })

      els.startDownload.addEventListener('click', () => {
        const uid = validateUid()
        if (!uid) {
          return
        }
        const pm = detectPageMode()
        updatePageMode()
        if (pm.kind === 'video') {
          log('当前是投稿视频页，暂不处理视频；请切换到「动态」或「投稿 → 图文」页面再导出。')
          setStatus('当前页面暂不支持：投稿视频')
          return
        }
        runExport(uid, 'download', null, pm.kind)
      })

      els.retryFailed.addEventListener('click', () => {
        const uid = validateUid()
        if (!uid) {
          return
        }
        const ids = [...loadFailed(uid)]
        if (ids.length === 0) {
          log('没有待重试的失败动态。')
          return
        }
        runRetryIds(uid, ids, '重试失败项')
      })

      els.singleIdBtn.addEventListener('click', () => {
        const uid = validateUid()
        if (!uid) {
          return
        }
        const raw = els.singleId.value.trim()
        if (!raw) {
          log('请先填写动态 ID（多个用逗号分隔）。')
          return
        }
        const ids = raw.split(/[\s,，;；]+/).filter(Boolean)
        if (!ids.every(s => /^\d+$/.test(s))) {
          log('动态 ID 应为纯数字，多个用逗号分隔。')
          return
        }
        runRetryIds(uid, ids, '导出指定动态')
      })

      els.startFolder.addEventListener('click', async () => {
        const uid = validateUid()
        if (!uid) {
          return
        }
        const pm = detectPageMode()
        updatePageMode()
        if (pm.kind === 'video') {
          log('当前是投稿视频页，暂不处理视频；请切换到「动态」或「投稿 → 图文」页面再导出。')
          setStatus('当前页面暂不支持：投稿视频')
          return
        }
        if (typeof pageWindow.showDirectoryPicker !== 'function') {
          log('当前浏览器不支持选择文件夹，请改用「直接下载 ZIP」。')
          return
        }
        try {
          const directory = await pageWindow.showDirectoryPicker({ mode: 'readwrite' })
          if (directory && directory.requestPermission) {
            let permission = 'granted'
            if (directory.queryPermission) {
              permission = await directory.queryPermission({ mode: 'readwrite' })
            }
            if (permission !== 'granted') {
              permission = await directory.requestPermission({ mode: 'readwrite' })
            }
            if (permission !== 'granted') {
              log('未获得文件夹写入权限，已取消。')
              return
            }
          }
          lastDirectory = directory
          runExport(uid, 'folder', directory, pm.kind)
        } catch (e) {
          if (e && e.name === 'AbortError') {
            return
          }
          log(`选择文件夹失败：${(e && e.message) || e}`)
        }
      })

      els.pauseBtn.addEventListener('click', () => {
        state.paused = !state.paused
        els.pauseBtn.textContent = state.paused ? '继续' : '暂停'
        setStatus(state.paused ? '已暂停' : '继续导出…')
      })

      els.stopBtn.addEventListener('click', () => {
        state.stopRequested = true
        state.paused = false
        els.pauseBtn.textContent = '暂停'
        setStatus('正在停止…')
      })

      els.clearRecord.addEventListener('click', () => {
        const uid = els.uid.value.trim()
        if (!/^\d+$/.test(uid)) {
          log('请先填写正确的 UID。')
          return
        }
        if (!window.confirm(`确定清空 UID ${uid} 的已导出记录和失败清单？`)) {
          return
        }
        saveRecord(uid, new Set())
        saveFailed(uid, new Set())
        updateRecordCount(uid)
        updateFailedCount(uid)
        log(`已清空 UID ${uid} 的导出记录和失败清单。`)
      })

      els.uid.addEventListener('change', () => {
        const uid = els.uid.value.trim()
        updateRecordCount(uid)
        updateFailedCount(uid)
      })
    }

    function updatePageMode() {
      if (!els || !els.pageMode) {
        return
      }
      const pm = detectPageMode()
      if (pm.kind === 'opus') {
        els.pageMode.textContent = '当前页面：投稿 → 图文（只导出 UP 自己发布的图文图片）'
      } else if (pm.kind === 'video') {
        els.pageMode.textContent = '当前页面：投稿 → 视频（暂不处理，请切到「动态」或「投稿 → 图文」页）'
      } else {
        els.pageMode.textContent = '当前页面：动态（导出动态里的图片，包含转发内容）'
      }
    }

    function syncUidFromLocation() {
      if (!els) {
        return
      }
      const m = location.pathname.match(/^\/(\d+)/)
      if (m) {
        const current = els.uid.value.trim()
        // 用户手动填了别的 UID 就不覆盖；只在为空或与地址栏旧值不同时同步
        if (!current || location.pathname.includes(`/${current}`)) {
          els.uid.value = m[1]
        }
      }
    }

    function validateUid() {
      const uid = els.uid.value.trim()
      if (!/^\d+$/.test(uid)) {
        log('请填写正确的 UP 主 UID（纯数字）。')
        setStatus('UID 无效')
        return ''
      }
      return uid
    }

    function setStatus(text) {
      if (!els) {
        return
      }
      els.status.textContent = text
    }

    function log(text) {
      if (!els) {
        return
      }
      const line = document.createElement('div')
      const now = new Date()
      const pad = n => String(n).padStart(2, '0')
      line.textContent = `[${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}] ${text}`
      els.log.appendChild(line)
      while (els.log.childElementCount > 200) {
        els.log.removeChild(els.log.firstElementChild)
      }
      els.log.scrollTop = els.log.scrollHeight
    }

    function setRunning(running) {
      if (!els) {
        return
      }
      els.startFolder.disabled = running || typeof pageWindow.showDirectoryPicker !== 'function'
      els.startDownload.disabled = running
      els.retryFailed.disabled = running || loadFailed(els.uid.value.trim()).size === 0
      els.singleId.disabled = running
      els.singleIdBtn.disabled = running
      els.fullScan.disabled = running
      els.uid.disabled = running
      els.format.disabled = running
      els.delay.disabled = running
      els.pauseBtn.hidden = !running
      els.stopBtn.hidden = !running
      els.pauseBtn.textContent = '暂停'
      els.barFill.classList.toggle('active', running)
      if (running) {
        els.panel.hidden = false
      }
    }

    function updateStats() {
      if (!els) {
        return
      }
      const s = state.stats
      const noun = state.itemNoun || '动态'
      const allDone = s.pages > 0 && s.exported === 0 && s.failed === 0 && s.partial === 0 && s.skipped > 0
      if (allDone) {
        els.stats.textContent =
          `已检查 ${s.scanned} 条${noun}（${s.pages} 页）｜全部${noun}都已下载过，本次没有新导出（已下载过 ${s.skipped} 条、无图 ${s.noImage} 条${s.other ? `、非UP/转发跳过 ${s.other} 条` : ''}）`
        return
      }
      els.stats.textContent =
        `已检查 ${s.scanned} 条${noun}（${s.pages} 页）｜本次导出 ${s.exported} 条 / ${s.images} 张图片` +
        `｜无图 ${s.noImage} 条${s.other ? `｜非UP/转发跳过 ${s.other} 条` : ''}｜此前已下载 ${s.skipped} 条` +
        (s.partial ? `｜部分缺图 ${s.partial} 条` : '') +
        (s.failed ? `｜失败 ${s.failed} 条` : '')
    }

    function updateRecordCount(uid) {
      if (!els) {
        return
      }
      if (!/^\d+$/.test(uid || '')) {
        els.recordCount.textContent = '0'
        return
      }
      els.recordCount.textContent = String(loadRecord(uid).size)
    }

    function updateFailedCount(uid) {
      if (!els || !els.retryFailed) {
        return
      }
      const n = /^\d+$/.test(uid || '') ? loadFailed(uid).size : 0
      els.retryFailed.textContent = `重试失败 (${n})`
      els.retryFailed.disabled = state.running || n === 0
    }

    return {
      ensure,
      get formatInput() { return els.format },
      get delayInput() { return els.delay },
      get fullScanInput() { return els.fullScan },
      get statusEl() { return els.status },
      setStatus,
      log,
      setRunning,
      updateStats,
      updateRecordCount,
      updateFailedCount,
    }
  })()

  // 启动
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ui.ensure, { once: true })
  } else {
    ui.ensure()
  }
})()