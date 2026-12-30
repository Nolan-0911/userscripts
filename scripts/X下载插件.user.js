// ==UserScript==
// @name         Twitter/X Media Downloader (Custom)
// @name:ja      Twitter/X メディアダウンローダー（個人版）
// @name:zh-CN   Twitter/X 媒体下载器（个人版）
// @name:zh-TW   Twitter/X 媒體下載器（個人版）
// @description        One-click download of images/videos from Twitter/X, with custom filenames and history. Custom build, independent from upstream updates.
// @description:ja     Twitter/Xの画像や動画をワンクリックでダウンロード。カスタムファイル名や履歴に対応。独立したカスタム版。
// @description:zh-CN  一键下载 Twitter/X 图片和视频，支持自定义文件名和下载历史记录。个人独立版，不跟随上游自动更新。
// @description:zh-TW  一鍵下載 Twitter/X 圖片和影片，支援自訂檔名與下載歷史紀錄。個人獨立版，不跟隨上游自動更新。
// @author      ShanksSU
// @namespace    https://github.com/ShanksSU/twitter-media-downloader-custom
// @version     0.8.49
// @updateURL   https://raw.githubusercontent.com/Nolan-0911/userscripts/main/scripts/X%E4%B8%8B%E8%BD%BD%E6%8F%92%E4%BB%B6.user.js
// @downloadURL https://raw.githubusercontent.com/Nolan-0911/userscripts/main/scripts/X%E4%B8%8B%E8%BD%BD%E6%8F%92%E4%BB%B6.user.js
// @match       https://twitter.com/*
// @match       https://x.com/*
// @noframes
// @icon        https://www.google.com/s2/favicons?sz=64&domain=x.com
// @grant       GM_registerMenuCommand
// @grant       GM_unregisterMenuCommand
// @grant       GM_setValue
// @grant       GM_getValue
// @grant       GM_download
// @grant       GM_addStyle
// @grant       GM_addValueChangeListener
// @grant       GM_xmlhttpRequest
// @connect     pbs.twimg.com
// @connect     video.twimg.com
// @connect     cdn.syndication.twimg.com
// @license     MIT
// 定制版：@downloadURL / @updateURL 指向 Nolan-0911/userscripts 自建仓库，避免被上游 Greasyfork 版本自动覆盖。
// ==/UserScript==

class Config {
    static AUTH_TOKEN = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
    static defaultFilename = 'twitter_{user-name}(@{user-id})_{date-time}-{status-id}';
    static indexWidths = [2, 3, 4, 5, 6, 7, 8];
    static defaultIndexPadding = { enabled: false, width: 3 };
    static photoMime = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg' };
    static defaultFilenameMaxLength = 200;
    // Whole-panel zoom steps; 100 keeps the tuned defaults.
    static uiScales = [80, 90, 100, 110, 120];
    static defaultPhotoColumns = 4;
    static photoColumnsMin = 1;
    static languageOrder = ['en', 'ja', 'zh', 'zh-Hant'];
    static language = {
        hide_history_button: ['Hide Download Log Button', 'ダウンロード履歴ボタンを非表示', '隐藏下载记录按钮', '隱藏下載紀錄按鈕'],
        show_history_button: ['Show Download Log Button', 'ダウンロード履歴ボタンを表示', '显示下载记录按钮', '顯示下載紀錄按鈕'],
        download: ['Download', 'ダウンロード', '下载', '下載'],
        completed: ['Download Completed', 'ダウンロード完了', '下载完成', '下載完成'],
        settings: ['Settings', '設定', '设置', '設置'],
        history: ['Download Log', 'ダウンロード履歴', '下载记录', '下載紀錄'],
        empty: ['No history yet.', '履歴はありません。', '暂无记录。', '暫無紀錄。'],
        prev_page: ['Prev', '前へ', '上一页', '上一頁'],
        next_page: ['Next', '次へ', '下一页', '下一頁'],
        page_info: ['Page {a} / {b}', '{a} / {b} ページ', '第 {a} / {b} 页', '第 {a} / {b} 頁'],
        go_page: ['Go', '移動', '跳转', '跳轉'],
        loading_details: ['Loading details for this page...', 'このページの情報を取得中...', '正在补全本页信息，请稍候...', '正在補全本頁資訊，請稍候...'],
        unavailable: ['Tweet no longer available', 'ツイートは取得できません', '原推文已不可用', '原推文已不可用'],
        rate_paused: ['Lookup limit reached, resumes in about {m} min', '上限に達しました。約 {m} 分後に再開します', '已达到查询上限，约 {m} 分钟后继续', '已達到查詢上限，約 {m} 分鐘後繼續'],
        unknown_date: ['Unknown Date', '日付不明', '未知时间', '未知時間'],
        saved: ['Saved', '保存しました', '已保存', '已保存'],
        copied: ['Copied', 'コピーしました', '已复制', '已複製'],
        all_saved: ['Already saved', '保存済み', '已下载过', '已下載過'],
        dedupe_media: ['Skip files already saved', '保存済みファイルをスキップ', '按文件去重，已下载的跳过', '按檔案去重，已下載的跳過'],
        concurrency: ['Max concurrent downloads', '最大同時ダウンロード数', '最大并发下载数', '最大並行下載數'],
        downloading: ['Downloading {n}', 'ダウンロード中 {n}', '下载中 {n}', '下載中 {n}'],
        queued: ['{n} queued', '{n} 待機', '{n} 排队中', '{n} 排隊中'],
        failed_count: ['{n} failed', '失敗 {n}', '失败 {n}', '失敗 {n}'],
        retry: ['Retry', '再試行', '重试', '重試'],
        retry_all: ['Retry all', 'すべて再試行', '全部重试', '全部重試'],
        dismiss: ['Dismiss', '閉じる', '清空', '清空'],
        filename_too_long: ['File name may be truncated by the browser', 'ファイル名が切り詰められる可能性があります', '文件名过长，可能被浏览器截断', '檔名過長，可能被瀏覽器截斷'],
        auto_limit: ['Repeated failures: downloads limited to one at a time', '連続失敗のため同時実行を 1 に制限', '连续失败，已降为单线程下载', '連續失敗，已降為單線程下載'],
        filename_max_length: ['File name length warning threshold', 'ファイル名長さ警告のしきい値', '文件名长度警告阈值', '檔名長度警告閾值'],
        show_sensitive: ['Auto reveal sensitive media', 'センシティブな内容を自動表示', '自动展开敏感内容', '自動展開敏感內容'],
        ui_scale: ['Panel zoom', 'パネルの拡大率', '界面缩放', '介面縮放'],
        thumb_mode: ['Thumbnails', 'サムネイル', '缩略图', '縮圖'],
        thumb_auto: ['Load all', 'すべて読み込む', '全部自动加载', '全部自動載入'],
        thumb_recent: ['Newest 10,000 only', '最新 1 万件のみ', '仅最新 1 万条', '僅最新 1 萬條'],
        thumb_off: ['Load on click', 'クリックで読み込む', '仅点击加载', '僅點擊載入'],
        thumb_load: ['Show', '表示', '显示', '顯示'],
        thumb_load_hint: ['Click to load this thumbnail', 'クリックでサムネイルを読み込みます', '点击加载这张缩略图', '點擊載入這張縮圖'],
        badge_bg: ['Download badge background', 'ダウンロードバッジ背景', '下载角标背景', '下載角標背景'],
        badge_bg_transparent: ['Transparent', '透明', '透明', '透明'],
        badge_bg_white: ['Light gray translucent', 'ライトグレー半透明', '浅灰半透明', '淺灰半透明'],
        search_history: ['Search Tweet ID / user / type', 'ツイートID / ユーザー / 種類で検索', '搜索 Tweet ID / 用户名 / 类型', '搜尋推文 ID / 使用者 / 類型'],
        search_matches: ['{n} matched', '{n} 件一致', '匹配 {n} 条', '符合 {n} 筆'],
        no_match: ['No matching record', '一致する履歴はありません', '没有匹配的记录', '沒有符合的紀錄'],
        backfill_page: ['Backfill this page', 'このページを補完', '补全本页', '補全本頁'],
        backfill_stop: ['Stop', '停止', '停止', '停止'],
        backlog_status: ['{n} left to backfill', '残り {n} 件を補完', '待补全 {n} 条', '待補全 {n} 筆'],
        backlog_queued: ['{n} added to the backfill queue', '{n} 件を追加しました', '已加入补全队列 {n} 条', '已加入補全佇列 {n} 筆'],
        backfill_empty: ['Nothing to backfill on this page', 'このページに補完対象はありません', '这一页没有需要补全的记录', '這一頁沒有需要補全的紀錄'],
        backfill_page_hint: ['Queues the incomplete rows on this page; closing the panel or reloading continues where it stopped', '未取得の行を順番に取得します（再読み込み後も継続）', '把这一页缺少信息的行排进队列后台补全，关掉面板或刷新后会接着跑', '把這一頁缺少資訊的列排進佇列後台補全，關掉面板或重新整理後會接著跑'],
        batch_title: ['Collect this media tab', 'このメディアタブを収集', '媒体页批量抓取', '媒體頁批次抓取'],
        batch_auto: ['Auto scroll', '自動スクロール', '自动滚动', '自動捲動'],
        batch_manual: ['Manual scroll', '手動スクロール', '手动滚动', '手動捲動'],
        batch_stop: ['Stop', '停止', '停止', '停止'],
        batch_reset: ['Reset', 'リセット', '清零', '歸零'],
        batch_collected: ['found {n}', '{n} 件検出', '已发现 {n} 条', '已發現 {n} 筆'],
        batch_queued: ['{n} queued', '{n} 追加', '入队 {n} 条', '入隊 {n} 筆'],
        batch_skipped: ['{n} skipped', '{n} スキップ', '跳过 {n} 条', '跳過 {n} 筆'],
        batch_saved: ['{n} already saved', '保存済み {n} 件', '已保存 {n} 条', '已儲存 {n} 筆'],
        batch_pending: ['{n} left to download', '残り {n} 件', '待下载 {n} 条', '待下載 {n} 筆'],
        batch_show: ['Open the batch panel', 'バッチパネルを開く', '打开批量抓取面板', '開啟批次抓取面板'],
        batch_waiting: ['Queued', '待機中', '排队中', '排隊中'],
        batch_hide: ['Collapse the batch panel', 'パネルを折りたたむ', '收起面板', '收合面板'],
        batch_cap: ['Cap per run', '1回の上限', '单次上限', '單次上限'],
        batch_cap_reached: ['Reached the cap of {n}, stopped', '上限 {n} 件に達しました', '达到单次上限 {n} 条，已停止', '達到單次上限 {n} 筆，已停止'],
        batch_end: ['No new media found, stopped', '新しいメディアは見つかりません', '没有更多媒体了，已停止', '沒有更多媒體了，已停止'],
        batch_manual_hint: ['Scroll the page yourself; everything that comes into view is queued', '自分でスクロールしてください（表示された分を順次追加）', '由你自己滚动，出现一条就入队一条', '由你自己捲動，出現一筆就入隊一筆'],
        quick_select: ['Quick select', 'クイック選択', '快捷选择', '快捷選取'],
        quick_select_exit: ['Exit quick select', 'クイック選択を終了', '退出快捷选择', '退出快捷選取'],
        quick_exit: ['Exit', '終了', '退出', '退出'],
        quick_selected: ['{n} selected', '{n} 件選択', '已选 {n} 项', '已選 {n} 項'],
        quick_download: ['Download selected', '選択をダウンロード', '下载所选', '下載所選'],
        quick_clear: ['Clear', 'クリア', '清空', '清空'],
        quick_all: ['Select all', 'すべて選択', '全选', '全選'],
        quick_all_added: ['All displayed selected (+{n})', '表示中をすべて選択（+{n}）', '已全选当前显示（新增 {n} 项）', '已全選目前顯示（新增 {n} 項）'],
        quick_none: ['No selectable media on this page', '選択できる作品がありません', '当前没有可选的媒体', '目前沒有可選的媒體'],
        quick_hint_on: ['Quick select on: click a tile to toggle, hold and drag to box-select · Alt+S to exit', 'クイック選択を開始：クリックで選択切替、ドラッグで範囲選択 · Alt+S で終了', '快捷选择已开启：点图勾选/取消，按住拖动可框选 · Alt+S 退出', '快捷選擇已開啟：點圖勾選/取消，按住拖曳可框選 · Alt+S 退出'],
        quick_hint_off: ['Quick select off', 'クイック選択を終了しました', '快捷选择已关闭', '快捷選擇已關閉'],
        quick_only_media: ['Quick select works on a user media / photos page', 'クイック選択はユーザーのメディア／写真ページでのみ使えます', '快捷选择只在用户的媒体 / 照片页可用', '快捷選擇只在使用者的媒體 / 照片頁可用'],
        quick_box_toggled: ['Box select: toggled {n} items', '範囲選択：{n} 件の選択を切替', '框选：已切换 {n} 项的选择', '框選：已切換 {n} 項的選擇'],
        quick_downloading: ['Downloading selected: {d}/{t}', '選択をダウンロード中：{d}/{t}', '正在下载所选：{d}/{t}', '正在下載所選：{d}/{t}'],
        quick_done: ['Selected: {q} queued · {s} already saved · {k} skipped · {f} failed', '選択：{q} 追加 · {s} 保存済み · {k} スキップ · {f} 失敗', '所选下载：入队 {q} 条 · 已保存 {s} 条 · 跳过 {k} 条 · 失败 {f} 条', '所選下載：入隊 {q} 筆 · 已儲存 {s} 筆 · 跳過 {k} 筆 · 失敗 {f} 筆'],
        quick_stopped: ['Stopped downloading selected', '選択のダウンロードを停止しました', '已停止下载所选', '已停止下載所選'],
        dialog: {
            title: ['Download Settings', 'ダウンロード設定', '下载设置', '下載設置'],
            section_media: ['Media format', 'メディア', '媒体格式', '媒體格式'],
            section_behavior: ['Download behaviour', 'ダウンロード', '下载行为', '下載行為'],
            section_misc: ['More options', 'その他', '其他选项', '其他選項'],
            section_photo: ['Photo page enhancement', '写真ページ強化', '照片页增强', '照片頁增強'],
            photo_original: ['Show original aspect ratio', '元の縦横比で表示', '原比例显示', '原比例顯示'],
            photo_columns: ['Images per row', '1行あたりの画像数', '每行图片数量', '每行圖片數量'],
            section_fullwidth: ['Full-width display', '全幅表示', '全宽显示', '全寬顯示'],
            fullwidth_content: ['Full-width main column (keep right sidebar)', 'タイムラインを全幅表示（右サイドバーを維持）', '全宽的时间线内容（保留右侧栏和搜索）', '全寬的時間線內容（保留右側欄和搜尋）'],
            fullwidth_media: ['Full-width media & cards', 'メディアとカードも全幅表示', '全宽的媒体和卡片', '全寬的媒體和卡片'],
            index_padding: ['Pad index with zeros', '連番をゼロ埋め', '序号补零', '序號補零'],
            index_width: ['Minimum digits', '最小桁数', '最少位数', '最少位數'],
            gif_format: ['GIF format', 'GIF形式', 'GIF格式', 'GIF格式'],
            photo_format: ['Photo format', '画像形式', '图片格式', '圖片格式'],
            original_format: ['Original format', '元の形式', '原始格式', '原始格式'],
            save: ['Save', '保存', '保存', '保存'],
            merge_photos: ['Merge equal-height photos', '同じ高さの画像を結合', '合并等高图片', '合併等高圖片'],
            save_history: ['Remember download history', 'ダウンロード履歴を保存する', '保存下载记录', '保存下載記錄'],
            auto_bookmark: ['Auto Bookmark on Download', 'ダウンロード時に自動ブックマーク', '下载时自动加入书签', '下載時自動加入書籤'],
            download_subfolder: ['Download to a subfolder of the download directory (Beta)', 'ダウンロード先のサブフォルダーに保存 (Beta)', '下载至根目录下子文件夹 (Beta)', '下載至根目錄下子資料夾 (Beta)'],
            enable_shortcut: ['Enable Keyboard Shortcut', 'キーボードショートカットを有効にする', '启用快捷键', '啟用快捷鍵'],
            clear_history: ['Clear All History', '履歴をクリア', '(清除)', '(清除)'],
            clear_confirm: ['Clear all download history?', 'ダウンロード履歴を削除する？', '确认要清除下载记录？', '確認要清除下載記錄？'],
            pattern: ['File Name Pattern', 'ファイル名パターン', '文件名格式', '文件名規則'],
            preview: ['Preview:', 'プレビュー:', '预览:', '預覽:'],
            empty_pattern: ['Pattern cannot be empty.', 'パターンは空にできません。', '文件名格式不能为空。', '文件名規則不能為空。'],
            reset: ['(Reset)', '(リセット)', '(重置)', '(重置)'],
            custom_mode: ['(Custom Mode)', '(カスタム)', '(自订模式)', '(自訂模式)'],
            tag_mode: ['(Tag Mode)', '(タグモード)', '(标签模式)', '(標籤模式)'],
            shortcut: ['Keyboard Shortcut:', 'ショートカットキー:', '快捷键设定:', '快捷鍵設定:'],
            tags: {
                '{user-name}': ['User Name', 'ユーザー名', '用户名称', '使用者名稱'],
                '{user-id}': ['User ID', 'ユーザーID', '用户账号', '使用者帳號'],
                '{status-id}': ['Tweet ID', 'ツイートID', '推文 ID', '推文 ID'],
                '{date-time}': ['Time (UTC)', '時間 (UTC)', '时间 (UTC)', '時間 (UTC)'],
                '{date-time-local}': ['Time (Local)', '時間 (ローカル)', '时间 (本地)', '時間 (本地)'],
                '{full-text}': ['Full Text', 'ツイート本文', '推文內文', '推文內文'],
                '{fav-count}': ['Likes', 'いいね数', '点赞数', '喜歡數量'],
                '{file-type}': ['Media Type', 'メディア種類', '媒体类型', '媒體類型'],
                '{file-name}': ['Original Filename', '元のファイル名', '原始文件名', '原始檔名'],
                '{media-count}': ['Media Count', 'メディア数', '媒体总数', '媒體總數'],
                '{index}': ['Index', 'インデックス', '序号', '排序序號'],
                '{rt-user-name}': ['RT User Name', 'RT ユーザー名', '转帖者名称', 'RT User Name'],
                '{rt-user-id}': ['RT User ID', 'RT ユーザーID', '转帖者账号', 'RT User ID'],
            },
        },
        table: {
            thumb: ['Thumb', 'サムネ', '缩图', '縮圖'],
            user: ['User', 'ユーザー', '用户', '用戶'],
            type: ['Type', '種類', '类型', '類型'],
            size: ['Size', 'サイズ', '大小', '大小'],
            postTime: ['Post Time', '投稿時間', '贴文时间', '貼文時間'],
            downTime: ['Download Time', '保存時間', '下载时间', '下載時間'],
            id: ['Tweet ID', 'ツイートID', '推文 ID', '推文 ID'],
            action: ['Action', 'アクション', '动作', '動作'],
            go: ['Go', '開く', '前往', '前往'],
            del: ['Delete', '削除', '删除', '刪除'],
            types: {
                photo: ['Photo', '画像', '图片', '圖片'],
                video: ['Video', '動画', '视频', '影片'],
                gif: ['GIF', 'GIF', '动图', '動圖'],
                gallery: ['Gallery', 'ギャラリー', '图集', '圖集'],
            },
        },
    };

    static logIconUri = `data:image/svg+xml;charset=utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23999' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'%3E%3C/path%3E%3Cpolyline points='14 2 14 8 20 8'%3E%3C/polyline%3E%3Cline x1='16' y1='13' x2='8' y2='13'%3E%3C/line%3E%3Cline x1='16' y1='17' x2='8' y2='17'%3E%3C/line%3E%3Cpolyline points='10 9 9 9 8 9'%3E%3C/polyline%3E%3C/svg%3E`;

    static media_btn_css = `
        .tmd-down {margin-left: 12px; order: 99; position: relative;}
        .tmd-down.tmd-post {display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 32px; margin: 0; padding: 0; flex: 0 0 auto; align-self: center; border: 0; border-radius: 999px; background: transparent; cursor: pointer;}
        .tmd-down.tmd-post:hover {background-color: rgba(29, 155, 240, 0.1);}
        .tmd-down.tmd-post:active {background-color: rgba(29, 155, 240, 0.2);}
        .tmd-down.tmd-post.completed:hover {background-color: rgba(29, 155, 240, 0.2);}
        /* Not downloaded yet: same gray as X's own action icons (#536471), hover turns blue like X does; only saved/completed are blue. */
        .tmd-down svg {color: #536471;}
        .tmd-down:hover svg {color: #1D9BF0;}

        .tmd-down.tmd-media {position: absolute; top: 0; right: 0; z-index: 1; cursor: pointer;}
        .tmd-media-host {position: relative;}

        [role="listitem"] > [role="link"][data-href*="/status/"] > .overflow-hidden >
        .blur-2xl[aria-hidden="true"]:has(> img):has(+ .absolute.inset-0 > svg[data-icon="icon-eye-off"]) {
            filter: none;
        }
        [role="listitem"] > [role="link"][data-href*="/status/"] > .overflow-hidden >
        .blur-2xl[aria-hidden="true"]:has(> img) + .absolute.inset-0:has(> svg[data-icon="icon-eye-off"]) {
            opacity: 0;
            pointer-events: none;
        }

        /* Badge scales with the tile: photo grids publish the tile width as CSS vars
   (--tmd-badge-*); otherwise fall back to the classic 18px icon. */
        .tmd-down.tmd-media > div {display: flex; border-radius: 99px; margin: var(--tmd-badge-margin, 2px); background-color: rgba(214, 222, 227, 0.8);}
        .tmd-down.tmd-media > div > div {display: flex; margin: var(--tmd-badge-pad, 6px); color: #536471;}
        .tmd-down.tmd-media svg {width: var(--tmd-badge-size, 18px); height: var(--tmd-badge-size, 18px);}
        .tmd-down.tmd-media:hover > div {background-color: rgba(29, 155, 240, 0.1);}
        .tmd-down.tmd-media:hover > div > div {color: #1D9BF0;}
        .tmd-down.tmd-media:active > div {background-color: rgba(29, 155, 240, 0.2);}
        .tmd-down g {display: none;}
        .tmd-down.download g.download, .tmd-down.completed g.completed, .tmd-down.exist g.completed, .tmd-down.loading g.loading,.tmd-down.failed g.failed {display: unset;}
        .tmd-down.exist svg {color: #1D9BF0;}
        .tmd-down.loading svg {animation: spin 1s linear infinite;}
        /* In the batch queue: the arrow stays, pulsing white, until the item starts. */
        .tmd-down.queued g.download {display: unset;}
        .tmd-down.queued svg {animation: tmd-queue-pulse 1.4s ease-in-out infinite;}
        @keyframes tmd-queue-pulse {0%, 100% {opacity: 1;} 50% {opacity: 0.4;}}
        @keyframes spin {0% {transform: rotate(0deg);} 100% {transform: rotate(360deg);}}
        @keyframes tmd-pop-anim {
            0% { transform: scale(0); opacity: 0; }
            50% { transform: scale(1.3); opacity: 1; }
            100% { transform: scale(1); }
        }
        @keyframes tmd-burst-anim {
            0% {
                box-shadow:
                    0 -10px 0 0 #1D9BF0, 7px -7px 0 0 #4EB0F2,
                    10px 0 0 0 #1D9BF0,  7px 7px 0 0 #4EB0F2,
                    0 10px 0 0 #1D9BF0,  -7px 7px 0 0 #4EB0F2,
                    -10px 0 0 0 #1D9BF0, -7px -7px 0 0 #4EB0F2;
                opacity: 1;
                transform: translate(-50%, -50%) scale(0.5);
            }
            100% {
                box-shadow:
                    0 -25px 0 0 #1D9BF0, 18px -18px 0 0 #4EB0F2,
                    25px 0 0 0 #1D9BF0,  18px 18px 0 0 #4EB0F2,
                    0 25px 0 0 #1D9BF0,  -18px 18px 0 0 #4EB0F2,
                    -25px 0 0 0 #1D9BF0, -18px -18px 0 0 #4EB0F2;
                opacity: 0;
                transform: translate(-50%, -50%) scale(1.2);
            }
        }
        .tmd-down.completed svg {
            color: #1D9BF0;
            animation: tmd-pop-anim 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards;
        }
        .tmd-down.completed::after {
            content: '';
            position: absolute;
            top: 50%;
            left: 50%;
            width: 4px;
            height: 4px;
            border-radius: 50%;
            transform: translate(-50%, -50%);
            animation: tmd-burst-anim 0.6s ease-out forwards;
            pointer-events: none;
        }
        .tmd-down.tmd-img {position: absolute; right: 0; bottom: 0; display: none !important; background: transparent; border: 0; padding: 0;}
        .tmd-down.tmd-img > div {display: flex; border-radius: 99px; margin: 2px; background-color: rgba(214, 222, 227, 0.8);}
        .tmd-down.tmd-img > div > div {display: flex; margin: 6px; color: #536471 !important;}
        .tmd-down.tmd-img:hover > div {background-color: rgba(29, 155, 240, 0.1);}
        .tmd-down.tmd-img:hover > div > div {color: #1D9BF0 !important;}
        .tmd-down.tmd-img:active > div {background-color: rgba(29, 155, 240, 0.2);}
        /* Only saved/completed badges get the blue pill; not-yet-downloaded stays light gray. */
        .tmd-down.tmd-media.exist > div,
        .tmd-down.tmd-media.completed > div,
        .tmd-down.tmd-img.exist > div,
        .tmd-down.tmd-img.completed > div {background-color: rgba(29, 155, 240, 0.1);}
        .tmd-down.tmd-media.exist:hover > div,
        .tmd-down.tmd-media.completed:hover > div,
        .tmd-down.tmd-img.exist:hover > div,
        .tmd-down.tmd-img.completed:hover > div {background-color: rgba(29, 155, 240, 0.2);}
        :hover > .tmd-down.tmd-img, .tmd-img.loading, .tmd-img.completed, .tmd-img.exist, .tmd-img.failed {display: block !important;}
        /* Optional transparent background for the download badges; hover turns blue. */
        html.tmd-badge-transparent .tmd-down.tmd-media:not(:hover) > div,
        html.tmd-badge-transparent .tmd-down.tmd-img:not(:hover) > div {
            background-color: transparent;
        }
        .tweet-detail-action-item {width: 20% !important;}
    `;

    static modal_structure_css = `
        .tmd-modal-wrapper {position: fixed; left: 0; top: 0; width: 100%; height: 100%; background-color: rgba(0,0,0,0.5); z-index: 10000; display: flex; justify-content: center; align-items: center;}
        .tmd-modal-dialog {background-color: #fff; border-radius: 10px; width: 1200px; max-width: 96vw; max-height: 94vh; display: flex; flex-direction: column; color: #0f1419; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", sans-serif; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.15); transition: background-color 0.2s, color 0.2s;}
        .tmd-modal-header {padding: 17px 22px; border-bottom: 1px solid #eff3f4; display: flex; justify-content: space-between; align-items: center; background: #f7f9f9; transition: background-color 0.2s;}
        .tmd-modal-header-left {display: flex; align-items: center; gap: 10px;}
        .tmd-modal-title {margin: 0; font-size: 18px; font-weight: bold;}
        .tmd-modal-actions {display: flex; align-items: center; gap: 17px;}
        .tmd-icon-btn {cursor: pointer; display: flex; align-items: center; color: #536471; background: none; border: none; padding: 0; transition: color 0.2s;}
        .tmd-icon-btn:hover {color: #0f1419;}
        .tmd-icon-btn.danger {color: #f4212e;}
        .tmd-icon-btn.danger:hover {color: #c50f1a;}
        /* Dialog height follows the settings page; the history view uses the same box. */
        .tmd-modal-content {flex: 1 1 auto; min-height: 0; overflow: auto; max-height: none; padding: 0;}
        .tmd-modal-settings {flex: 1 1 auto; min-height: 0; padding: 14px 16px 16px; overflow-y: auto; max-height: none;}
        /* Another userscript may drop its own image button into the log; never show it here. */
        .tmd-modal-wrapper .hx-download-original-images-tool {display: none !important;}
        .tmd-empty-text {text-align: center; color: #536471; margin: 20px 0; padding: 20px;}
        .tmd-modal-content::-webkit-scrollbar, .tmd-table-wrapper::-webkit-scrollbar {width: 8px; height: 8px;}
        .tmd-modal-content::-webkit-scrollbar-track, .tmd-table-wrapper::-webkit-scrollbar-track {background: #ffffff; border-radius: 4px;}
        .tmd-modal-content::-webkit-scrollbar-thumb, .tmd-table-wrapper::-webkit-scrollbar-thumb {background: #cccccc; border-radius: 4px;}
        .tmd-modal-content::-webkit-scrollbar-thumb:hover, .tmd-table-wrapper::-webkit-scrollbar-thumb:hover {background: #b3b3b3;}
        select.tmd-lang-select, select.tmd-format-select { background: #fff; color: #0f1419; border: 1px solid #cfd9de; border-radius: 4px; padding: 4px; font-size: 13px; cursor: pointer; font-weight: bold; transition: 0.2s; }
        select.tmd-lang-select { outline: none; }
        .tmd-dark-theme { background-color: #15202b; color: #fff; border: 1px solid #38444d; box-shadow: 0 4px 12px rgba(255,255,255,0.05); }
        .tmd-dark-theme .tmd-modal-header { background: #1e2732; border-bottom: 1px solid #38444d; }
        .tmd-dark-theme .tmd-icon-btn { color: #8899a6; }
        .tmd-dark-theme .tmd-icon-btn:hover { color: #fff; }
        .tmd-dark-theme .tmd-empty-text { color: #8899a6; }
        .tmd-dark-theme .tmd-table th { background: #1e2732; color: #8899a6; border-bottom: 1px solid #38444d; box-shadow: 0 1px 0 #38444d; }
        .tmd-dark-theme .tmd-table td, .tmd-dark-theme .tmd-log-item { border-bottom: 1px solid #38444d; }
        .tmd-dark-theme .tmd-table tbody tr:hover { background: #1e2732; }
        .tmd-dark-theme .tmd-action-btn { background: #1e2732; border-color: #38444d; color: #fff; }
        .tmd-dark-theme .tmd-action-btn:hover { background: #2c3640; }
        .tmd-dark-theme .tmd-action-btn.del { background: transparent; border-color: #5c1822; color: #f4212e; }
        .tmd-dark-theme .tmd-action-btn.del:hover { background: #311319; }
        .tmd-dark-theme .tmd-textarea { background: #000; border-color: #38444d; color: #fff; }
        .tmd-dark-theme .tmd-tag-btn { background: #1e2732; border-color: #38444d; color: #8899a6; }
        .tmd-dark-theme .tmd-tag-btn:hover { background: #2c3640; color: #1d9bf0; border-color: #1d9bf0; }
        .tmd-dark-theme .tmd-preview-box { background: #1e2732; border-color: #38444d; color: #fff; }
        .tmd-dark-theme select.tmd-lang-select, .tmd-dark-theme select.tmd-format-select { background: #1e2732; color: #fff; border-color: #38444d; }
        .tmd-dark-theme .tmd-modal-content::-webkit-scrollbar-track, .tmd-dark-theme .tmd-table-wrapper::-webkit-scrollbar-track {background: #15202b;}
        .tmd-dark-theme .tmd-modal-content::-webkit-scrollbar-thumb, .tmd-dark-theme .tmd-table-wrapper::-webkit-scrollbar-thumb {background: #38444d;}
        .tmd-dark-theme .tmd-modal-content::-webkit-scrollbar-thumb:hover, .tmd-dark-theme .tmd-table-wrapper::-webkit-scrollbar-thumb:hover {background: #8899a6;}
        /* One variable scales everything the script draws: dialog, capsule, panels. */
        .tmd-modal-dialog, .tmd-history-btn, .tmd-status, .tmd-fail-panel, .tmd-batch, .tmd-batch-fab {zoom: var(--tmd-scale, 1);}
        /* Every label a touch heavier: the stroke inherits, so one rule covers all text in the panel. */
        .tmd-modal-wrapper, .tmd-history-btn, .tmd-status, .tmd-toast, .tmd-batch, .tmd-batch-fab, .tmd-fail-panel {-webkit-text-stroke: 0.12px currentColor;}
    `;

    static history_log_css = `
        .tmd-history-btn {position: fixed; left: 16px; bottom: 16px; color: #000; background: #fff; border: 1px solid #ccc; border-radius: 8px; padding: 4px; display: flex; align-items: center; cursor: pointer; z-index: 9999; box-shadow: 0 2px 5px rgba(0,0,0,0.2); transition: 0.2s;}
        .tmd-history-btn:hover {background: #f0f0f0;}
        .tmd-history-btn.tmd-dark-theme {background: #15202b; color: #fff; border-color: #38444d;}
        .tmd-history-btn.tmd-dark-theme:hover {background: #1e2732;}
        .tmd-history-btn label {display: inline-flex; align-items: center; margin: 0 8px; cursor: pointer; font-family: monospace; font-size: 14px;}

        .tmd-status {position: fixed; left: 16px; bottom: 62px; display: flex; align-items: center; gap: 7px; padding: 8px 14px; background: #fff; color: #0f1419; border: 1px solid #cfd9de; border-radius: 99px; box-shadow: 0 2px 8px rgba(0,0,0,0.18); font-size: 13px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", sans-serif; cursor: pointer; z-index: 9999;}
        .tmd-status.tmd-dark-theme {background: #15202b; color: #fff; border-color: #38444d;}
        .tmd-spinner {width: 14px; height: 14px; border: 2px solid rgba(29,155,240,0.25); border-top-color: #1d9bf0; border-radius: 50%; animation: spin 0.8s linear infinite; flex: 0 0 auto;}
        .tmd-seg {display: none; font-weight: bold; font-variant-numeric: tabular-nums; line-height: 1;}
        .tmd-seg-dl {color: #1d9bf0;}
        .tmd-seg-q {color: #d99400;}
        .tmd-seg-fail {color: #f4212e;}
        .tmd-sep {display: none; color: #8899a6; font-size: 12px; line-height: 1;}
        .tmd-status-retry {display: none; align-items: center; justify-content: center; width: 20px; height: 20px; padding: 0; border: none; border-radius: 50%; background: #f4212e; color: #fff; font-size: 12px; line-height: 1; cursor: pointer;}
        .tmd-status-retry.show {display: inline-flex;}
        .tmd-status-retry:hover {filter: brightness(0.92);}
        .tmd-status-badge {display: none;}
        .tmd-status-badge.show {display: inline-block;}
        .tmd-toast {position: fixed; left: 0; right: 0; bottom: 120px; margin: 0 auto; width: max-content; background: rgba(241, 205, 30, 0.95); color: #0f1419; padding: 12px 22px; border-radius: 99px; font-size: 13px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", sans-serif; box-shadow: 0 2px 8px rgba(0,0,0,0.2); z-index: 10001; pointer-events: none; white-space: nowrap; opacity: 1; transition: opacity 0.3s ease-in-out;}
        .tmd-toast.tmd-toast-out {opacity: 0;}
        .tmd-fail-panel {position: fixed; left: 16px; bottom: 112px; width: 380px; max-height: 320px; overflow-y: auto; background: #fff; color: #0f1419; border: 1px solid #eff3f4; border-radius: 12px; box-shadow: 0 6px 20px rgba(0,0,0,0.25); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", sans-serif; font-size: 13px; z-index: 10000; padding: 12px 14px;}
        .tmd-fail-panel.tmd-dark-theme {background: #15202b; color: #fff; border-color: #38444d;}
        .tmd-fail-head {display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 8px;}
        .tmd-fail-item {display: flex; align-items: center; gap: 8px; padding: 6px 0; border-top: 1px solid #eff3f4; word-break: break-all;}
        .tmd-fail-item.tmd-dark-theme, .tmd-dark-theme .tmd-fail-item {border-top-color: #38444d;}
        .tmd-fail-name {flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;}
        .tmd-fail-reason {color: #f4212e; font-size: 12px;}

        .tmd-table-wrapper { width: 100%; overflow-x: auto; }
        .tmd-table { width: max-content; min-width: 100%; border-collapse: collapse; text-align: left; font-size: 13px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", sans-serif; white-space: nowrap; }
        .tmd-table th, .tmd-table td { border-bottom: 1px solid #eff3f4; vertical-align: middle; position: relative; }

        .tmd-table td { font-variant-numeric: tabular-nums; padding: 12px 17px; max-width: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

        .tmd-table td:last-child { max-width: none; overflow: visible; text-align: right; padding-right: 24px; }
        .tmd-table th { background: #f7f9f9; color: #536471; position: sticky; top: 0; z-index: 10; font-weight: bold; box-shadow: 0 1px 0 #eff3f4; padding: 0; }
        .tmd-table th:nth-child(1) .tmd-th-inner { width: 65px; }
        .tmd-table th:nth-child(2) .tmd-th-inner { width: 140px; }
        .tmd-table th:nth-child(3) .tmd-th-inner { width: 70px; }
        .tmd-table th:nth-child(4) .tmd-th-inner { width: 90px; }
        .tmd-table th:nth-child(5) .tmd-th-inner { width: 130px; }
        .tmd-table th:nth-child(6) .tmd-th-inner { width: 130px; }
        .tmd-table th:nth-child(7) .tmd-th-inner { width: 200px; }
        .tmd-table th:nth-child(8) .tmd-th-inner { width: auto; min-width: 140px; resize: none; text-align: right; }
        .tmd-tweet-id { cursor: pointer; font-variant-numeric: tabular-nums; color: #536471; }

        .tmd-th-inner { resize: horizontal; overflow: hidden; padding: 12px 17px; min-width: 40px; display: block; box-sizing: border-box; }
        .tmd-table tbody tr:hover { background: #f7f9f9; }
        .tmd-thumb { width: 50px; height: 50px; object-fit: cover; border-radius: 6px; background-color: #eee; background-size: cover; background-position: center; background-repeat: no-repeat; display: block; pointer-events: none; box-sizing: border-box; }
        .tmd-thumb.tmd-thumb-manual { display: flex; align-items: center; justify-content: center; font-size: 11px; color: #536471; background-color: #f1f3f4; border: 1px dashed #cfd9de; cursor: pointer; pointer-events: auto; user-select: none; }
        .tmd-thumb.tmd-thumb-manual:hover { color: #0066FF; border-color: #0066FF; background-color: rgba(0, 102, 255, 0.08); }
        .tmd-dark-theme .tmd-thumb.tmd-thumb-manual { color: #8b98a5; background-color: #202327; border-color: #3a3f45; }
        .tmd-dark-theme .tmd-thumb.tmd-thumb-manual:hover { color: #4D94FF; border-color: #4D94FF; background-color: rgba(0, 102, 255, 0.18); }
        .tmd-action-btn { background: #eff3f4; border: 1px solid #cfd9de; padding: 8px 14px; border-radius: 99px; cursor: pointer; color: #0f1419; font-size: 13px; margin-right: 6px; font-weight: bold; transition: 0.2s; }
        .tmd-action-btn:hover { background: #e1e8ed; }
        .tmd-action-btn.del { color: #f4212e; border-color: #fcaeb4; background: #fff; }
        .tmd-action-btn.del:hover { background: #fce8e8; }

        /* The log page reuses the card language of the settings page. */
        .tmd-modal-content {padding: 14px 16px 16px;}
        .tmd-history-toolbar {display: flex; align-items: center; gap: 11px; flex-wrap: wrap; padding: 10px 24px 10px 17px; border: 1px solid #eff3f4; border-radius: 12px; background: #fff; margin-bottom: 12px; font-size: 13px;}
        .tmd-history-toolbar input[type="search"] {flex: 1 1 400px; min-width: 240px; max-width: 680px; padding: 7px 13px; border: 1px solid #cfd9de; border-radius: 8px; font-size: 13px; background: #f7f9f9; color: #0f1419;}
        .tmd-history-toolbar .tmd-match-info {margin-right: auto;}
        /* An empty status span must not take part in the layout, or the last button sits one gap too far left. */
        .tmd-history-toolbar span:empty {display: none;}
        /* The action header ends where the Delete button ends: 24px cell padding + 6px button margin. */
        .tmd-table th:nth-child(8) .tmd-th-inner {padding-right: 30px;}
        .tmd-history-toolbar input[type="search"]:focus {outline: none; border-color: #1d9bf0; background: #fff;}
        .tmd-history-toolbar input[type="number"] {width: 62px; padding: 6px 9px; border: 1px solid #cfd9de; border-radius: 8px; font-size: 13px; text-align: center;}
        .tmd-history-card {border: 1px solid #eff3f4; border-radius: 12px; background: #fff; overflow: hidden; box-sizing: border-box;}
        .tmd-table th {background: #fbfcfd; font-size: 12px; letter-spacing: .2px; box-shadow: none;}
        .tmd-th-inner {resize: none;}
        .tmd-th-grip {position: absolute; top: 0; right: 0; width: 9px; height: 100%; cursor: col-resize;}
        .tmd-th-grip::after {content: ''; position: absolute; right: 4px; top: 30%; height: 40%; width: 2px; border-radius: 2px; background: transparent; transition: background .15s;}
        .tmd-th-grip:hover::after {background: #cfd9de;}
        .tmd-dark-theme .tmd-history-toolbar, .tmd-dark-theme .tmd-history-card {background: #1e2732; border-color: #38444d;}
        .tmd-dark-theme .tmd-history-toolbar input[type="search"],
        .tmd-dark-theme .tmd-history-toolbar input[type="number"] {background: #15202b; border-color: #38444d; color: #fff;}
        .tmd-dark-theme .tmd-table th {background: #1a2430;}
    `;

    static settings_form_css = `
        .tmd-photo-format {display: inline-flex; align-items: center; gap: 10px; font-size: 15px;}
        .tmd-index-row, .tmd-shortcut-row {display: flex; align-items: center; gap: 14px; font-size: 15px;}
        .tmd-index-row .tmd-checkbox-label {margin-bottom: 0;}
        .tmd-index-width {display: inline-flex; align-items: center; gap: 6px;}
        .tmd-checkbox-label {display: flex; align-items: center; margin-bottom: 22px; cursor: pointer; font-size: 15px;}
        .tmd-checkbox-label input {margin-right: 10px; cursor: pointer; width: 16px; height: 16px;}
        .tmd-pattern-header {display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 8px;}
        .tmd-pattern-label {font-weight: bold; font-size: 15px;}
        .tmd-modal-actions {display: flex; gap: 10px;}
        .tmd-btn-reset {cursor: pointer; color: #1d9bf0; font-size: 13px; border: none; background: none; padding: 0;}
        .tmd-btn-reset:hover {text-decoration: underline;}
        .tmd-textarea {width: 100%; height: 82px; box-sizing: border-box; padding: 12px; border: 1px solid #cfd9de; border-radius: 4px; font-family: monospace; resize: vertical; font-size: 14px; color: #fff; background-color: #15202b;}
        .tmd-textarea:focus {outline: none; border-color: #1d9bf0;}
        .tmd-preview-box {margin-top: 12px; padding: 14px; background: #f7f9f9; border: 1px solid #eff3f4; border-radius: 4px; font-variant-numeric: tabular-nums; font-size: 13px; color: #0f1419; word-break: break-all;}
        .tmd-preview-error {color: #f4212e; font-size: 13px; margin-top: 8px; display: none;}
        .tmd-btn-save {margin-top: 22px; padding: 10px 26px; background: #1d9bf0; color: #fff; border: none; border-radius: 9999px; cursor: pointer; font-weight: bold; font-size: 15px; display: block; margin-left: auto; text-align: center; transition: background 0.2s;}
        .tmd-btn-save:hover:not(:disabled) {background: #1a8cd8;}
        .tmd-btn-save:disabled {background: #8ecdf8; cursor: not-allowed;}
        .tmd-btn-save.saved {background: #00ba7c; cursor: default;}
        .tmd-active-tags-box { display: flex; flex-wrap: wrap; gap: 10px; padding: 14px; background: #f7f9f9; border: 1px solid #eff3f4; border-radius: 6px; min-height: 54px; margin-bottom: 14px; transition: 0.2s; }
        .tmd-active-tag { display: flex; align-items: center; background: #fff; border: 1px solid #cfd9de; border-radius: 99px; padding: 6px 12px; font-size: 13px; font-weight: bold; cursor: grab; box-shadow: 0 1px 3px rgba(0,0,0,0.05); user-select: none; transition: 0.2s; }
        .tmd-active-tag.dragging { opacity: 0.3; cursor: grabbing; border-color: #1d9bf0; }
        .tmd-drag-handle { margin-right: 6px; color: #8899a6; display: flex; align-items: center; }
        .tmd-tag-close { margin-left: 6px; cursor: pointer; color: #8899a6; display: flex; align-items: center; border-radius: 50%; padding: 2px; }
        .tmd-tag-close:hover { background: #eff3f4; color: #f4212e; }
        .tmd-available-tags-box { display: flex; flex-wrap: wrap; gap: 8px; }
        .tmd-available-tag { background: #50e3c2; color: #000; padding: 8px 14px; border-radius: 99px; font-size: 13px; font-weight: bold; cursor: pointer; transition: 0.2s; user-select: none; }
        .tmd-available-tag:hover { filter: brightness(0.9); }
        .tmd-tag-container { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
        .tmd-tag-btn { background: #eff3f4; border: 1px solid #cfd9de; border-radius: 4px; padding: 6px 10px; font-family: monospace; font-size: 12px; color: #536471; cursor: pointer; transition: 0.2s; }
        .tmd-tag-btn:hover { background: #e1e8ed; color: #1d9bf0; border-color: #1d9bf0; }
        .tmd-dark-theme .tmd-active-tags-box { background: #15202b; border-color: #38444d; }
        .tmd-dark-theme .tmd-active-tag { background: #1e2732; border-color: #38444d; color: #fff; }
        .tmd-dark-theme .tmd-tag-close:hover { background: #2c3640; }
        .tmd-dark-theme .tmd-available-tag { background: #2c9a82; color: #fff; }
        .tmd-dark-theme .tmd-preview-box { background: #1e2732; border-color: #38444d; color: #fff; }
        .tmd-dark-theme .tmd-textarea { background: #000; border-color: #38444d; color: #fff; }
        .tmd-dark-theme .tmd-tag-btn { background: #1e2732; border-color: #38444d; color: #8899a6; }
        .tmd-dark-theme .tmd-tag-btn:hover { background: #2c3640; color: #1d9bf0; border-color: #1d9bf0; }
        .tmd-preview-row { display: flex; align-items: center; gap: 12px; margin-top: 12px; max-width: 800px;}
        .tmd-preview-row > .tmd-preview-box,
        .tmd-preview-row > .tmd-preview-error { flex: 1; min-width: 0; margin: 0;}
        .tmd-preview-row > .tmd-btn-save { flex: 0 0 8em; box-sizing: border-box; padding: 8px; margin: 0; white-space: nowrap; }

        /* --- Card based settings page: label left, control right, grouped sections --- */
        .tmd-settings-cols {display: flex; flex-wrap: wrap; align-items: flex-start; gap: 18px;}
        .tmd-settings-col-left {flex: 0 0 420px; min-width: 0;}
        .tmd-settings-col-right {flex: 1 1 480px; min-width: 0;}
        .tmd-settings-section {border: 1px solid #eff3f4; border-radius: 12px; background: #fff; padding: 12px 16px 2px; margin-bottom: 14px; transition: background-color .2s, border-color .2s;}
        .tmd-settings-col-left > .tmd-settings-section:last-child,
        .tmd-settings-col-right > .tmd-settings-section:last-child {margin-bottom: 0;}
        .tmd-settings-title {font-size: 12px; font-weight: 700; letter-spacing: .6px; color: #536471; text-transform: uppercase;}
        .tmd-settings-card-head {display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 2px 0 8px;}
        .tmd-settings-rows > * {display: flex !important; align-items: center; justify-content: space-between; gap: 14px; width: 100%; margin: 0 !important; padding: 9px 0; font-size: 13px; border-top: 1px solid #f2f5f7;}
        .tmd-settings-rows > *:first-child {border-top: 0;}
        .tmd-settings-rows > *:last-child {padding-bottom: 12px;}
        .tmd-settings-rows > label.tmd-checkbox-label {justify-content: flex-start;}
        .tmd-settings-footer {display: flex; justify-content: flex-end; padding: 2px 0 12px;}
        .tmd-settings-footer > .tmd-btn-save {margin: 0;}
        .tmd-photo-format {display: flex; align-items: center; gap: 12px; font-size: 13px;}
        .tmd-index-row, .tmd-shortcut-row {display: flex; align-items: center; gap: 12px; font-size: 13px;}
        .tmd-checkbox-label {font-size: 13px; margin-bottom: 0;}
        .tmd-checkbox-label input {width: 16px; height: 16px; accent-color: #1d9bf0;}
        select.tmd-format-select {padding: 5px 8px; border-radius: 8px; font-size: 13px; font-weight: 600;}
        .tmd-pattern-header {align-items: center; margin-bottom: 10px;}
        .tmd-pattern-label {font-size: 13px; font-weight: 700; color: #536471;}
        .tmd-textarea {height: 76px; padding: 10px 12px; border-radius: 10px; font-size: 13px; line-height: 1.6; color: #0f1419; background-color: #f7f9f9;}
        .tmd-textarea:focus {background-color: #fff;}
        .tmd-preview-box {margin: 0; padding: 11px 13px; border-radius: 10px;}
        .tmd-btn-save {padding: 9px 30px; font-size: 13px; border-radius: 9999px;}
        .tmd-preview-row {max-width: none; margin-top: 0;}
        .tmd-available-tag {padding: 7px 12px;}
        .tmd-tag-container {margin-top: 12px;}
        .tmd-settings-title, .tmd-table th, .tmd-history-toolbar input, .tmd-table input {-webkit-text-stroke: 0;}
        .tmd-dark-theme .tmd-settings-section {background: #1e2732; border-color: #38444d;}
        .tmd-dark-theme .tmd-settings-title {color: #8899a6;}
        .tmd-dark-theme .tmd-settings-rows > * {border-top-color: #2c3640;}
    `;

    static svg = `
        <g class="download">
            <path d="M7 11l5 5 5-5M12 4v12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        </g>
        <g class="completed">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <polyline points="8 11 11 14 17 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <g class="loading">
            <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2" opacity="0.3"/>
            <path d="M12 2a10 10 0 0 1 10 10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        </g>
        <g class="failed">
            <circle cx="12" cy="12" r="11" fill="#f33" stroke="currentColor" stroke-width="2" opacity="0.8"/>
            <path d="M14.5 7.5l-5 9M9.5 7.5l5 9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
        </g>
    `;

    static icon_svg = {
        back: `<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>`,
        settings: `<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`,
        clear: `<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>`,
        close: `<svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`,
        sun: `<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`,
        moon: `<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`
    };
}


class Utils {
    // The history grid draws 50px tiles; the 150px thumbnail variant is plenty even on
    // a 2x screen and costs a fraction of the 680px one in cache and decoded memory.
    static thumbVariant(url) {
        if (!url) return '';
        return String(url)
            .replace(/:small$/, ':thumb')
            .replace(/([?&]name=)small(?=&|$)/, '$1thumb');
    }

    static formatIndex(index, padding) {
        return padding.enabled ? String(index).padStart(padding.width, '0') : String(index);
    }

    static async convertPhoto(source, format) {
        const mime = Config.photoMime[format];
        const bytes = new Uint8Array(await source.slice(0, 12).arrayBuffer());
        const header = String.fromCharCode(...bytes);
        const sameFormat = (format === 'jpg' && header.startsWith('\xff\xd8\xff'))
        || (format === 'png' && header.startsWith('\x89PNG\r\n\x1a\n'))
        || (format === 'webp' && header.startsWith('RIFF') && header.slice(8) === 'WEBP');
        if (sameFormat) return source.slice(0, source.size, mime);

        const bitmap = await createImageBitmap(source);
        const canvas = document.createElement('canvas');
        try {
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            const ctx = canvas.getContext('2d');
            if (format === 'jpg') {
                ctx.fillStyle = '#fff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
            }
            ctx.drawImage(bitmap, 0, 0);
            const result = await new Promise(resolve => canvas.toBlob(resolve, mime, 0.92));
            if (result?.type !== mime) throw new Error('Unable to encode ' + format.toUpperCase());
            return result;
        } finally {
            bitmap.close();
            canvas.width = canvas.height = 0;
        }
    }

    static async mergePhotos(sources) {
        const bitmaps = [];
        const canvas = document.createElement('canvas');
        try {
            let width = 0;
            for (const source of sources) {
                const header = await source.slice(0, 6).text();
                if (source.type.split(';')[0].toLowerCase() === 'image/gif' ||
                    header === 'GIF87a' || header === 'GIF89a') return null;
                const bitmap = await createImageBitmap(source);
                bitmaps.push(bitmap);
                if (bitmap.height !== bitmaps[0].height) return null;
                width += bitmap.width;
            }
            canvas.width = width;
            canvas.height = bitmaps[0].height;
            const ctx = canvas.getContext('2d');
            if (!ctx || canvas.width !== width || canvas.height !== bitmaps[0].height)
                throw new Error('Cannot allocate merged image');
            let x = 0;
            for (const bitmap of bitmaps) {
                ctx.drawImage(bitmap, x, 0);
                x += bitmap.width;
            }
            const merged = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
            if (!merged || !merged.size) throw new Error('Cannot encode merged PNG');
            return merged;
        } finally {
            for (const bitmap of bitmaps) bitmap.close();
            canvas.width = canvas.height = 0;
        }
    }

    static getCookie(name) {
        let cookies = {};
        document.cookie.split(';').filter(n => n.includes('=')).forEach(n => {
            n.replace(/^([^=]+)=(.+)$/, (_, key, value) => { cookies[key.trim()] = value.trim(); });
        });
        return name ? cookies[name] : cookies;
    }

    static formatDate(i, o, tz) {
        let d = new Date(i);
        if (tz) d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
        let m = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
        let v = {
            YYYY: d.getUTCFullYear().toString(), YY: d.getUTCFullYear().toString(),
            MM: d.getUTCMonth() + 1, MMM: m[d.getUTCMonth()], DD: d.getUTCDate(),
            hh: d.getUTCHours(), mm: d.getUTCMinutes(), ss: d.getUTCSeconds(),
            h2: d.getUTCHours() % 12, ap: d.getUTCHours() < 12 ? 'AM' : 'PM'
        };
        return o.replace(/(YY(YY)?|MMM?|DD|hh|mm|ss|h2|ap)/g, n => ('0' + v[n]).slice(-n.length));
    }

    static getInvalidChars() {
        return {
            "\n": "　", "\t": "　", "\\": "⧹", "/": "⧸", "|": "｜", ":": "꞉", "*": "＊", "?": "？", '"': '″', "<": "＜", ">": "＞", '\u200b': '', '\u200c': '', '\u200d': '', '\u2060': '', '\ufeff': '', '🔞': ''
        };
    }
}


class Toast {
    static show(message, duration = 3000) {
        if (!message) return;
        document.querySelectorAll('.tmd-toast').forEach(el => el.remove());
        const el = document.createElement('div');
        el.className = 'tmd-toast';
        el.innerText = message;
        document.body.appendChild(el);
        setTimeout(() => {
            el.classList.add('tmd-toast-out');
            setTimeout(() => el.remove(), 320);
        }, duration);
    }
}

// Dedicated-worker timer. Background tabs get their setTimeout clamped to about
// once per second (or worse), which halves the thumbnail backfill rate; a worker
// timer keeps the original pace while the tab stays in the background.
class BgSleep {
    static worker = null;
    static seq = 0;
    static waits = new Map();
    static failed = false;

    static ensure() {
        if (this.worker || this.failed) return this.worker;
        try {
            const code = 'self.onmessage=function(e){var id=e.data.id,ms=e.data.ms;setTimeout(function(){self.postMessage(id)},ms)}';
            this.worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
            this.worker.onmessage = event => {
                const resolve = this.waits.get(event.data);
                if (resolve) {
                    this.waits.delete(event.data);
                    resolve();
                }
            };
            this.worker.onerror = () => {
                this.failed = true;
                this.worker = null;
                // Nothing is listening any more: release every pending sleep instead of hanging.
                for (const resolve of this.waits.values()) resolve();
                this.waits.clear();
            };
        } catch (error) {
            this.failed = true;
            this.worker = null;
        }
        return this.worker;
    }

    static sleep(ms) {
        return new Promise(resolve => {
            const worker = this.ensure();
            if (!worker) {
                setTimeout(resolve, ms);
                return;
            }
            const id = ++this.seq;
            this.waits.set(id, resolve);
            worker.postMessage({ id, ms });
        });
    }
}

// Shares two budgets between every open X tab: the 450 lookups / 15 minutes
// allowance and the download slots. Three tabs then behave like one, instead of
// tripling the request rate the site sees.
class SharedTabs {
    constructor() {
        this.id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        this.stamps = [];
        this.peers = {};
        this.limit = 450;
        this.windowMs = 15 * 60 * 1000;
        this.peerTtl = 45 * 1000;
        this.lastCount = 0;
        this.publishTimer = null;
        this.heartbeat = null;
        this.enabled = false;
    }

    async init() {
        try {
            const stamps = await GM_getValue('tmd_rate_stamps', []);
            if (Array.isArray(stamps)) this.stamps = stamps.filter(Number.isFinite);
            const peers = await GM_getValue('tmd_tab_load', {});
            if (peers && typeof peers === 'object') this.peers = peers;
            this.enabled = true;
        } catch (error) {
            this.enabled = false;
        }
        if (!this.enabled) return;
        try {
            // React the moment another tab spends part of the shared budget.
            GM_addValueChangeListener('tmd_rate_stamps', (name, oldValue, newValue) => {
                if (Array.isArray(newValue)) this.stamps = newValue.filter(Number.isFinite);
            });
            GM_addValueChangeListener('tmd_tab_load', (name, oldValue, newValue) => {
                if (newValue && typeof newValue === 'object') this.peers = newValue;
            });
        } catch (error) {
            // Older managers may not expose the listener; polling still works.
        }
        window.addEventListener('pagehide', () => this.publish(0, true));
    }

    pruneStamps(now = Date.now()) {
        this.stamps = this.stamps.filter(stamp => now - stamp < this.windowMs);
        return this.stamps;
    }

    // Returns 0 when a slot was taken, otherwise the time left until the next one.
    takeSlot() {
        const now = Date.now();
        this.pruneStamps(now);
        if (this.stamps.length < this.limit) {
            this.stamps.push(now);
            GM_setValue('tmd_rate_stamps', this.stamps);
            return 0;
        }
        return Math.max(1000, this.stamps[0] + this.windowMs - now);
    }

    // Downloads already running in other tabs, so this tab only takes what is left.
    otherRunning() {
        const now = Date.now();
        let total = 0;
        for (const [id, entry] of Object.entries(this.peers)) {
            if (id === this.id || !entry || typeof entry !== 'object') continue;
            if (now - Number(entry.ts || 0) > this.peerTtl) continue;
            total += Math.max(0, Number(entry.n) || 0);
        }
        return total;
    }

    publish(count, immediate = false) {
        this.lastCount = count;
        if (!this.enabled) return;
        const now = Date.now();
        for (const [id, entry] of Object.entries(this.peers)) {
            if (id !== this.id && (!entry || now - Number(entry.ts || 0) > 2 * 60 * 1000)) delete this.peers[id];
        }
        this.peers[this.id] = { n: count, ts: now };
        clearTimeout(this.publishTimer);
        const write = () => GM_setValue('tmd_tab_load', this.peers);
        if (immediate) write();
        else this.publishTimer = setTimeout(write, 250);
        if (count > 0) this.startHeartbeat();
        else this.stopHeartbeat();
    }

    // A hidden tab has its timers throttled, so refresh often enough to stay believable.
    startHeartbeat() {
        if (this.heartbeat) return;
        this.heartbeat = setInterval(() => {
            this.peers[this.id] = { n: this.lastCount, ts: Date.now() };
            GM_setValue('tmd_tab_load', this.peers);
        }, 10000);
    }

    stopHeartbeat() {
        if (!this.heartbeat) return;
        clearInterval(this.heartbeat);
        this.heartbeat = null;
    }
}

class StorageManager {
    constructor() {
        this.history = [];
        // Tweet ids of every history row, so "already downloaded?" is a lookup, not a scan.
        this.historyIds = new Set();
        this.mergePhotosEnabled = true;
        this.saveHistoryFlag = true;
        this.autoBookmarkFlag = false;
        this.downloadSubfolderFlag = false;
        this.photoFormat = 'original';
        this.gifFormat = 'gif';
        this.shortcutEnabledFlag = false;
        this.indexPadding = Config.defaultIndexPadding;
        this.filenamePattern = Config.defaultFilename;
        this.shortcutKey = 'D';
        this.theme = 'light';
        this.lang = 'auto';
        this.maxConcurrency = 3;
        this.dedupeMedia = true;
        this.showSensitive = false;
        this.filenameMaxLength = Config.defaultFilenameMaxLength;
        this.uiScale = 100;
        this.downloadedMedia = new Set();
        this.mediaSaveTimer = null;
        this.mediaSaveChain = Promise.resolve();
        // History is split into chunks of 1,000 rows. GM_setValue replaces a whole
        // value, so appending to one small chunk beats re-serialising all 58k rows.
        this.historyChunkSize = 1000;
        this.chunks = [];
        this.idChunk = new Map();
        this.dirtyChunks = new Set();
        // A chunk write is merged with what is already on disk, so a tab that still
        // holds an older snapshot cannot wipe rows added by another tab. Rows deleted
        // here are excluded from that merge until the write lands.
        this.removedIds = new Set();
        // Another tab wrote history: the next download re-reads the newest chunks
        // before deciding whether a post was already downloaded.
        this.remoteDirty = false;
        this.metaDirty = false;
        this.flushTimer = null;
        this.flushChain = Promise.resolve();
        this.batching = false;
        this.legacyStore = true;
        this.legacyDirty = false;
        this.thumbMode = 'auto';
        this.badgeBg = 'white';
        this.photoOriginal = true;
        this.photoColumns = Config.defaultPhotoColumns;
        this.fullWidthContent = false;
        this.fullWidthMedia = true;
    }

    async init() {
        const meta = await GM_getValue('tmd_hist_meta', null);
        if (meta && meta.v === 2) {
            const chunks = [];
            for (let i = 0; i < meta.chunks; i++) {
                const stored = await GM_getValue('tmd_hist_c' + i, []);
                chunks.push((Array.isArray(stored) ? stored : []).map(record => this.unpackRecord(record)).filter(Boolean));
            }
            this.applyChunks(chunks);
            this.legacyStore = false;
            if (this.history.length !== meta.count) {
                // A chunk went missing: use the old single value while it still exists.
                const raw = await GM_getValue('download_history', null);
                if (Array.isArray(raw) && raw.length) {
                    this.loadLegacy(raw);
                    await this.migrateLegacy();
                } else {
                    // The old copy is already released; keep whatever chunks survived
                    // and repair the count instead of wiping the library.
                    this.metaDirty = true;
                    await this.flushHistory();
                }
            } else {
                // The chunked copy is proven; free the old single 10 MB value.
                const legacy = await GM_getValue('download_history', null);
                if (legacy != null) await GM_setValue('download_history', []);
            }
        } else {
            const raw = await GM_getValue('download_history', []);
            this.loadLegacy(raw);
            await this.migrateLegacy();
        }
        const mergePhotos = await GM_getValue('merge_photos', true);
        this.mergePhotosEnabled = mergePhotos;
        this.saveHistoryFlag = await GM_getValue('save_history', true);
        this.autoBookmarkFlag = await GM_getValue('auto_bookmark', false);
        this.downloadSubfolderFlag = await GM_getValue('download_subfolder', false);
        this.gifFormat = await GM_getValue('gif_format', 'gif') === 'mp4' ? 'mp4' : 'gif';
        const photoFormat = await GM_getValue('photo_format', 'original');
        this.photoFormat = Object.hasOwn(Config.photoMime, photoFormat) ? photoFormat : 'original';
        this.shortcutEnabledFlag = await GM_getValue('shortcut_enabled', false);
        const concurrency = Number(await GM_getValue('max_concurrency', 3));
        this.maxConcurrency = Math.min(6, Math.max(1, Number.isFinite(concurrency) ? Math.round(concurrency) : 3));
        const padding = await GM_getValue('index_padding', Config.defaultIndexPadding);
        this.indexPadding = {
            enabled: padding?.enabled === true,
            width: Config.indexWidths.includes(padding?.width) ? padding.width : Config.defaultIndexPadding.width
        };
        this.filenamePattern = await GM_getValue('filename', Config.defaultFilename);
        this.shortcutKey = await GM_getValue('shortcut_key', 'D');
        this.theme = await GM_getValue('tmd_theme', 'light');
        this.lang = await GM_getValue('tmd_lang', 'zh');
        if (this.lang === 'auto') this.lang = 'zh';
        this.dedupeMedia = (await GM_getValue('dedupe_media', true)) !== false;
        this.showSensitive = (await GM_getValue('show_sensitive', false)) === true;
        const nameMax = Number(await GM_getValue('filename_max_length', Config.defaultFilenameMaxLength));
        this.filenameMaxLength = Number.isFinite(nameMax) && nameMax > 0 ? Math.round(nameMax) : Config.defaultFilenameMaxLength;
        const uiScale = Number(await GM_getValue('tmd_ui_scale', 100));
        this.uiScale = Config.uiScales.includes(uiScale) ? uiScale : 100;
        const thumbMode = await GM_getValue('tmd_thumb_mode', 'recent');
        this.thumbMode = ['auto', 'recent', 'off'].includes(thumbMode) ? thumbMode : 'recent';
        const badgeBg = await GM_getValue('tmd_badge_bg', 'white');
        this.badgeBg = ['white', 'transparent'].includes(badgeBg) ? badgeBg : 'white';
        this.photoOriginal = (await GM_getValue('tmd_photo_original', true)) !== false;
        const photoColumns = Number(await GM_getValue('tmd_photo_columns', Config.defaultPhotoColumns));
        this.photoColumns = Math.max(Config.photoColumnsMin,
            Number.isFinite(photoColumns) ? Math.round(photoColumns) : Config.defaultPhotoColumns);
        this.fullWidthContent = (await GM_getValue('tmd_fullwidth_content', false)) === true;
        this.fullWidthMedia = (await GM_getValue('tmd_fullwidth_media', true)) !== false;
        const mediaKeys = await GM_getValue('downloaded_media', []);
        this.downloadedMedia = new Set(Array.isArray(mediaKeys) ? mediaKeys : []);
        // Older records only carry a thumbnail url; reuse it so already saved files are known too.
        let learned = false;
        for (const item of this.history) if (this.rememberThumb(item)) learned = true;
        // Write back what the history taught us: the slug now lives in downloaded_media,
        // so tabs that cannot rebuild it from history still dedupe it next time.
        if (learned) this.scheduleMediaSave();
        this.watchRemoteHistory();
    }

    // Another tab adding a row only bumps the meta value; that is enough of a hint to
    // re-read the tail chunks the next time a download starts.
    watchRemoteHistory() {
        if (typeof GM_addValueChangeListener !== 'function') return;
        try {
            GM_addValueChangeListener('tmd_hist_meta', (name, oldValue, newValue, remote) => {
                if (!remote) return;
                this.remoteDirty = true;
            });
        } catch (error) {
            console.warn('[TMD] 无法监听历史记录变更：', error);
        }
        // Another tab finished a download: adopt its new per-file keys right away so
        // this tab's dedupe does not offer the same file again.
        try {
            GM_addValueChangeListener('downloaded_media', (name, oldValue, newValue, remote) => {
                if (!remote || !Array.isArray(newValue)) return;
                for (const key of newValue) if (typeof key === 'string' && key) this.downloadedMedia.add(key);
            });
        } catch (error) {
            console.warn('[TMD] 无法监听去重缓存变更：', error);
        }
    }

    // New rows always land in the tail chunks, so reading the last two is enough to
    // learn what another tab saved without reading all 60 chunks.
    async syncRecent() {
        if (!this.remoteDirty || this.legacyStore) return;
        this.remoteDirty = false;
        const meta = await GM_getValue('tmd_hist_meta', null);
        if (!meta || meta.v !== 2) return;
        const total = Math.max(0, Number(meta.chunks) || 0);
        for (let i = Math.max(0, total - 2); i < total; i++) {
            const stored = await GM_getValue('tmd_hist_c' + i, []);
            if (Array.isArray(stored) && stored.length) this.absorbChunk(i, stored);
        }
        // The per-file list is written by the same downloads, so adopt new keys too.
        const media = await GM_getValue('downloaded_media', []);
        if (Array.isArray(media)) {
            for (const key of media) if (typeof key === 'string' && key) this.downloadedMedia.add(key);
        }
    }

    // Rows that exist on disk but not in memory are adopted, so this tab stops
    // offering a download the other tab already finished.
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
        let learned = false;
        for (const record of fresh) {
            this.chunks[index].push(record);
            this.history.push(record);
            this.historyIds.add(record.id);
            this.idChunk.set(record.id, index);
            if (this.rememberThumb(record)) learned = true;
        }
        this.metaDirty = true;
        if (learned) this.scheduleMediaSave();
        return fresh.length;
    }

    // Union of what this tab wants to write and what is already stored, memory wins
    // on the same id so edits such as a backfilled thumbnail still land.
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

    mediaKeyFromUrl(url) {
        if (!url) return '';
        const name = String(url).split('?')[0].split('/').pop().split(':')[0];
        return name ? name.replace(/\.[a-z0-9]+$/i, '') : '';
    }

    // Every name a media item is known by: the API media_key (e.g. "3_123...") and the
    // file id in its URL slug (e.g. "GXabc"). Old records, the history thumbnail and
    // the public endpoint only ever carry the slug, so both are checked and both are
    // remembered — otherwise a file saved under one name looks new under the other.
    mediaKeys(media) {
        const keys = [];
        const apiKey = media?.media_key != null ? String(media.media_key).trim() : '';
        if (apiKey) keys.push(apiKey);
        const slug = this.mediaKeyFromUrl(media?.media_url_https);
        if (slug && !keys.includes(slug)) keys.push(slug);
        return keys;
    }

    mediaKey(media) {
        return this.mediaKeys(media)[0] || '';
    }

    hasMedia(key) {
        return !!key && this.downloadedMedia.has(String(key));
    }

    // History rows keep the post's first image as their thumbnail, and its file id is
    // the same slug the API returns for that photo. Rows that only got a thumbnail
    // later (details backfill, another tab, an import) used to stay invisible to
    // dedupe, so the same file could be downloaded again; every path that learns a
    // thumbnail now registers its slug as saved too.
    rememberThumb(record) {
        const key = record?.thumb ? this.mediaKeyFromUrl(record.thumb) : '';
        if (!key || this.downloadedMedia.has(key)) return false;
        this.downloadedMedia.add(key);
        return true;
    }

    isMediaSaved(media) {
        return this.mediaKeys(media).some(key => this.downloadedMedia.has(key));
    }

    markMedia(keys) {
        let changed = false;
        for (const raw of keys) {
            const key = raw != null ? String(raw) : '';
            if (key && !this.downloadedMedia.has(key)) {
                this.downloadedMedia.add(key);
                changed = true;
            }
        }
        if (changed) this.scheduleMediaSave();
    }

    // One timer at a time, started by the first unsaved key. A steady stream of
    // finished downloads used to reset the timer each time, so nothing was written
    // for the whole run and closing the tab lost every key from it.
    scheduleMediaSave() {
        if (this.mediaSaveTimer) return;
        this.mediaSaveTimer = setTimeout(() => {
            this.mediaSaveTimer = null;
            this.saveMedia().catch(error => console.warn('[TMD] 保存去重缓存失败：', error));
        }, 800);
    }

    flushMedia() {
        if (this.mediaSaveTimer) {
            clearTimeout(this.mediaSaveTimer);
            this.mediaSaveTimer = null;
        }
        return this.saveMedia();
    }

    saveMedia() {
        // Writes run one after another; each snapshots the live set when its turn comes,
        // so keys added while a write is in flight land in the next write.
        const run = async () => {
            let keys = [...this.downloadedMedia];
            // Merge with what is already stored: a second tab would otherwise replace the
            // whole list with its own snapshot and drop the files saved in the other tab.
            const stored = await GM_getValue('downloaded_media', []);
            if (Array.isArray(stored) && stored.length) {
                const known = new Set(keys);
                for (const key of stored) {
                    if (typeof key !== 'string' || !key || known.has(key)) continue;
                    keys.push(key);
                    known.add(key);
                    this.downloadedMedia.add(key);
                }
            }
            // Keep the stored value bounded; the oldest keys are dropped first.
            if (keys.length > 120000) keys = keys.slice(-120000);
            await GM_setValue('downloaded_media', keys);
        };
        this.mediaSaveChain = (this.mediaSaveChain || Promise.resolve()).then(run, run);
        return this.mediaSaveChain;
    }

    async setSetting(key, value) {
        await GM_setValue(key, value);
        if (key === 'merge_photos') this.mergePhotosEnabled = value;
        if (key === 'save_history') this.saveHistoryFlag = value;
        if (key === 'auto_bookmark') this.autoBookmarkFlag = value;
        if (key === 'download_subfolder') this.downloadSubfolderFlag = value;
        if (key === 'gif_format') this.gifFormat = value;
        if (key === 'photo_format') this.photoFormat = value;
        if (key === 'shortcut_enabled') this.shortcutEnabledFlag = value;
        if (key === 'index_padding') this.indexPadding = value;
        if (key === 'filename') this.filenamePattern = value;
        if (key === 'shortcut_key') this.shortcutKey = value;
        if (key === 'tmd_theme') this.theme = value;
        if (key === 'tmd_lang') this.lang = value;
        if (key === 'tmd_ui_scale') {
            const scale = Number(value);
            this.uiScale = Config.uiScales.includes(scale) ? scale : 100;
        }
        if (key === 'tmd_thumb_mode') {
            this.thumbMode = ['auto', 'recent', 'off'].includes(value) ? value : 'recent';
        }
        if (key === 'tmd_badge_bg') {
            this.badgeBg = ['white', 'transparent'].includes(value) ? value : 'white';
        }
        if (key === 'tmd_photo_original') this.photoOriginal = value === true;
        if (key === 'tmd_photo_columns') {
            const n = Number(value);
            this.photoColumns = Math.max(Config.photoColumnsMin,
                Number.isFinite(n) ? Math.round(n) : Config.defaultPhotoColumns);
        }
        if (key === 'tmd_fullwidth_content') this.fullWidthContent = value === true;
        if (key === 'tmd_fullwidth_media') this.fullWidthMedia = value !== false;
        if (key === 'dedupe_media') this.dedupeMedia = value;
        if (key === 'show_sensitive') this.showSensitive = value === true;
        if (key === 'filename_max_length') {
            const n = Number(value);
            this.filenameMaxLength = Number.isFinite(n) && n > 0 ? Math.round(n) : Config.defaultFilenameMaxLength;
        }
        if (key === 'max_concurrency') this.maxConcurrency = value;
    }

    // ---- history storage ----
    // Records are packed as arrays: field names cost ~50 bytes a row, and the shared
    // pbs prefix another 31. The rows live in 1,000-row chunks, so an append rewrites
    // one ~120 KB chunk instead of the whole 10 MB list.
    packThumb(url) {
        if (!url) return null;
        const prefix = 'https://pbs.twimg.com/media/';
        return url.startsWith(prefix) ? url.slice(prefix.length) : url;
    }

    unpackThumb(value) {
        if (!value) return '';
        return value.includes('://') || value.startsWith('data:') ? value : 'https://pbs.twimg.com/media/' + value;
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
        if (typeof record === 'string' || typeof record === 'number') return { id: String(record), time: null };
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

    loadLegacy(raw) {
        this.history = [];
        this.historyIds = new Set();
        this.chunks = [];
        this.idChunk.clear();
        for (const entry of Array.isArray(raw) ? raw : []) {
            const item = typeof entry === 'string' || typeof entry === 'number'
                ? { id: String(entry), time: null }
                : (entry && typeof entry === 'object' ? { ...entry } : null);
            if (!item || item.id == null || item.id === '') continue;
            item.id = String(item.id);
            if (this.historyIds.has(item.id)) continue;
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
        for (let i = 0; i < this.history.length; i += this.historyChunkSize) {
            chunks.push(this.history.slice(i, i + this.historyChunkSize));
        }
        try {
            for (let i = 0; i < chunks.length; i++) {
                await GM_setValue('tmd_hist_c' + i, chunks[i].map(item => this.packRecord(item)));
            }
            await GM_setValue('tmd_hist_meta', {
                v: 2, size: this.historyChunkSize, chunks: chunks.length, count: this.history.length
            });
            this.chunks = chunks;
            this.idChunk.clear();
            this.chunks.forEach((chunk, index) => chunk.forEach(item => this.idChunk.set(String(item.id), index)));
            this.legacyStore = false;
            this.legacyDirty = false;
            this.dirtyChunks.clear();
            this.metaDirty = false;
        } catch (error) {
            // Keep the single value as the source of truth and retry on the next load.
            this.chunks = [];
            this.idChunk.clear();
            this.legacyStore = true;
            console.warn('[TMD] 历史记录分块迁移失败，暂用旧的单键存储：', error);
        }
    }

    appendRecord(record) {
        const id = String(record.id);
        if (!id || this.historyIds.has(id)) return false;
        let index = this.chunks.length - 1;
        if (index < 0 || this.chunks[index].length >= this.historyChunkSize) {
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
        if (this.rememberThumb(record)) this.scheduleMediaSave();
        return true;
    }

    markDirty(id) {
        const index = this.idChunk.get(String(id));
        if (index == null) return;
        this.dirtyChunks.add(index);
        this.metaDirty = true;
        this.legacyDirty = true;
        this.scheduleFlush();
    }

    scheduleFlush() {
        if (!this.batching || this.flushTimer) return;
        this.flushTimer = setTimeout(() => {
            this.flushTimer = null;
            this.flushHistory().catch(() => {});
        }, 1500);
    }

    beginBatch() {
        this.batching = true;
    }

    async endBatch() {
        this.batching = false;
        await this.flushHistory();
    }

    // Every write goes through one chain, so an older snapshot can never finish last
    // and overwrite a newer one.
    flushHistory() {
        this.flushChain = this.flushChain.then(() => this.flushNow(), () => this.flushNow());
        return this.flushChain;
    }

    async flushNow() {
        clearTimeout(this.flushTimer);
        this.flushTimer = null;
        if (this.legacyStore) {
            if (!this.legacyDirty) return;
            const payload = this.toStored();
            this.legacyDirty = false;
            this.metaDirty = false;
            try {
                await GM_setValue('download_history', payload);
            } catch (error) {
                this.legacyDirty = true;
                throw error;
            }
            return;
        }
        for (const index of [...this.dirtyChunks]) {
            // Snapshot first and clear the flag before awaiting: an add that lands while
            // the write is in flight marks the chunk dirty again instead of being lost.
            const rows = (this.chunks[index] || []).map(item => this.packRecord(item));
            this.dirtyChunks.delete(index);
            try {
                // Read-modify-write: keep whatever another tab appended to this chunk
                // since this tab loaded it, otherwise that row is silently dropped.
                const stored = await GM_getValue('tmd_hist_c' + index, []);
                const payload = this.mergeChunkRows(index, rows, Array.isArray(stored) ? stored : []);
                await GM_setValue('tmd_hist_c' + index, payload);
            } catch (error) {
                this.dirtyChunks.add(index);
                throw error;
            }
        }
        if (!this.dirtyChunks.size) this.removedIds.clear();
        if (this.metaDirty && !this.dirtyChunks.size) {
            const meta = {
                v: 2, size: this.historyChunkSize, chunks: this.chunks.length, count: this.history.length
            };
            this.metaDirty = false;
            try {
                await GM_setValue('tmd_hist_meta', meta);
            } catch (error) {
                this.metaDirty = true;
                throw error;
            }
        }
    }

    async addHistory(infoObj) {
        if (!infoObj || infoObj.id == null || infoObj.id === '') return;
        if (!this.appendRecord({ ...infoObj, time: Date.now() })) return;
        if (this.batching) this.scheduleFlush();
        else await this.flushHistory();
    }

    isDownloaded(statusId) {
        return this.historyIds.has(String(statusId));
    }

    async clearHistory() {
        await this.flushChain.catch(() => {});
        clearTimeout(this.flushTimer);
        this.flushTimer = null;
        const meta = await GM_getValue('tmd_hist_meta', null);
        const count = Math.max(Number(meta?.chunks) || 0, this.chunks.length);
        for (let i = 0; i < count; i++) await GM_setValue('tmd_hist_c' + i, []);
        await GM_setValue('tmd_hist_meta', { v: 2, size: this.historyChunkSize, chunks: 0, count: 0 });
        await GM_setValue('download_history', []);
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
        // Keep the id out of the union merge until this write lands.
        this.removedIds.add(key);
        this.metaDirty = true;
        this.legacyDirty = true;
        await this.flushHistory();
    }

    async saveHistory() {
        await this.flushHistory();
    }

    // Export stays in the old readable shape; storage uses the compact arrays above.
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
            const source = typeof entry === 'string' ? { id: entry, time: null } : entry;
            if (!source || typeof source !== 'object' || source.id == null || source.id === '') continue;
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
                for (const key of ['user', 'type', 'postTime', 'thumb', 'size']) {
                    if (source[key] != null) patch[key] = source[key];
                }
                if (source.time != null) patch.time = source.time;
                Object.assign(existing, patch);
                if (patch.thumb && this.rememberThumb(existing)) this.scheduleMediaSave();
                this.markDirty(id);
                enriched++;
            }
        }
        return { added, enriched, total: this.history.length };
    }
}

// Fills in thumbnail, user, type and post time for history items that only store a tweet id.
// Only the rows shown in the download log are looked up, and the result is saved for later.
class HistoryDetails {
    constructor(storage) {
        this.storage = storage;
        this.queue = [];
        this.pending = new Set();
        this.active = 0;
        this.maxActive = 2;
        this.saveTimer = null;
        // Lookups are capped so the download log stays below the X API rate limit.
        this.limit = 450;
        this.windowMs = 15 * 60 * 1000;
        this.stamps = [];
        this.onPause = null;
        // Shared with every other open tab, so the cap applies once, not per tab.
        this.shared = null;
        // Queue built by "backfill this page"; it is stored, so closing the tab and
        // coming back later continues where it stopped instead of starting over.
        this.backlog = [];
        this.backlogCap = 1000;
        this.backlogRetry = new Map();
        this.backlogRunning = false;
        this.backlogStopped = false;
        this.backlogGapMs = 1200;
        this.saveBacklogTimer = null;
        this.missTtl = 7 * 24 * 3600 * 1000;
        this.onProgress = null;
        this.onItemUpdate = null;
        this.backlogFlushBound = false;
        // Set while a lookup is waiting for the shared 15 minute window; other panels show it.
        this.pausedMs = null;
    }

    async loadBacklog() {
        let ids = [];
        try {
            const raw = await GM_getValue('tmd_backfill_backlog', null);
            const stored = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.ids) ? raw.ids : []);
            ids = stored.filter(id => typeof id === 'string' && id);
        } catch (error) {
            ids = [];
        }
        this.backlog = ids.slice(0, this.backlogCap);
        if (!this.backlogFlushBound) {
            this.backlogFlushBound = true;
            // An immediate write on unload keeps the pending timeout from being lost.
            window.addEventListener('pagehide', () => GM_setValue('tmd_backfill_backlog', this.backlog));
        }
        this.emitProgress();
    }

    saveBacklog() {
        clearTimeout(this.saveBacklogTimer);
        this.saveBacklogTimer = setTimeout(() => {
            GM_setValue('tmd_backfill_backlog', this.backlog.slice(0, this.backlogCap));
        }, 600);
    }

    emitProgress(added = 0) {
        this.onProgress?.({
            remaining: this.backlog.length,
            running: this.backlogRunning,
            stopped: this.backlogStopped,
            added
        });
    }

    // Adds the rows of the page in front of the user to the resumable queue.
    queueItems(items) {
        const known = new Set(this.backlog);
        for (const id of this.pending) known.add(id);
        let added = 0;
        for (const item of items) {
            if (this.backlog.length >= this.backlogCap) break;
            const id = String(item.id);
            if (!id || item.thumb || known.has(id)) continue;
            if (item.noDetailTime && Date.now() - item.noDetailTime < this.missTtl) continue;
            this.backlog.push(id);
            known.add(id);
            added++;
        }
        if (added) {
            this.saveBacklog();
            this.startBacklog();
        }
        this.emitProgress(added);
        return added;
    }

    startBacklog() {
        this.backlogStopped = false;
        if (this.backlogRunning || !this.backlog.length) {
            this.emitProgress();
            return;
        }
        this.backlogRunning = true;
        this.emitProgress();
        this.runBacklog();
    }

    stopBacklog() {
        this.backlogStopped = true;
        this.backlogRunning = false;
        this.emitProgress();
    }

    async runBacklog() {
        while (!this.backlogStopped && this.backlog.length) {
            const id = this.backlog[0];
            const item = this.storage.history.find(entry => String(entry.id) === id);
            // Gone, already complete, or recently known to be unavailable: skip it.
            if (!item || item.thumb || (item.noDetailTime && Date.now() - item.noDetailTime < this.missTtl)) {
                this.backlog.shift();
                this.saveBacklog();
                this.emitProgress();
                continue;
            }
            await this.run({ item, onUpdate: updated => this.onItemUpdate?.(updated) });
            this.backlog.shift();
            // Neither filled in nor marked unavailable: a transient error, keep it for another pass.
            if (!item.thumb && !item.noDetailTime) {
                const tries = (this.backlogRetry.get(id) || 0) + 1;
                if (tries <= 2) {
                    this.backlogRetry.set(id, tries);
                    this.backlog.push(id);
                } else {
                    this.backlogRetry.delete(id);
                }
            } else {
                this.backlogRetry.delete(id);
            }
            this.saveBacklog();
            this.emitProgress();
            if (this.backlog.length) await BgSleep.sleep(this.backlogGapMs);
        }
        this.backlogRunning = false;
        this.emitProgress();
    }

    request(item, onUpdate) {
        const recentlyMissed = item.noDetailTime && Date.now() - item.noDetailTime < this.missTtl;
        if (item.thumb || recentlyMissed || this.pending.has(item.id)) return false;
        if (this.backlog.includes(String(item.id))) return false;
        this.pending.add(item.id);
        this.queue.push({ item, onUpdate });
        this.pump();
        return true;
    }
    pump() {
        while (this.active < this.maxActive && this.queue.length) {
            const task = this.queue.shift();
            this.active++;
            this.run(task).finally(() => {
                this.active--;
                this.pending.delete(task.item.id);
                this.pump();
            });
        }
    }
    async run({ item, onUpdate }) {
        let patch = null;
        let missed = false;
        await this.waitForSlot();
        try {
            const tweet = await TwitterAPI.fetchTweetJson(item.id);
            const legacy = tweet?.legacy;
            if (legacy) {
                const medias = legacy.extended_entities?.media || legacy.entities?.media || [];
                const user = tweet.core?.user_results?.result?.legacy;
                patch = {
                    user: user?.name || '-',
                    type: medias.length > 1 ? 'Gallery' : (medias[0]?.type || '').replace('animated_', '') || '-',
                    postTime: new Date(legacy.created_at).getTime(),
                    thumb: medias[0]?.media_url_https ? medias[0].media_url_https + ':thumb' : ''
                };
            } else {
                // Deleted, protected or otherwise unavailable: try again after a week.
                missed = true;
            }
        } catch (error) {
            // Network error or rate limit: keep the item unchanged so it is retried later.
            await BgSleep.sleep(3000);
        }
        if (patch) {
            Object.assign(item, patch, { noDetailTime: undefined });
            this.storage.markDirty(item.id);
            // The lookup just supplied the missing thumbnail: its file id is now known
            // to be saved, so register it before the row is flushed.
            if (patch.thumb && this.storage.rememberThumb(item)) this.storage.scheduleMediaSave();
        }
        if (missed) {
            item.noDetailTime = Date.now();
            this.storage.markDirty(item.id);
        }
        if (patch || missed) this.scheduleSave();
        // Pace the lookups so a page of 100 rows stays well below the API limit.
        // Slight random jitter keeps the cadence from looking like a fixed timer.
        await BgSleep.sleep(250 + Math.floor(Math.random() * 200));
        onUpdate?.(item);
    }
    // Waits until this 15 minute window has room for another lookup.
    async waitForSlot() {
        while (true) {
            // The window is shared with the other tabs, so the cap is never multiplied.
            if (this.shared && this.shared.enabled) {
                const wait = this.shared.takeSlot();
                if (!wait) {
                    this.pausedMs = null;
                    this.onPause?.(null);
                    return;
                }
                this.pausedMs = wait;
                this.onPause?.(wait);
                await BgSleep.sleep(Math.min(wait + 500, 30000));
                continue;
            }
            const now = Date.now();
            this.stamps = this.stamps.filter(stamp => now - stamp < this.windowMs);
            if (this.stamps.length < this.limit) {
                this.stamps.push(now);
                this.pausedMs = null;
                this.onPause?.(null);
                return;
            }
            const wait = this.stamps[0] + this.windowMs - now;
            this.pausedMs = wait;
            this.onPause?.(wait);
            await BgSleep.sleep(Math.min(wait + 500, 30000));
        }
    }
    scheduleSave() {
        clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => this.storage.saveHistory(), 2000);
    }
}


class TwitterAPI {
    // Lightweight public endpoint: no account quota, works while logged out.
    static syndicationToken(statusId) {
        return ((Number(statusId) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
    }

    static async fetchSyndication(statusId) {
        const url = `https://cdn.syndication.twimg.com/tweet-result?id=${statusId}`
            + `&lang=en&token=${this.syndicationToken(statusId)}`;
        const data = await new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                timeout: 15000,
                onload: response => {
                    try {
                        resolve(JSON.parse(response.responseText));
                    } catch (error) {
                        reject(error);
                    }
                },
                onerror: () => reject(new Error('syndication_failed')),
                ontimeout: () => reject(new Error('syndication_timeout'))
            });
        });
        if (!data || !data.id_str) return null;
        const rawMedia = (data.mediaDetails && data.mediaDetails.length)
            ? data.mediaDetails
            : (data.photos || []).map(photo => ({ type: 'photo', media_url_https: photo.url }));
        const media = rawMedia
            .filter(item => item && (item.media_url_https || item.url))
            .map(item => ({
                type: item.type || 'photo',
                media_key: item.media_key,
                media_url_https: item.media_url_https || item.url,
                video_info: item.video_info
            }));
        // Reshaped to look like the GraphQL payload so every caller keeps working.
        return {
            legacy: {
                created_at: data.created_at,
                favorite_count: data.favorite_count || 0,
                full_text: data.text || '',
                extended_entities: { media }
            },
            core: {
                user_results: {
                    result: {
                        legacy: {
                            name: data.user?.name || '',
                            screen_name: data.user?.screen_name || ''
                        }
                    }
                }
            }
        };
    }

    // GraphQL first, syndication as the fallback when the account cookie is stale
    // or the response carries no tweet.
    static async fetchTweetJson(status_id) {
        try {
            const tweet = await this.fetchTweetJsonGql(status_id);
            if (tweet?.legacy) return tweet;
        } catch (error) {
            console.warn('[TMD] GraphQL lookup failed, retrying via syndication:', error?.message || error);
        }
        return this.fetchSyndication(status_id);
    }

    static async fetchTweetJsonGql(status_id) {
        const cookies = Utils.getCookie();
        let url = encodeURI(`https://${location.hostname}/i/api/graphql/2ICDjqPd81tulZcYrtpTuQ/TweetResultByRestId?variables=${JSON.stringify({
            tweetId: status_id,
            with_rux_injections: false,
            includePromotedContent: true,
            withCommunity: true,
            withQuickPromoteEligibilityTweetFields: true,
            withBirdwatchNotes: true,
            withVoice: true,
            withV2Timeline: true
        })}&features=${JSON.stringify({
            "articles_preview_enabled": true,
            "c9s_tweet_anatomy_moderator_badge_enabled": true,
            "communities_web_enable_tweet_community_results_fetch": false,
            "creator_subscriptions_quote_tweet_preview_enabled": false,
            "creator_subscriptions_tweet_preview_api_enabled": false,
            "freedom_of_speech_not_reach_fetch_enabled": true,
            "graphql_is_translatable_rweb_tweet_is_translatable_enabled": true,
            "longform_notetweets_consumption_enabled": false,
            "longform_notetweets_inline_media_enabled": true,
            "longform_notetweets_rich_text_read_enabled": false,
            "premium_content_api_read_enabled": false,
            "profile_label_improvements_pcf_label_in_post_enabled": true,
            "responsive_web_edit_tweet_api_enabled": false,
            "responsive_web_enhance_cards_enabled": false,
            "responsive_web_graphql_exclude_directive_enabled": false,
            "responsive_web_graphql_skip_user_profile_image_extensions_enabled": false,
            "responsive_web_graphql_timeline_navigation_enabled": false,
            "responsive_web_grok_analysis_button_from_backend": false,
            "responsive_web_grok_analyze_button_fetch_trends_enabled": false,
            "responsive_web_grok_analyze_post_followups_enabled": false,
            "responsive_web_grok_image_annotation_enabled": false,
            "responsive_web_grok_share_attachment_enabled": false,
            "responsive_web_grok_show_grok_translated_post": false,
            "responsive_web_jetfuel_frame": false,
            "responsive_web_media_download_video_enabled": false,
            "responsive_web_twitter_article_tweet_consumption_enabled": true,
            "rweb_tipjar_consumption_enabled": true,
            "rweb_video_screen_enabled": false,
            "standardized_nudges_misinfo": true,
            "tweet_awards_web_tipping_enabled": false,
            "tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled": true,
            "tweetypie_unmention_optimization_enabled": false,
            "verified_phone_label_enabled": false,
            "view_counts_everywhere_api_enabled": true
        })}`);

        let headers = {
            'authorization': Config.AUTH_TOKEN,
            'x-twitter-active-user': 'yes',
            'x-twitter-client-language': cookies.lang || 'en'
        };

        if (cookies.ct0) headers['x-csrf-token'] = cookies.ct0;
        if (cookies.gt) headers['x-guest-token'] = cookies.gt;

        let res = await fetch(url, { headers });
        if (!res.ok) throw new Error("API Fetch Failed");

        let tweet_detail = await res.json();
        return tweet_detail.data?.tweetResult?.result?.tweet || tweet_detail.data?.tweetResult?.result;
    }

}


class AnimatedGif {
    // Return a local color table and one palette index per pixel.
    static indexFrame(rgba) {
        const histogram = new Map();
        const pixels = new Uint8Array(rgba.length / 4);
        const bins = new Uint16Array(pixels.length);
        for (let p = 0; p < pixels.length; p++) {
            const i = p * 4;
            const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
            const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
            bins[p] = key;
            let bin = histogram.get(key);
            if (!bin) {
                bin = { key, rgb: [0, 0, 0], count: 0 };
                histogram.set(key, bin);
            }
            bin.rgb[0] += r;
            bin.rgb[1] += g;
            bin.rgb[2] += b;
            bin.count++;
        }
        const colors = [...histogram.values()];
        for (const color of colors) color.rgb = color.rgb.map(sum => sum / color.count);
        const palette = new Uint8Array(256 * 3);
        const lookup = new Uint8Array(32768);
        let entries = 0;
        function partition(group, depth) {
            if (group.length === 1 || depth === 8) {
                const sums = [0, 0, 0];
                let count = 0;
                for (const color of group) {
                    lookup[color.key] = entries;
                    count += color.count;
                    for (let c = 0; c < 3; c++) sums[c] += color.rgb[c] * color.count;
                }
                palette.set(sums.map(sum => Math.round(sum / count)), entries++ * 3);
                return;
            }
            const low = [255, 255, 255], high = [0, 0, 0];
            for (const { rgb } of group) {
                for (let c = 0; c < 3; c++) {
                    low[c] = Math.min(low[c], rgb[c]);
                    high[c] = Math.max(high[c], rgb[c]);
                }
            }
            const ranges = high.map((value, c) => value - low[c]);
            const channel = ranges.indexOf(Math.max(...ranges));
            group.sort((a, b) => a.rgb[channel] - b.rgb[channel]);
            const mid = group.length >> 1;
            partition(group.slice(0, mid), depth + 1);
            partition(group.slice(mid), depth + 1);
        }
        partition(colors, 0);
        for (let p = 0; p < pixels.length; p++) pixels[p] = lookup[bins[p]];
        return { palette, pixels };
    }

    static compress(pixels) {
        const clear = 256, end = 257;
        const dictionary = new Map();
        let next = 258, width = 9;
        const packed = new Uint8Array(pixels.length * 2 + 8);
        let length = 0, buffer = 0, bits = 0;
        function emit(code) {
            buffer |= code << bits;
            bits += width;
            while (bits >= 8) {
                packed[length++] = buffer & 255;
                buffer >>>= 8;
                bits -= 8;
            }
        }
        emit(clear);
        let prefix = pixels[0];
        for (let i = 1; i < pixels.length; i++) {
            const symbol = pixels[i];
            const key = prefix * 256 + symbol;
            const match = dictionary.get(key);
            if (match !== undefined) {
                prefix = match;
                continue;
            }
            emit(prefix);
            if (next < 4096) {
                dictionary.set(key, next++);
                if (next > (1 << width) && width < 12) width++;
            } else {
                emit(clear);
                dictionary.clear();
                next = 258;
                width = 9;
            }
            prefix = symbol;
        }
        emit(prefix);
        if (next === (1 << width) && width < 12) width++;
        emit(end);
        if (bits) packed[length++] = buffer & 255;
        // GIF image data uses length-prefixed blocks of up to 255 bytes.
        const blocks = new Uint8Array(2 + length + Math.ceil(length / 255));
        blocks[0] = 8;
        let offset = 1;
        for (let start = 0; start < length; start += 255) {
            const chunk = packed.subarray(start, Math.min(start + 255, length));
            blocks[offset++] = chunk.length;
            blocks.set(chunk, offset);
            offset += chunk.length;
        }
        return blocks;
    }

    static waitForVideo(video, event, update) {
        return new Promise((resolve, reject) => {
            const finish = error => {
                clearTimeout(timer);
                video.removeEventListener(event, ready);
                video.removeEventListener('error', failed);
                if (error) reject(error);
                else resolve();
            };
            const ready = () => finish();
            const failed = () => finish(new Error('GIF video decoding failed'));
            const timer = setTimeout(() => finish(new Error('GIF video decoding timed out')), 30000);
            video.addEventListener(event, ready);
            video.addEventListener('error', failed);
            try { update(); } catch (error) { finish(error); }
        });
    }

    static async fromBlob(source) {
        if (/^GIF8[79]a$/.test(await source.slice(0, 6).text())) return source.slice(0, source.size, 'image/gif');
        const video = document.createElement('video');
        const url = URL.createObjectURL(source);
        try {
            video.preload = 'auto';
            video.muted = true;
            await this.waitForVideo(video, 'loadeddata', () => { video.src = url; });
            const { videoWidth: w, videoHeight: h, duration } = video;
            if (!w || !h || w > 65535 || h > 65535 || !Number.isFinite(duration) || duration <= 0)
                throw new Error('Invalid GIF source dimensions or duration');
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            const size = [w & 255, w >> 8, h & 255, h >> 8];
            const parts = ['GIF89a', Uint8Array.from([...size, 0x70, 0, 0, 0x21, 0xff, 11]),
                           'NETSCAPE2.0', Uint8Array.of(3, 1, 0, 0, 0)];
            const frames = Math.max(1, Math.round(duration * 15));
            for (let i = 0; i < frames; i++) {
                const time = i * duration / frames;
                if (i) await this.waitForVideo(video, 'seeked', () => { video.currentTime = time; });
                ctx.drawImage(video, 0, 0);
                const { palette, pixels } = this.indexFrame(ctx.getImageData(0, 0, w, h).data);
                const delay = Math.max(1, Math.round((i + 1) * duration * 100 / frames) - Math.round(time * 100));
                parts.push(Uint8Array.from([0x21, 0xf9, 4, 4, delay & 255, delay >> 8, 0, 0,
                                            0x2c, 0, 0, 0, 0, ...size, 0x87]), palette, this.compress(pixels));
            }
            parts.push(Uint8Array.of(0x3b));
            return new Blob(parts, { type: 'image/gif' });
        } finally {
            video.removeAttribute('src');
            video.load();
            URL.revokeObjectURL(url);
        }
    }
}

class DownloadQueue {
    constructor(storage) {
        this.storage = storage;
        this.tasks = [];
        this.thread = 0;
        this.max_thread = 3;
        this.running = 0;
        this.failed = [];
        this.onChange = null;
        this.lastNotify = 0;
        this.consecutiveFails = 0;
        this.autoLimited = false;
        this.onAutoLimit = null;
        // Set by the app: downloads running in other tabs count against the same limit.
        this.shared = null;
    }

    // Concurrency actually in use: repeated failures drop it to a single thread,
    // and other tabs take their share of the configured limit first.
    limit() {
        if (this.autoLimited) return 1;
        const others = this.shared ? this.shared.otherRunning() : 0;
        return Math.max(1, this.max_thread - others);
    }

    noteSuccess() {
        this.consecutiveFails = 0;
        if (this.autoLimited) {
            this.autoLimited = false;
            this.onAutoLimit?.(false);
        }
    }

    noteFailure() {
        this.consecutiveFails++;
        if (!this.autoLimited && this.consecutiveFails >= 3) {
            this.autoLimited = true;
            this.onAutoLimit?.(true);
        }
    }

    setConcurrency(value) {
        const limit = Number(value);
        this.max_thread = Math.min(6, Math.max(1, Number.isFinite(limit) ? Math.round(limit) : 3));
        while (this.thread < this.limit() && this.tasks.length > 0) {
            this.thread++;
            this.next();
        }
    }

    notify() {
        this.onChange?.({ running: this.running, queued: this.tasks.length, failed: this.failed.length, limited: this.autoLimited });
        // Tell the other tabs how many slots this one is using.
        this.shared?.publish(this.running);
    }

    notifyThrottled() {
        const now = Date.now();
        if (now - this.lastNotify < 400) return;
        this.lastNotify = now;
        this.notify();
    }

    retryFailed() {
        const items = this.failed.splice(0);
        for (const item of items) this.add({ ...item.task, retry: 0, percent: 0 });
        this.notify();
    }

    clearFailed() {
        this.failed = [];
        this.notify();
    }

    add(task) {
        this.tasks.push(task);
        if (this.thread < this.limit()) {
            this.thread++;
            this.next();
        } else {
            this.notify();
        }
    }

    async next() {
        // Stop surplus loops while the queue is limited to a single thread.
        if (this.thread > this.limit()) {
            this.thread--;
            this.notify();
            return;
        }
        if (this.tasks.length === 0) {
            this.thread--;
            this.notify();
            return;
        }
        let task = this.tasks.shift();
        this.running++;
        this.notify();
        try {
            await this.start(task);
        } finally {
            this.running--;
            this.notify();
        }
        this.next();
    }

    trackProgress(task, event) {
        if (!event || !event.lengthComputable || !event.total) return;
        task.percent = Math.min(99, Math.round(event.loaded / event.total * 100));
        this.notifyThrottled();
    }

    start(task) {
        if (task.saveAsGif || task.photoFormat || task.collectSource) return this.startWithBlob(task, this.storage.downloadSubfolderFlag);
        return this.storage.downloadSubfolderFlag
            ? this.startWithGMDownload(task)
        : this.startWithBlob(task);
    }

    startWithGMDownload(task) {
        return new Promise(resolve => {
            GM_download({
                url: task.url,
                name: task.name,
                onprogress: event => this.trackProgress(task, event),
                onload: () => { this.noteSuccess(); task.onload(); resolve(); },
                onerror: r => { this.retryOrFail(task, r); resolve(); },
                ontimeout: r => { this.retryOrFail(task, r); resolve(); }
            });
        });
    }

    startWithBlob(task, saveToSubfolder = false) {
        return new Promise(resolve => {
            let finished = false;

            const fail = error => {
                if (finished) return;
                finished = true;

                console.error('[TMD] Download failed:', error);
                this.retryOrFail(task, error);
                resolve();
            };

            GM_xmlhttpRequest({
                method: 'GET',
                url: task.url,
                responseType: 'blob',
                timeout: 120000,

                onprogress: event => this.trackProgress(task, event),

                onload: async response => {
                    if (
                        response.status < 200 ||
                        response.status >= 300 ||
                        !response.response || typeof response.response.size !== 'number'
                    ) {
                        fail({
                            error: 'blob_fetch_failed',
                            status: response.status
                        });
                        return;
                    }

                    try {
                        let blob = response.response;
                        if (task.saveAsGif) blob = await AnimatedGif.fromBlob(blob);
                        if (task.photoFormat) blob = await Utils.convertPhoto(blob, task.photoFormat);
                        await this.saveBlob(blob, task.name, saveToSubfolder);
                        finished = true;
                        this.noteSuccess();
                        const knownSize = task.collectSource || task.saveAsGif || task.photoFormat;
                        task.onload(knownSize ? blob.size : 0, task.collectSource ? response.response : undefined);
                        resolve();
                    } catch (error) {
                        fail(error);
                    }
                },

                onerror: fail,
                ontimeout: fail
            });
        });
    }

    async saveBlob(blob, name, saveToSubfolder = false) {
        if (saveToSubfolder) {
            await new Promise((done, reject) => GM_download({
                url: blob, name, onload: done, onerror: reject, ontimeout: reject
            }));
            return;
        }
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = name;
        link.style.display = 'none';

        try {
            document.documentElement.appendChild(link);
            link.click();
        } finally {
            link.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
        }
    }

    retryOrFail(task, error) {
        // Cancelling the browser's save dialog is a user choice, not a failure:
        // no retry, nothing added to the failed list.
        const cancelled = error && (error.details?.current === 'USER_CANCELED' || error.error === 'USER_CANCELED');
        if (cancelled) {
            console.info('[TMD] Download cancelled by user:', task.name);
            task.oncancel?.();
            this.notify();
            return;
        }
        task.retry = (task.retry || 0) + 1;
        if (!task.saveAsGif && !task.photoFormat && task.retry <= 2) {
            this.tasks.push(task);
            this.notify();
            return;
        }
        // Only final failures count: three files dying in a row drop the queue to one thread.
        this.noteFailure();
        task.onerror(error);
        this.failed.push({
            name: task.name,
            error: (error && (error.error || error.message || error.status)) || 'ERROR',
            task
        });
        if (this.failed.length > 50) this.failed.shift();
        this.notify();
    }
}

class UIManager {
    constructor(app) {
        this.app = app;
        this.lang = this.getLang();
        // Rows currently drawn, so a finished backfill can refresh its own cell.
        this.rowFillers = new Map();
        // Thumbnails are fetched only for rows that scroll into view.
        this.thumbObserver = null;
        this.thumbLoaders = new Map();
    }

    injectCSS() {
        document.head.insertAdjacentHTML('beforeend', `<style>${Config.media_btn_css}${Config.modal_structure_css}${Config.history_log_css}${Config.settings_form_css}</style>`);
    }

    // Scale comes from one CSS variable, so the dialog, the status capsule and the
    // batch panel stay consistent instead of drifting apart.
    applyScale() {
        const scale = (this.app.storage.uiScale || 100) / 100;
        document.documentElement.style.setProperty('--tmd-scale', String(scale));
    }

    // Download badges can keep the translucent white pill or drop it for an
    // icon-only look, on both the media page and picture corners.
    applyBadgeBg() {
        document.documentElement.classList.toggle(
            'tmd-badge-transparent',
            (this.app.storage.badgeBg || 'white') === 'transparent'
        );
    }

    async registerHistoryMenu() {
        const storageKey = 'tmd_show_history_button';
        let visible = await GM_getValue(storageKey, true);
        let menuId;

        GM_addStyle(`
            html.tmd-hide-history-btn .tmd-history-btn {
                display: none !important;
            }
        `);

        const updateMenu = () => {
            const lang = this.getLang();

            document.documentElement.classList.toggle(
                'tmd-hide-history-btn',
                !visible
            );

            if (menuId !== undefined && menuId !== null) {
                GM_unregisterMenuCommand(menuId);
            }

            menuId = GM_registerMenuCommand(
                visible
                ? lang.hide_history_button
                : lang.show_history_button,
                async () => {
                    const nextVisible = !visible;
                    await GM_setValue(storageKey, nextVisible);
                    visible = nextVisible;
                    updateMenu();
                }
            );
        };

        this.updateHistoryMenu = updateMenu;
        updateMenu();
    }

    setButtonStatus(btn, css, title) {
        if (!btn) return;
        const apply = el => {
            if (css) {
                el.classList.remove('download', 'completed', 'exist', 'loading', 'failed', 'queued');
                el.classList.add(css);
            }
            if (title) el.title = title;
        };
        apply(btn);
        // A multi-photo tweet is one tile per photo on the media grid and every tile
        // carries the same tweet id. Keep all of those badges in the same state so a
        // finished album does not leave sibling tiles looking undownloaded.
        if (btn.classList.contains('tmd-media') && btn.dataset.tmdStatus) {
            const id = btn.dataset.tmdStatus;
            document.querySelectorAll('.tmd-media[data-tmd-status="' + id + '"]').forEach(other => {
                if (other !== btn) apply(other);
            });
        }
        // Downloading a whole multi-photo post also marks every per-photo button in
        // the post as downloaded, and the other way round for media-grid tiles.
        // Only terminal saved states propagate; transient states stay local.
        if (btn.dataset.tmdStatus && (css === 'completed' || css === 'exist')
            && (btn.classList.contains('tmd-post') || btn.classList.contains('tmd-media'))) {
            const id = btn.dataset.tmdStatus;
            document.querySelectorAll('.tmd-post, .tmd-img, .tmd-media').forEach(other => {
                if (other !== btn && other.dataset.tmdStatus === id) apply(other);
            });
        }
    }

    // Bottom-left pill: blue running | amber queued | red failed, each hidden when zero.
    renderStatusUI() {
        this.statusEl = document.createElement('div');
        this.statusEl.className = 'tmd-status';
        this.statusEl.style.display = 'none';
        this.statusSpinner = document.createElement('span');
        this.statusSpinner.className = 'tmd-spinner';
        this.segRun = document.createElement('span');
        this.segRun.className = 'tmd-seg tmd-seg-dl';
        this.sepRun = this.createStatusSep();
        this.segQueue = document.createElement('span');
        this.segQueue.className = 'tmd-seg tmd-seg-q';
        this.sepQueue = this.createStatusSep();
        this.segFail = document.createElement('span');
        this.segFail.className = 'tmd-seg tmd-seg-fail';
        this.retryBtn = document.createElement('button');
        this.retryBtn.className = 'tmd-status-retry';
        this.retryBtn.type = 'button';
        this.retryBtn.innerText = '↻';
        this.retryBtn.onclick = e => {
            e.stopPropagation();
            this.app.queue.retryFailed();
        };
        this.statusEl.append(
            this.statusSpinner, this.segRun, this.sepRun,
            this.segQueue, this.sepQueue, this.segFail, this.retryBtn
        );
        this.statusEl.onclick = () => this.toggleFailPanel();
        document.body.appendChild(this.statusEl);
        this.lastFailCount = 0;
    }

    createStatusSep() {
        const sep = document.createElement('span');
        sep.className = 'tmd-sep';
        sep.innerText = '丨';
        return sep;
    }

    updateStatus(stats) {
        if (!this.statusEl) return;
        const lang = this.getLang();
        const running = Math.max(0, stats.running || 0);
        const queued = Math.max(0, stats.queued || 0);
        const failed = Math.max(0, stats.failed || 0);

        const apply = (el, n) => {
            el.innerText = String(n);
            el.style.display = n > 0 ? 'inline' : 'none';
        };
        apply(this.segRun, running);
        apply(this.segQueue, queued);
        apply(this.segFail, failed);

        // Separators only between two visible neighbours, including when a middle one is hidden.
        this.sepRun.style.display = running > 0 && (queued > 0 || failed > 0) ? 'inline' : 'none';
        this.sepQueue.style.display = queued > 0 && failed > 0 ? 'inline' : 'none';

        this.statusSpinner.style.display = running > 0 ? 'block' : 'none';
        this.retryBtn.classList.toggle('show', failed > 0);
        this.retryBtn.title = (lang.retry_all || 'Retry all');
        this.statusEl.classList.toggle('tmd-dark-theme', this.app.storage.theme === 'dark');

        const tips = [];
        if (running > 0) tips.push((lang.downloading || 'Downloading {n}').replace('{n}', running));
        if (queued > 0) tips.push((lang.queued || '{n} queued').replace('{n}', queued));
        if (failed > 0) tips.push((lang.failed_count || '{n} failed').replace('{n}', failed));
        if (stats.limited) tips.push(lang.auto_limit || 'Downloads limited to one at a time');
        this.statusEl.title = tips.join('\n');
        this.statusEl.style.display = (running > 0 || queued > 0 || failed > 0) ? 'flex' : 'none';
        if (failed !== this.lastFailCount) {
            this.lastFailCount = failed;
            if (this.failPanel) this.renderFailList();
        }
        if (failed === 0 && this.failPanel) this.closeFailPanel();
    }

    closeFailPanel() {
        this.failPanel?.remove();
        this.failPanel = null;
        if (this.failPanelDocHandler) {
            document.removeEventListener('click', this.failPanelDocHandler, true);
            this.failPanelDocHandler = null;
        }
    }

    toggleFailPanel() {
        if (this.failPanel) { this.closeFailPanel(); return; }
        if (!this.app.queue.failed.length) return;
        this.failPanel = document.createElement('div');
        this.failPanel.className = 'tmd-fail-panel';
        if (this.app.storage.theme === 'dark') this.failPanel.classList.add('tmd-dark-theme');
        this.failPanel.onclick = e => e.stopPropagation();
        document.body.appendChild(this.failPanel);
        this.renderFailList();
        // Click anywhere outside the panel (or the pill) closes it.
        this.failPanelDocHandler = e => {
            if (!this.failPanel) return;
            if (this.failPanel.contains(e.target) || this.statusEl.contains(e.target)) return;
            this.closeFailPanel();
        };
        setTimeout(() => {
            if (this.failPanelDocHandler) document.addEventListener('click', this.failPanelDocHandler, true);
        }, 0);
    }

    renderFailList() {
        const queue = this.app.queue;
        const panel = this.failPanel;
        if (!panel) return;
        if (!queue.failed.length) { this.closeFailPanel(); return; }
        const lang = this.getLang();
        panel.innerHTML = '';
        const head = document.createElement('div');
        head.className = 'tmd-fail-head';
        const title = document.createElement('b');
        title.innerText = (lang.failed_count || '{n} failed').replace('{n}', queue.failed.length);
        const actions = document.createElement('div');
        const retryAll = document.createElement('button');
        retryAll.className = 'tmd-action-btn';
        retryAll.innerText = lang.retry_all || 'Retry all';
        retryAll.onclick = e => { e.stopPropagation(); queue.retryFailed(); };
        const dismiss = document.createElement('button');
        dismiss.className = 'tmd-action-btn del';
        dismiss.innerText = lang.dismiss || 'Clear';
        dismiss.onclick = e => { e.stopPropagation(); queue.clearFailed(); };
        actions.append(retryAll, dismiss);
        head.append(title, actions);
        panel.appendChild(head);
        for (const item of [...queue.failed].reverse()) {
            const row = document.createElement('div');
            row.className = 'tmd-fail-item';
            const name = document.createElement('span');
            name.className = 'tmd-fail-name';
            name.innerText = item.name || item.error;
            name.title = `${item.name || ''}\n${item.error || ''}`;
            const reason = document.createElement('span');
            reason.className = 'tmd-fail-reason';
            reason.innerText = item.error;
            const btn = document.createElement('button');
            btn.className = 'tmd-action-btn';
            btn.innerText = lang.retry || 'Retry';
            btn.onclick = e => {
                e.stopPropagation();
                const index = queue.failed.indexOf(item);
                if (index >= 0) queue.failed.splice(index, 1);
                queue.add({ ...item.task, retry: 0, percent: 0 });
                queue.notify();
            };
            row.append(name, reason, btn);
            panel.appendChild(row);
        }
    }

    renderHistoryUI() {
        this.historyPositionCleanup?.();
        this.historyBtn?.remove();

        let style = document.getElementById('tmd-history-icon-style');

        if (!style) {
            style = document.createElement('style');
            style.id = 'tmd-history-icon-style';
            document.head.appendChild(style);
        }

        style.textContent = `
        .tmd-history-btn label:before {
            content: " ";
            width: 32px;
            height: 16px;
            background-position: center;
            background-repeat: no-repeat;
            background-image: url("${Config.logIconUri}");
        }

        .tmd-history-btn.tmd-compact {
            left: 4px;
            width: 44px;
            height: 44px;
            padding: 0;
            box-sizing: border-box;
            justify-content: center;
            border-radius: 8px;
        }

        .tmd-history-btn.tmd-compact label {
            display: flex;
            justify-content: center;
            align-items: center;
            width: 100%;
            height: 100%;
            margin: 0;
            font-size: 0;
            line-height: 0;
        }

        .tmd-history-btn.tmd-compact label:before {
            content: "";
            display: block;
            flex-shrink: 0;
            width: 20px;
            height: 20px;
            background-size: contain;
        }
    `;

        this.historyBtn = document.createElement('div');
        this.historyBtn.title = this.lang.history;
        this.historyBtn.classList.add('tmd-history-btn');

        if (this.app.storage.theme === 'dark') {
            this.historyBtn.classList.add('tmd-dark-theme');
        }

        this.historyBtn.innerHTML =
            `<label>${this.app.storage.history.length}</label>`;
        this.historyBtn.onclick = () => this.showModal();

        document.body.appendChild(this.historyBtn);

        let lastBottom = '';

        // One native call replaces walking every ancestor for its computed style.
        // Browsers without it keep the ancestor walk.
        const isHidden = (element, options) => {
            if (typeof element.checkVisibility === 'function') return !element.checkVisibility(options);
            for (let node = element; node instanceof Element; node = node.parentElement) {
                const computed = getComputedStyle(node);
                if (
                    computed.display === 'none' ||
                    computed.visibility === 'hidden' ||
                    computed.visibility === 'collapse' ||
                    (options.opacityProperty && Number(computed.opacity) === 0)
                ) {
                    return true;
                }
            }
            return false;
        };

        const isVisible = (element) => {
            if (!element.getClientRects().length) return false;
            return !isHidden(element, { visibilityProperty: true, opacityProperty: true });
        };

        const updatePosition = () => {
            const viewportHeight = document.documentElement.clientHeight;
            const viewportWidth = document.documentElement.clientWidth;

            let hasBottomBar = false;
            let bottomOffset = 0;

            document.querySelectorAll('[data-testid="BottomBar"]')
                .forEach(bar => {
                if (!isVisible(bar)) return;

                const rect = bar.getBoundingClientRect();

                if (
                    rect.width <= 0 ||
                    rect.height <= 0 ||
                    rect.bottom <= 0 ||
                    rect.top >= viewportHeight ||
                    rect.right <= 0 ||
                    rect.left >= viewportWidth
                ) {
                    return;
                }

                hasBottomBar = true;

                bottomOffset = Math.max(
                    bottomOffset,
                    Math.ceil(viewportHeight - Math.max(0, rect.top))
                );
            });

            if (this.historyBtn.classList.contains('tmd-compact') !== hasBottomBar) {
                this.historyBtn.classList.toggle(
                    'tmd-compact',
                    hasBottomBar
                );
            }

            const bottom =
                  `calc(16px + max(${bottomOffset}px, env(safe-area-inset-bottom, 0px)))`;

            if (bottom !== lastBottom) {
                this.historyBtn.style.bottom = bottom;
                lastBottom = bottom;
            }
            // The batch panel and its corner button ride above the same mobile bar.
            document.documentElement.style.setProperty('--tmd-bar-offset', `${bottomOffset}px`);
        };

        window.addEventListener('resize', updatePosition);
        window.visualViewport?.addEventListener('resize', updatePosition);

        // Resize events already cover a window that changes size; the timer only
        // catches the bottom bar appearing or leaving on its own.
        const positionTimer = window.setInterval(updatePosition, 500);

        this.historyPositionCleanup = () => {
            window.clearInterval(positionTimer);
            window.removeEventListener('resize', updatePosition);
            window.visualViewport?.removeEventListener(
                'resize',
                updatePosition
            );
        };

        updatePosition();
    }

    updateHistoryCount() {
        if (this.historyBtn) {
            this.historyBtn.querySelector('label').innerText = this.app.storage.history.length;
        }
    }

    getLang() {
        const languages = Config.languageOrder;
        const preference = this.app.storage.lang;
        // Simplified Chinese is the default. X's own html lang is often "en", which
        // used to drag the whole panel into English before the settings were loaded.
        const index = languages.includes(preference) ? languages.indexOf(preference) : languages.indexOf('zh');

        function selectTranslations(group) {
            const result = {};
            for (const [key, value] of Object.entries(group)) {
                result[key] = Array.isArray(value) ? value[index] : selectTranslations(value);
            }
            return result;
        }

        return selectTranslations(Config.language);
    }

    showModal(startView = 'history') {
        let currentView = startView;
        this.lang = this.getLang();

        const $element = (parent, tag, className, content) => {
            let el = document.createElement(tag);
            if (className) el.className = className;
            if (content) el.innerHTML = content;
            parent.appendChild(el);
            return el;
        };

        const formatDt = (ts) => {
            if (!ts) return this.lang.unknown_date || 'Unknown Date';
            let d = new Date(ts);
            let pad = n => n.toString().padStart(2, '0');
            return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        };

        let wapper = $element(document.body, 'div', 'tmd-modal-wrapper');
        // Drop the resize hook with the modal, otherwise every open leaves a stale listener behind.
        const closeModal = () => {
            window.removeEventListener('resize', syncDialogHeight);
            this.thumbObserver?.disconnect();
            this.thumbObserver = null;
            this.thumbLoaders.clear();
            wapper.remove();
        };
        wapper.onclick = (e) => { if (e.target === wapper) closeModal(); };

        let dialog = $element(wapper, 'div', 'tmd-modal-dialog');
        if (this.app.storage.theme === 'dark') dialog.classList.add('tmd-dark-theme');

        let header = $element(dialog, 'div', 'tmd-modal-header');
        let headerLeft = $element(header, 'div', 'tmd-modal-header-left');
        let backIcon = (Config.icon_svg && Config.icon_svg.back) ? Config.icon_svg.back : '←';
        let backBtn = $element(headerLeft, 'button', 'tmd-icon-btn', backIcon);
        let titleEl = $element(headerLeft, 'h3', 'tmd-modal-title', '');
        let headerActions = $element(header, 'div', 'tmd-modal-actions');

        let langSelect = $element(headerActions, 'select', 'tmd-lang-select');
        let langOptions = [
            { val: 'auto', txt: 'Auto' },
            { val: 'en', txt: 'English' },
            { val: 'ja', txt: '日本語' },
            { val: 'zh', txt: '简体中文' },
            { val: 'zh-Hant', txt: '繁體中文' }
        ];
        langOptions.forEach(l => {
            let opt = $element(langSelect, 'option', '', l.txt);
            opt.value = l.val;
            if (this.app.storage.lang === l.val) opt.selected = true;
        });

        langSelect.onchange = async () => {
            await this.app.storage.setSetting('tmd_lang', langSelect.value);
            // Rebuild the strings right away instead of waiting for a reload.
            this.lang = this.getLang();
            this.app.batch?.refresh();
            this.app.quickSelect?.updateBar();
            this.updateHistoryMenu?.();
            closeModal();
            this.showModal(currentView);
        };

        let themeBtn = $element(headerActions, 'button', 'tmd-icon-btn');
        let sunIcon = (Config.icon_svg && Config.icon_svg.sun) ? Config.icon_svg.sun : 'S';
        let moonIcon = (Config.icon_svg && Config.icon_svg.moon) ? Config.icon_svg.moon : 'M';
        themeBtn.innerHTML = this.app.storage.theme === 'dark' ? sunIcon : moonIcon;
        themeBtn.title = 'Toggle Theme';
        themeBtn.onclick = async () => {
            let newTheme = this.app.storage.theme === 'dark' ? 'light' : 'dark';
            await this.app.storage.setSetting('tmd_theme', newTheme);
            themeBtn.innerHTML = newTheme === 'dark' ? sunIcon : moonIcon;
            dialog.classList.toggle('tmd-dark-theme', newTheme === 'dark');
            if (this.historyBtn) {
                this.historyBtn.classList.toggle('tmd-dark-theme', newTheme === 'dark');
            }
        };

        let setIcon = (Config.icon_svg && Config.icon_svg.settings) ? Config.icon_svg.settings : '⚙';
        let settingsBtn = $element(headerActions, 'button', 'tmd-icon-btn', setIcon);
        settingsBtn.title = this.lang.settings || 'Settings';

        let clearIcon = (Config.icon_svg && Config.icon_svg.clear) ? Config.icon_svg.clear : '🗑';
        let clearBtn = $element(headerActions, 'button', 'tmd-icon-btn danger', clearIcon);
        const dialogLang = this.lang.dialog || {};
        clearBtn.title = dialogLang.clear_history || 'Clear History';

        let closeIcon = (Config.icon_svg && Config.icon_svg.close) ? Config.icon_svg.close : 'X';
        let closeBtn = $element(headerActions, 'button', 'tmd-icon-btn', closeIcon);
        closeBtn.onclick = () => closeModal();

        let historyContainer = $element(dialog, 'div', 'tmd-modal-content');
        let settingsContainer = $element(dialog, 'div', 'tmd-modal-settings');
        let top_settings_row = $element(settingsContainer, 'div', 'tmd-pattern-header');
        top_settings_row.style.alignItems = 'center';

        let left_checkbox_group = $element(top_settings_row, 'div');
        left_checkbox_group.style.display = 'flex';
        left_checkbox_group.style.flexDirection = 'column';
        left_checkbox_group.style.gap = '10px';

        const photoFormatLabel = $element(left_checkbox_group, 'label', 'tmd-photo-format');
        $element(photoFormatLabel, 'span', '', dialogLang.photo_format);
        const photoFormatSelect = $element(photoFormatLabel, 'select', 'tmd-format-select');
        $element(photoFormatSelect, 'option', '', dialogLang.original_format).value = 'original';
        for (const format of Object.keys(Config.photoMime)) {
            const name = format === 'webp' ? 'WebP' : format.toUpperCase();
            $element(photoFormatSelect, 'option', '', name).value = format;
        }
        photoFormatSelect.value = this.app.storage.photoFormat;

        const gifFormatLabel = $element(left_checkbox_group, 'label', 'tmd-photo-format');
        $element(gifFormatLabel, 'span', '', dialogLang.gif_format);
        const gifFormatSelect = $element(gifFormatLabel, 'select', 'tmd-format-select');
        $element(gifFormatSelect, 'option', '', 'MP4').value = 'mp4';
        $element(gifFormatSelect, 'option', '', 'GIF').value = 'gif';
        gifFormatSelect.value = this.app.storage.gifFormat;

        const mergeLabel = $element(left_checkbox_group, 'label', 'tmd-checkbox-label');
        mergeLabel.style.marginBottom = '0';
        const mergeCheckbox = $element(mergeLabel, 'input');
        mergeCheckbox.type = 'checkbox';
        mergeCheckbox.checked = this.app.storage.mergePhotosEnabled;
        $element(mergeLabel, 'span', '', dialogLang.merge_photos);

        let save_history_label = $element(left_checkbox_group, 'label', 'tmd-checkbox-label');
        save_history_label.style.marginBottom = '0';
        let save_history_input = $element(save_history_label, 'input');
        save_history_input.type = 'checkbox';
        save_history_input.checked = this.app.storage.saveHistoryFlag;
        $element(save_history_label, 'span', '', dialogLang.save_history || 'Remember download history');

        let auto_bookmark_label = $element(left_checkbox_group, 'label', 'tmd-checkbox-label');
        auto_bookmark_label.style.marginBottom = '0';
        let auto_bookmark_input = $element(auto_bookmark_label, 'input');
        auto_bookmark_input.type = 'checkbox';
        auto_bookmark_input.checked = this.app.storage.autoBookmarkFlag;
        $element(auto_bookmark_label, 'span', '', dialogLang.auto_bookmark || 'Auto Bookmark');

        let download_subfolder_label = $element(left_checkbox_group, 'label', 'tmd-checkbox-label');
        download_subfolder_label.style.marginBottom = '0';
        let download_subfolder_input = $element(download_subfolder_label, 'input');
        download_subfolder_input.type = 'checkbox';
        download_subfolder_input.checked = this.app.storage.downloadSubfolderFlag;
        $element(download_subfolder_label, 'span', '', dialogLang.download_subfolder || '下载至根目录下子文件夹');

        let dedupe_label = $element(left_checkbox_group, 'label', 'tmd-checkbox-label');
        dedupe_label.style.marginBottom = '0';
        let dedupe_input = $element(dedupe_label, 'input');
        dedupe_input.type = 'checkbox';
        dedupe_input.checked = this.app.storage.dedupeMedia;
        $element(dedupe_label, 'span', '', this.lang.dedupe_media || 'Skip files already saved');

        let sensitive_label = $element(left_checkbox_group, 'label', 'tmd-checkbox-label');
        sensitive_label.style.marginBottom = '0';
        let sensitive_input = $element(sensitive_label, 'input');
        sensitive_input.type = 'checkbox';
        sensitive_input.checked = this.app.storage.showSensitive;
        $element(sensitive_label, 'span', '', this.lang.show_sensitive || 'Auto reveal sensitive media');

        const nameLenRow = $element(left_checkbox_group, 'div', 'tmd-index-row');
        $element(nameLenRow, 'span', '', this.lang.filename_max_length || 'File name length warning threshold');
        const nameLenInput = $element(nameLenRow, 'input');
        nameLenInput.type = 'number';
        nameLenInput.min = '30';
        nameLenInput.max = '500';
        nameLenInput.step = '10';
        nameLenInput.value = String(this.app.storage.filenameMaxLength);
        nameLenInput.style.cssText = 'width:72px;padding:3px 6px;border:1px solid #cfd9de;border-radius:4px;font-size:13px;';

        const concurrencyRow = $element(left_checkbox_group, 'div', 'tmd-index-row');
        $element(concurrencyRow, 'span', '', this.lang.concurrency || 'Max concurrent downloads');
        const concurrencySelect = $element(concurrencyRow, 'select', 'tmd-format-select');
        for (let n = 1; n <= 6; n++) {
            $element(concurrencySelect, 'option', '', String(n)).value = n;
        }
        concurrencySelect.value = String(this.app.storage.maxConcurrency);
        concurrencySelect.onchange = async () => {
            const value = Number(concurrencySelect.value);
            await this.app.storage.setSetting('max_concurrency', value);
            this.app.queue.setConcurrency(value);
        };

        // Zoom for the panel itself; the browser's own zoom is left untouched.
        const scaleRow = $element(left_checkbox_group, 'div', 'tmd-index-row');
        $element(scaleRow, 'span', '', this.lang.ui_scale || '界面缩放');
        const scaleSelect = $element(scaleRow, 'select', 'tmd-format-select');
        for (const pct of Config.uiScales) {
            $element(scaleSelect, 'option', '', `${pct}%`).value = String(pct);
        }
        scaleSelect.value = String(this.app.storage.uiScale);
        scaleSelect.onchange = async () => {
            await this.app.storage.setSetting('tmd_ui_scale', Number(scaleSelect.value));
            this.applyScale();
        };

        // Old records no longer auto-fetch pictures: 10,000 rows is already ~100 MB of
        // decoded images, so anything older waits for a click.
        const thumbRow = $element(left_checkbox_group, 'div', 'tmd-index-row');
        $element(thumbRow, 'span', '', this.lang.thumb_mode || '缩略图');
        const thumbSelect = $element(thumbRow, 'select', 'tmd-format-select');
        for (const [value, label] of [
            ['recent', this.lang.thumb_recent || '仅最新 1 万条'],
            ['auto', this.lang.thumb_auto || '全部自动加载'],
            ['off', this.lang.thumb_off || '仅点击加载']
        ]) {
            $element(thumbSelect, 'option', '', label).value = value;
        }
        thumbSelect.value = this.app.storage.thumbMode;
        thumbSelect.onchange = async () => {
            await this.app.storage.setSetting('tmd_thumb_mode', thumbSelect.value);
            // The history view is rebuilt when it is shown again, so it picks this up then.
        };

        const badgeRow = $element(left_checkbox_group, 'div', 'tmd-index-row');
        $element(badgeRow, 'span', '', this.lang.badge_bg || '下载角标背景');
        const badgeSelect = $element(badgeRow, 'select', 'tmd-format-select');
        for (const [value, label] of [
            ['white', this.lang.badge_bg_white || '浅灰半透明'],
            ['transparent', this.lang.badge_bg_transparent || '透明']
        ]) {
            $element(badgeSelect, 'option', '', label).value = value;
        }
        badgeSelect.value = this.app.storage.badgeBg;
        badgeSelect.onchange = async () => {
            await this.app.storage.setSetting('tmd_badge_bg', badgeSelect.value);
            this.applyBadgeBg();
        };

        const photoOriginalLabel = $element(left_checkbox_group, 'label', 'tmd-checkbox-label');
        photoOriginalLabel.style.marginBottom = '0';
        const photoOriginalInput = $element(photoOriginalLabel, 'input');
        photoOriginalInput.type = 'checkbox';
        photoOriginalInput.checked = this.app.storage.photoOriginal !== false;
        $element(photoOriginalLabel, 'span', '', dialogLang.photo_original || '原比例显示');

        const photoColumnsRow = $element(left_checkbox_group, 'div', 'tmd-index-row');
        $element(photoColumnsRow, 'span', '', dialogLang.photo_columns || '每行图片数量');
        const photoColumnsControl = $element(photoColumnsRow, 'div');
        photoColumnsControl.style.cssText = 'display:flex;align-items:center;gap:6px;';
        const photoColumnsInput = $element(photoColumnsControl, 'input');
        photoColumnsInput.type = 'number';
        photoColumnsInput.min = String(Config.photoColumnsMin);
        photoColumnsInput.step = '1';
        photoColumnsInput.value = String(this.app.storage.photoColumns);
        photoColumnsInput.style.cssText = 'width:64px;padding:4px 6px;border:1px solid #cfd9de;border-radius:6px;font-size:13px;text-align:center;';
        photoColumnsInput.title = '输入任意正整数';

        const normalizePhotoColumns = () => {
            const raw = photoColumnsInput.value.trim();
            const n = raw ? Number(raw) : NaN;
            const columns = Number.isFinite(n)
                ? Math.max(Config.photoColumnsMin, Math.round(n))
                : Config.defaultPhotoColumns;
            photoColumnsInput.value = String(columns);
            return columns;
        };
        photoOriginalInput.onchange = async () => {
            await this.app.storage.setSetting('tmd_photo_original', photoOriginalInput.checked);
            this.app.photo?.apply();
        };
        photoColumnsInput.onchange = async () => {
            const columns = normalizePhotoColumns();
            await this.app.storage.setSetting('tmd_photo_columns', columns);
            this.app.photo?.apply();
        };

        const fullWidthLabel = $element(left_checkbox_group, 'label', 'tmd-checkbox-label');
        fullWidthLabel.style.marginBottom = '0';
        fullWidthLabel.title = '保留当前界面样式：左侧导航贴边、主内容拉宽，保留右侧栏与搜索框';
        const fullWidthInput = $element(fullWidthLabel, 'input');
        fullWidthInput.type = 'checkbox';
        fullWidthInput.checked = this.app.storage.fullWidthContent === true;
        $element(fullWidthLabel, 'span', '', dialogLang.fullwidth_content || '全宽的时间线内容（保留右侧栏和搜索）');

        const fullWidthMediaLabel = $element(left_checkbox_group, 'label', 'tmd-checkbox-label');
        fullWidthMediaLabel.style.marginBottom = '0';
        fullWidthMediaLabel.style.marginLeft = '18px';
        const fullWidthMediaInput = $element(fullWidthMediaLabel, 'input');
        fullWidthMediaInput.type = 'checkbox';
        fullWidthMediaInput.checked = this.app.storage.fullWidthMedia !== false;
        $element(fullWidthMediaLabel, 'span', '', dialogLang.fullwidth_media || '全宽的媒体和卡片');
        const syncFullWidthControls = () => {
            // Settings rows force display:flex !important; toggle inline with
            // priority so the child option is really hidden while the main
            // full-width switch is off.
            if (fullWidthInput.checked) fullWidthMediaLabel.style.removeProperty('display');
            else fullWidthMediaLabel.style.setProperty('display', 'none', 'important');
        };
        syncFullWidthControls();
        fullWidthInput.onchange = async () => {
            syncFullWidthControls();
            await this.app.storage.setSetting('tmd_fullwidth_content', fullWidthInput.checked);
            this.app.photo?.apply();
        };
        fullWidthMediaInput.onchange = async () => {
            await this.app.storage.setSetting('tmd_fullwidth_media', fullWidthMediaInput.checked);
            this.app.photo?.apply();
        };

        const indexRow = $element(left_checkbox_group, 'div', 'tmd-index-row');
        const indexLabel = $element(indexRow, 'label', 'tmd-checkbox-label');
        const indexToggle = $element(indexLabel, 'input');
        indexToggle.type = 'checkbox';
        indexToggle.checked = this.app.storage.indexPadding.enabled;
        $element(indexLabel, 'span', '', dialogLang.index_padding);

        const widthLabel = $element(indexRow, 'label', 'tmd-index-width');
        $element(widthLabel, 'span', '', dialogLang.index_width);
        const widthSelect = $element(widthLabel, 'select', 'tmd-format-select');
        for (const width of Config.indexWidths) {
            $element(widthSelect, 'option', '', String(width)).value = width;
        }
        widthSelect.value = this.app.storage.indexPadding.width;
        widthSelect.disabled = !indexToggle.checked;
        const readIndexPadding = () => ({ enabled: indexToggle.checked, width: Number(widthSelect.value) });

        const shortcutRow = $element(left_checkbox_group, 'div', 'tmd-shortcut-row');
        let shortcut_enabled_label = $element(shortcutRow, 'label', 'tmd-checkbox-label');
        shortcut_enabled_label.style.marginBottom = '0';
        let shortcut_enabled_input = $element(shortcut_enabled_label, 'input');
        shortcut_enabled_input.type = 'checkbox';
        shortcut_enabled_input.checked = this.app.storage.shortcutEnabledFlag;
        $element(shortcut_enabled_label, 'span', '', dialogLang.enable_shortcut || 'Enable Keyboard Shortcut');

        const shortcut_input = $element(shortcutRow, 'input', 'tmd-textarea');
        shortcut_input.setAttribute('aria-label', dialogLang.shortcut || 'Keyboard shortcut');
        shortcut_input.style.cssText = 'width: 50px; height: 20px; padding: 4px; text-align: center; font-weight: bold; text-transform: uppercase;';
        shortcut_input.maxLength = 1;
        shortcut_input.value = this.app.storage.shortcutKey || 'D';
        shortcut_input.oninput = () => { shortcut_input.value = shortcut_input.value.toUpperCase(); };

        const updateShortcutState = () => {
            shortcut_input.disabled = !shortcut_enabled_input.checked;
            shortcut_input.style.opacity = shortcut_enabled_input.checked ? '1' : '0.45';
        };
        shortcut_enabled_input.addEventListener('change', updateShortcutState);
        updateShortcutState();

        let pattern_header = $element(settingsContainer, 'div', 'tmd-pattern-header');
        pattern_header.style.marginTop = '20px';
        $element(pattern_header, 'label', 'tmd-pattern-label', dialogLang.pattern || 'File Pattern');

        let pattern_actions = $element(pattern_header, 'div', 'tmd-modal-actions');
        let modeBtn = $element(pattern_actions, 'button', 'tmd-btn-reset');
        let resetBtn = $element(pattern_actions, 'button', 'tmd-btn-reset', dialogLang.reset || '(Reset)');

        let tag_mode_ui = $element(settingsContainer, 'div');
        let active_container = $element(tag_mode_ui, 'div', 'tmd-active-tags-box');
        let available_container = $element(tag_mode_ui, 'div', 'tmd-available-tags-box');

        let custom_mode_ui = $element(settingsContainer, 'div');
        let pattern_input = $element(custom_mode_ui, 'textarea', 'tmd-textarea');
        let custom_tag_container = $element(custom_mode_ui, 'div', 'tmd-tag-container');

        const tagsDict = dialogLang.tags || {};

        const excludedTags = ['{media-count}', '{date-time}'];  // '{full-text}',
        let validTagsKeys = Object.keys(tagsDict).filter(tag => !excludedTags.includes(tag));

        validTagsKeys.forEach(tagText => {
            let btnText = `${tagsDict[tagText]}`;
            let tagBtn = $element(custom_tag_container, 'div', 'tmd-available-tag', btnText);
            tagBtn.onclick = () => {
                let start = pattern_input.selectionStart || 0;
                let end = pattern_input.selectionEnd || 0;
                let val = pattern_input.value || '';
                pattern_input.value = val.substring(0, start) + tagText + val.substring(end);
                pattern_input.selectionStart = pattern_input.selectionEnd = start + tagText.length;
                pattern_input.focus();
                updatePreview();
            };
        });

        let currentPattern = this.app.storage.filenamePattern || Config.defaultFilename || '{user-name}-{status-id}';
        let extracted = (currentPattern.match(/\{[^}]+\}/g) || []).filter(t => validTagsKeys.includes(t));
        let uniqueTags = [...new Set(extracted)];

        let isCustomMode = currentPattern !== uniqueTags.join('_');
        let activeTags = uniqueTags;

        const updateTagModeUI = () => {
            active_container.innerHTML = '';
            available_container.innerHTML = '';
            let draggedItem = null;

            activeTags.forEach((tag, idx) => {
                let el = $element(active_container, 'div', 'tmd-active-tag');
                el.draggable = true;
                el.dataset.idx = idx;

                el.innerHTML = `
                    <span class="tmd-drag-handle"><svg viewBox="0 0 10 10" width="12" height="12" fill="currentColor"><path d="M3 2a1 1 0 110-2 1 1 0 010 2zm0 4a1 1 0 110-2 1 1 0 010 2zm0 4a1 1 0 110-2 1 1 0 010 2zm4-8a1 1 0 110-2 1 1 0 010 2zm0 4a1 1 0 110-2 1 1 0 010 2zm0 4a1 1 0 110-2 1 1 0 010 2z"/></svg></span>
                    ${tagsDict[tag]}
                    <span class="tmd-tag-close"><svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></span>
                `;

                el.ondragstart = function (e) { draggedItem = this; e.dataTransfer.effectAllowed = 'move'; setTimeout(() => this.classList.add('dragging'), 0); };
                el.ondragend = function () { this.classList.remove('dragging'); draggedItem = null; };
                el.ondragover = function (e) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; return false; };

                el.ondrop = function (e) {
                    e.stopPropagation();
                    if (draggedItem && draggedItem !== this) {
                        let fromIdx = parseInt(draggedItem.dataset.idx);
                        let toIdx = parseInt(this.dataset.idx);
                        let [moved] = activeTags.splice(fromIdx, 1);
                        activeTags.splice(toIdx, 0, moved);

                        if (!isCustomMode) pattern_input.value = activeTags.join('_');
                        updateTagModeUI();
                        updatePreview();
                    }
                    return false;
                };

                el.querySelector('.tmd-tag-close').onclick = () => {
                    activeTags.splice(idx, 1);
                    if (!isCustomMode) pattern_input.value = activeTags.join('_');
                    updateTagModeUI();
                    updatePreview();
                };
            });

            validTagsKeys.forEach(tag => {
                if (!activeTags.includes(tag)) {
                    let el = $element(available_container, 'div', 'tmd-available-tag', tagsDict[tag]);
                    el.onclick = () => {
                        activeTags.push(tag);
                        if (!isCustomMode) pattern_input.value = activeTags.join('_');
                        updateTagModeUI();
                        updatePreview();
                    };
                }
            });
        };

        const toggleMode = () => {
            modeBtn.innerText = isCustomMode ? (dialogLang.tag_mode || 'Tag Mode') : (dialogLang.custom_mode || 'Custom Mode');
            tag_mode_ui.style.display = isCustomMode ? 'none' : 'block';
            custom_mode_ui.style.display = isCustomMode ? 'block' : 'none';

            if (!isCustomMode) {
                let currentText = pattern_input.value || '';
                let textExtracted = (currentText.match(/\{[^}]+\}/g) || []).filter(t => validTagsKeys.includes(t));
                activeTags = [...new Set(textExtracted)];
                pattern_input.value = activeTags.join('_');
                updateTagModeUI();
            }
            updatePreview();
        };

        modeBtn.onclick = () => { isCustomMode = !isCustomMode; toggleMode(); };

        resetBtn.onclick = () => {
            if (isCustomMode) {
                pattern_input.value = Config.defaultFilename || '{user-name}_{status-id}';
            } else {
                activeTags = ['{user-name}', '{status-id}', '{index}'];
                pattern_input.value = activeTags.join('_');
                updateTagModeUI();
            }
            updatePreview();
        };

        let preview_title = $element(settingsContainer, 'div', 'tmd-pattern-label', dialogLang.preview || 'Preview:');
        preview_title.style.marginTop = '15px';

        let previewRow = $element(settingsContainer, 'div', 'tmd-preview-row');
        let preview_box = $element(previewRow, 'div', 'tmd-preview-box');
        let preview_error = $element(previewRow, 'div', 'tmd-preview-error', dialogLang.empty_pattern || 'Empty');
        let saveSettingsBtn = $element(previewRow, 'button', 'tmd-btn-save', dialogLang.save || 'Save');

        let previewType = 'photo';
        const updatePreview = () => {
            let val = pattern_input.value.trim();
            if (!val) {
                preview_error.style.display = 'block'; preview_box.style.display = 'none'; saveSettingsBtn.disabled = true; return;
            }
            preview_error.style.display = 'none'; preview_box.style.display = 'block'; saveSettingsBtn.disabled = false;

            let mockInfo = {
                'status-id': '20231011', 'user-name': 'Jingliu', 'user-id': 'Jingliu_love',
                'rt-user-name': 'Zpang', 'rt-user-id': 'chirong726',  // <--- 新增這兩項
                'fav-count': '999', 'file-type': previewType, 'file-name': previewType === 'gif' ? 'original_gif' : 'original_pic', 'media-count': '2', 'index': Utils.formatIndex(1, readIndexPadding())
            };

            let out = val.split('\n').join('');
            let invalid = Utils.getInvalidChars ? Utils.getInvalidChars() : {};
            let datetime = out.match(/{date-time(-local)?:[^{}]+}/) ? out.match(/{date-time(?:-local)?:([^{}]+)}/)[1].replace(/[\\/|<>*?:"]/g, v => invalid[v] || '') : 'YYYYMMDD-hhmmss';

            if (Utils.formatDate) {
                mockInfo['date-time'] = Utils.formatDate(Date.now(), datetime);
                mockInfo['date-time-local'] = Utils.formatDate(Date.now(), datetime, true);
            }

            let textLength = out.match(/{full-text:(\d+)}/) ? parseInt(out.match(/{full-text:(\d+)}/)[1], 10) : 999;
            mockInfo['full-text'] = 'This is a sample tweet text preview.'.substring(0, textLength);

            const photoExt = photoFormatSelect.value === 'original' ? 'jpg' : photoFormatSelect.value;
            const ext = previewType === 'gif' ? gifFormatSelect.value : photoExt;
            let parsed = (out.replace(/\.?{file-ext}/, '') + (!out.includes('{index}') && !out.includes('{file-name}') ? '-' + mockInfo.index : '') + '.' + ext).replace(/{([^{}:]+)(:[^{}]+)?}/g, (_, name) => mockInfo[name] != null ? mockInfo[name] : '');
            preview_box.innerText = parsed;
        };
        pattern_input.addEventListener('input', updatePreview);
        indexToggle.addEventListener('change', () => {
            widthSelect.disabled = !indexToggle.checked;
            updatePreview();
        });
        widthSelect.addEventListener('change', updatePreview);
        photoFormatSelect.addEventListener('change', () => {
            previewType = 'photo';
            updatePreview();
        });
        gifFormatSelect.addEventListener('change', () => {
            previewType = 'gif';
            updatePreview();
        });

        pattern_input.value = currentPattern;
        updateTagModeUI();
        toggleMode();

        let historyPage = 0;

        // Size the dialog off the settings page so the history view opens at exactly the same
        // width and height instead of shrinking to whatever the table currently needs.
        const syncDialogHeight = () => {
            if (!dialog.isConnected) return;
            const cap = Math.round(window.innerHeight * 0.94);
            const prevHeight = dialog.style.height;
            const prevMaxHeight = dialog.style.maxHeight;
            const prevHistoryDisplay = historyContainer.style.display;
            const prevSettingsDisplay = settingsContainer.style.display;
            const prevSettingsFlex = settingsContainer.style.flex;

            historyContainer.style.display = 'none';
            settingsContainer.style.display = 'block';
            settingsContainer.style.flex = '0 0 auto';
            dialog.style.height = 'auto';
            dialog.style.maxHeight = 'none';
            const natural = header.offsetHeight + settingsContainer.offsetHeight;

            dialog.style.height = prevHeight;
            dialog.style.maxHeight = prevMaxHeight;
            settingsContainer.style.flex = prevSettingsFlex;
            historyContainer.style.display = prevHistoryDisplay;
            settingsContainer.style.display = prevSettingsDisplay;

            if (natural > 0) {
                // A little breathing room below the last card; still capped to the viewport.
                dialog.style.height = Math.max(420, Math.min(natural + 30, cap)) + 'px';
            }
        };
        window.addEventListener('resize', syncDialogHeight);

        const updateView = () => {
            if (currentView === 'history') {
                let histLen = this.app.storage.history ? this.app.storage.history.length : 0;
                titleEl.innerText = `${this.lang.history || 'History'} (${histLen})`;
                backBtn.style.display = 'none'; settingsBtn.style.display = 'flex'; clearBtn.style.display = 'flex';
                historyContainer.style.display = 'block'; settingsContainer.style.display = 'none';

                historyContainer.innerHTML = '';
                if (histLen === 0) {
                    $element(historyContainer, 'p', 'tmd-empty-text', this.lang.empty || 'Empty');
                } else {
                    const pager = $element(historyContainer, 'div', 'tmd-pager tmd-history-toolbar');
                    const searchInput = $element(pager, 'input');
                    searchInput.type = 'search';
                    searchInput.placeholder = this.lang.search_history || '搜索 Tweet ID / 用户名 / 类型';
                    searchInput.value = this.historySearchTerm || '';
                    const matchInfo = $element(pager, 'span', 'tmd-match-info', '');
                    matchInfo.style.cssText = 'color:#536471;font-size:12px;';
                    const prevBtn = $element(pager, 'button', 'tmd-action-btn', this.lang.prev_page || 'Prev');
                    const nextBtn = $element(pager, 'button', 'tmd-action-btn', this.lang.next_page || 'Next');
                    const pageInfo = $element(pager, 'span', '', '');
                    const jumpInput = $element(pager, 'input');
                    jumpInput.type = 'number';
                    jumpInput.min = '1';
                    const jumpBtn = $element(pager, 'button', 'tmd-action-btn', this.lang.go_page || 'Go');
                    const detailStatus = $element(pager, 'span', '', '');
                    const backfillBtn = $element(pager, 'button', 'tmd-action-btn', this.lang.backfill_page || 'Backfill this page');
                    backfillBtn.title = this.lang.backfill_page_hint || '';
                    const stopBackfillBtn = $element(pager, 'button', 'tmd-action-btn', this.lang.backfill_stop || 'Stop');
                    stopBackfillBtn.style.display = 'none';
                    const backlogStatus = $element(pager, 'span', '', '');
                    backlogStatus.style.cssText = 'color:#536471;font-size:12px;';
                    this.app.details.onPause = waitMs => {
                        if (!wapper.isConnected) return;
                        detailStatus.innerText = waitMs == null ? '' : (this.lang.rate_paused || '')
                            .replace('{m}', Math.max(1, Math.ceil(waitMs / 60000)));
                    };
                    // Progress of the stored queue: it keeps running after the panel is
                    // closed and after a reload, and the shared budget keeps it in check.
                    this.app.details.onProgress = progress => {
                        if (!wapper.isConnected) return;
                        backlogStatus.innerText = progress.remaining
                            ? (this.lang.backlog_status || '').replace('{n}', progress.remaining) : '';
                        stopBackfillBtn.style.display = progress.running ? 'inline-flex' : 'none';
                        if (progress.added) Toast.show((this.lang.backlog_queued || '').replace('{n}', progress.added), 2500);
                    };
                    this.app.details.onItemUpdate = item => {
                        const filler = this.rowFillers.get(String(item.id));
                        if (filler) filler();
                    };
                    let tableWrap = $element(historyContainer, 'div', 'tmd-table-wrapper tmd-history-card');
                    let table = $element(tableWrap, 'table', 'tmd-table');
                    let thead = $element(table, 'thead');
                    let trHead = $element(thead, 'tr');

                    const tableLang = this.lang.table || {};
                    // Union types such as "Gallery" show up in Chinese as 图集 / 图片 / 视频.
                    const typeLabel = raw => {
                        const key = String(raw || '').toLowerCase();
                        return (tableLang.types && tableLang.types[key]) || raw || '-';
                    };
                    ['thumb', 'user', 'type', 'size', 'postTime', 'downTime', 'id', 'action'].forEach((k, idx) => {
                        let th = $element(trHead, 'th');
                        $element(th, 'div', 'tmd-th-inner', tableLang[k] || k);
                        // Dragging the right edge resizes the column; the bar only shows on hover.
                        if (idx < 7) {
                            let grip = document.createElement('div');
                            grip.className = 'tmd-th-grip';
                            th.lastChild.appendChild(grip);
                            // Pointer events handle mouse dragging; capturing the pointer keeps
                            // the drag alive when the cursor leaves the window.
                            grip.addEventListener('pointerdown', ev => {
                                if (ev.button !== 0) return;
                                ev.preventDefault();
                                ev.stopPropagation();
                                // Some embedded views reject the capture for a pointer they do not track.
                                try { grip.setPointerCapture(ev.pointerId); } catch (error) { /* dragging still works */ }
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

                    let tbody = $element(table, 'tbody');
                    let historyCopy = [...this.app.storage.history].reverse();
                    const pageSize = 100;
                    let filtered = historyCopy;
                    let totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));

                    // Instant filter: matches with a plain substring, no index needed for 58k rows.
                    // keepPage keeps the current page after a row is deleted.
                    const applyFilter = (keepPage = false) => {
                        const q = String(searchInput.value || '').trim().toLowerCase();
                        this.historySearchTerm = q;
                        filtered = q ? historyCopy.filter(item =>
                            String(item.id || '').includes(q) ||
                            String(item.user || '').toLowerCase().includes(q) ||
                            String(item.type || '').toLowerCase().includes(q) ||
                            typeLabel(item.type).toLowerCase().includes(q) ||
                            String(item.size || '').toLowerCase().includes(q)
                        ) : historyCopy;
                        totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
                        if (!keepPage) historyPage = 0;
                        matchInfo.innerText = q
                            ? (this.lang.search_matches || '匹配 {n} 条').replace('{n}', filtered.length)
                            : '';
                        renderPage();
                    };

                    const renderPage = () => {
                        historyPage = Math.min(Math.max(historyPage, 0), totalPages - 1);
                        tbody.innerHTML = '';
                        this.rowFillers.clear();
                        // A page is 100 rows but only a dozen are on screen; the rest wait
                        // until they are scrolled near the viewport before fetching a picture.
                        this.thumbObserver?.disconnect();
                        this.thumbObserver = null;
                        this.thumbLoaders.clear();
                        if (typeof IntersectionObserver === 'function') {
                            const observer = new IntersectionObserver(entries => {
                                for (const entry of entries) {
                                    if (!entry.isIntersecting) continue;
                                    observer.unobserve(entry.target);
                                    const load = this.thumbLoaders.get(entry.target);
                                    if (load) load();
                                }
                            }, { root: historyContainer, rootMargin: '300px 0px' });
                            this.thumbObserver = observer;
                        }
                        if (!filtered.length) {
                            const emptyRow = $element(tbody, 'tr');
                            const emptyCell = $element(emptyRow, 'td', 'tmd-empty-text', this.lang.no_match || 'No matching record');
                            emptyCell.colSpan = 8;
                            pageInfo.innerText = '';
                            return;
                        }
                        pageInfo.innerText = (this.lang.page_info || 'Page {a} / {b}')
                            .replace('{a}', historyPage + 1).replace('{b}', totalPages);
                        jumpInput.max = String(totalPages);
                        jumpInput.value = String(historyPage + 1);
                        prevBtn.disabled = historyPage === 0;
                        nextBtn.disabled = historyPage >= totalPages - 1;
                        prevBtn.style.opacity = prevBtn.disabled ? '0.5' : '1';
                        nextBtn.style.opacity = nextBtn.disabled ? '0.5' : '1';
                        detailStatus.innerText = '';
                        let waiting = 0;
                        let finished = 0;
                        const report = () => {
                            finished++;
                            detailStatus.innerText = finished < waiting
                                ? `${this.lang.loading_details || ''} (${finished}/${waiting})` : '';
                        };
                        // "recent" only auto-loads pictures for the newest 10,000 records;
                        // older rows show a click-to-load box instead.
                        const thumbMode = this.app.storage.thumbMode || 'recent';
                        let autoThumbIds = null;
                        if (thumbMode === 'recent') {
                            autoThumbIds = new Set();
                            for (const record of this.app.storage.history.slice(-10000)) {
                                autoThumbIds.add(String(record.id));
                            }
                        }
                        filtered.slice(historyPage * pageSize, (historyPage + 1) * pageSize).forEach(item => {
                            let tr = $element(tbody, 'tr');

                            let tdThumb = $element(tr, 'td');
                            let tdUser = $element(tr, 'td');
                            let tdType = $element(tr, 'td');
                            $element(tr, 'td', '', item.size || 'Unknown');
                            let tdPostTime = $element(tr, 'td');
                            $element(tr, 'td', '', formatDt(item.time));

                            // Tweet ID column: click to copy.
                            let tdId = $element(tr, 'td', 'tmd-tweet-id', item.id);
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
                                    document.execCommand('copy');
                                    selection.removeAllRanges();
                                }
                                const original = tdId.innerText;
                                tdId.innerText = this.lang.copied || 'Copied';
                                setTimeout(() => { tdId.innerText = original; }, 900);
                            };

                            const fillRow = () => {
                                tdThumb.innerHTML = '';
                                tdThumb.title = '';
                                this.thumbLoaders.delete(tr);
                                this.thumbObserver?.unobserve(tr);
                                if (item.thumb) {
                                    const autoLoad = thumbMode === 'auto' ||
                                        (autoThumbIds !== null && autoThumbIds.has(String(item.id)));
                                    if (!autoLoad) {
                                        const box = $element(tdThumb, 'div', 'tmd-thumb tmd-thumb-manual',
                                            this.lang.thumb_load || '显示');
                                        box.title = this.lang.thumb_load_hint || '点击加载这张缩略图';
                                        box.onclick = event => {
                                            event.stopPropagation();
                                            box.remove();
                                            const thumb = $element(tdThumb, 'div', 'tmd-thumb');
                                            thumb.style.backgroundImage = `url("${Utils.thumbVariant(item.thumb)}")`;
                                        };
                                        tdUser.innerText = item.user || '-';
                                        tdType.innerText = typeLabel(item.type);
                                        tdPostTime.innerText = formatDt(item.postTime);
                                        return;
                                    }
                                    // Drawn as a CSS background on a div: no <img> means scripts that
                                    // decorate images on hover (e.g. Download Original Picture) never
                                    // insert their button into this row.
                                    let thumb = $element(tdThumb, 'div', 'tmd-thumb');
                                    const src = Utils.thumbVariant(item.thumb);
                                    const load = () => {
                                        const probe = new Image();
                                        probe.onload = () => {
                                            thumb.style.backgroundImage = `url("${src}")`;
                                        };
                                        probe.onerror = () => {
                                            tdThumb.innerHTML = '-';
                                            tdThumb.title = this.lang.unavailable || '';
                                        };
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
                                    tdThumb.title = item.noDetailTime ? (this.lang.unavailable || '') : '';
                                }
                                tdUser.innerText = item.user || '-';
                                tdType.innerText = typeLabel(item.type);
                                tdPostTime.innerText = formatDt(item.postTime);
                            };
                            fillRow();
                            this.rowFillers.set(String(item.id), fillRow);

                            let tdAction = $element(tr, 'td');
                            let goBtn = $element(tdAction, 'button', 'tmd-action-btn', tableLang.go || 'Go');
                            goBtn.onclick = () => window.open(`https://x.com/i/status/${item.id}`, '_blank');

                            let delBtn = $element(tdAction, 'button', 'tmd-action-btn del', tableLang.del || 'Delete');
                            delBtn.onclick = async () => {
                                await this.app.storage.removeHistory(item.id);
                                if (this.updateHistoryCount) this.updateHistoryCount();
                                // Redraw the rows in place: rebuilding the whole page would
                                // reset the scroll position and the column widths.
                                const pageScroll = historyContainer.scrollTop;
                                const sideScroll = tableWrap.scrollLeft;
                                historyCopy = [...this.app.storage.history].reverse();
                                applyFilter(true);
                                historyContainer.scrollTop = pageScroll;
                                tableWrap.scrollLeft = sideScroll;
                            };

                            // Rows imported without details are completed while they are on screen.
                            if (this.app.details.request(item, () => { fillRow(); report(); })) waiting++;
                        });
                    };
                    prevBtn.onclick = () => { historyPage--; renderPage(); };
                    nextBtn.onclick = () => { historyPage++; renderPage(); };
                    const jumpTo = () => {
                        const target = parseInt(jumpInput.value, 10);
                        if (!target) return;
                        historyPage = target - 1;
                        renderPage();
                    };
                    jumpBtn.onclick = jumpTo;
                    jumpInput.onkeydown = e => {
                        if (e.key === 'Enter') { e.stopPropagation(); jumpTo(); }
                    };
                    let searchTimer = null;
                    searchInput.oninput = () => {
                        clearTimeout(searchTimer);
                        searchTimer = setTimeout(applyFilter, 180);
                    };
                    searchInput.onkeydown = e => {
                        e.stopPropagation();
                        if (e.key === 'Enter') { clearTimeout(searchTimer); applyFilter(); }
                        if (e.key === 'Escape') { searchInput.value = ''; applyFilter(); }
                    };
                    backfillBtn.onclick = () => {
                        const pageItems = filtered.slice(historyPage * pageSize, (historyPage + 1) * pageSize);
                        const added = this.app.details.queueItems(pageItems);
                        if (!added) Toast.show(this.lang.backfill_empty || 'Nothing to backfill on this page', 2500);
                    };
                    stopBackfillBtn.onclick = () => this.app.details.stopBacklog();
                    // Pick the stored queue back up, unless the user stopped it on purpose.
                    if (this.app.details.backlog.length && !this.app.details.backlogStopped) {
                        this.app.details.startBacklog();
                    } else {
                        this.app.details.emitProgress();
                    }
                    applyFilter();
                }
            } else {
                titleEl.innerText = dialogLang.title || 'Settings';
                backBtn.style.display = 'flex'; settingsBtn.style.display = 'none'; clearBtn.style.display = 'none';
                historyContainer.style.display = 'none'; settingsContainer.style.display = 'block';
            }
        };

        settingsBtn.onclick = () => { currentView = 'settings'; updateView(); };
        backBtn.onclick = () => { currentView = 'history'; updateView(); };

        clearBtn.onclick = async () => {
            if (confirm(dialogLang.clear_confirm || 'Clear all?')) {
                await this.app.storage.clearHistory();
                if (this.updateHistoryCount) this.updateHistoryCount();
                updateView();
            }
        };

        saveSettingsBtn.onclick = async () => {
            await this.app.storage.setSetting('merge_photos', mergeCheckbox.checked);
            await this.app.storage.setSetting('save_history', save_history_input.checked);
            await this.app.storage.setSetting('auto_bookmark', auto_bookmark_input.checked);
            await this.app.storage.setSetting('download_subfolder', download_subfolder_input.checked);
            await this.app.storage.setSetting('photo_format', photoFormatSelect.value);
            await this.app.storage.setSetting('gif_format', gifFormatSelect.value);
            await this.app.storage.setSetting('shortcut_enabled', shortcut_enabled_input.checked);
            await this.app.storage.setSetting('index_padding', readIndexPadding());
            await this.app.storage.setSetting('filename', pattern_input.value);
            await this.app.storage.setSetting('shortcut_key', shortcut_input.value);
            await this.app.storage.setSetting('max_concurrency', Number(concurrencySelect.value));
            this.app.queue.setConcurrency(Number(concurrencySelect.value));
            await this.app.storage.setSetting('dedupe_media', dedupe_input.checked);
            await this.app.storage.setSetting('show_sensitive', sensitive_input.checked);
            await this.app.storage.setSetting('filename_max_length', Number(nameLenInput.value) || Config.defaultFilenameMaxLength);
            await this.app.storage.setSetting('tmd_photo_columns', normalizePhotoColumns());
            await this.app.storage.setSetting('tmd_photo_original', photoOriginalInput.checked);
            await this.app.storage.setSetting('tmd_fullwidth_content', fullWidthInput.checked);
            await this.app.storage.setSetting('tmd_fullwidth_media', fullWidthMediaInput.checked);
            this.app.photo?.apply();

            saveSettingsBtn.innerText = this.lang.saved || 'Saved';
            saveSettingsBtn.classList.add('saved'); saveSettingsBtn.disabled = true;
            setTimeout(() => closeModal(), 200);
        };

        // Card layout: the left column groups the switches and numbers, the right column
        // keeps the file-name pattern with its preview and the save button.
        const settingsColumns = $element(settingsContainer, 'div', 'tmd-settings-cols');
        const settingsLeft = $element(settingsColumns, 'div', 'tmd-settings-col-left');
        const settingsRight = $element(settingsColumns, 'div', 'tmd-settings-col-right');

        const makeSection = (title) => {
            const card = $element(settingsLeft, 'div', 'tmd-settings-section');
            const head = $element(card, 'div', 'tmd-settings-card-head');
            $element(head, 'div', 'tmd-settings-title', title);
            return $element(card, 'div', 'tmd-settings-rows');
        };

        const mediaRows = makeSection(dialogLang.section_media || 'Media format');
        [photoFormatLabel, gifFormatLabel, mergeLabel].forEach(node => mediaRows.appendChild(node));

        const behaviorRows = makeSection(dialogLang.section_behavior || 'Download behaviour');
        [save_history_label, auto_bookmark_label, download_subfolder_label, dedupe_label, sensitive_label, concurrencyRow].forEach(node => behaviorRows.appendChild(node));

        const photoRows = makeSection(dialogLang.section_photo || '照片页增强');
        [photoOriginalLabel, photoColumnsRow].forEach(node => photoRows.appendChild(node));

        const fullWidthRows = makeSection(dialogLang.section_fullwidth || '全宽显示');
        [fullWidthLabel, fullWidthMediaLabel].forEach(node => fullWidthRows.appendChild(node));

        top_settings_row.remove();

        const patternCard = $element(settingsRight, 'div', 'tmd-settings-section');
        const patternHead = $element(patternCard, 'div', 'tmd-settings-card-head');
        $element(patternHead, 'div', 'tmd-settings-title', dialogLang.pattern || 'File Name Pattern');
        const patternActionsHost = $element(patternHead, 'div', 'tmd-modal-actions');
        patternActionsHost.appendChild(modeBtn);
        patternActionsHost.appendChild(resetBtn);
        pattern_header.remove();
        const patternBody = $element(patternCard, 'div');
        [tag_mode_ui, custom_mode_ui].forEach(node => patternBody.appendChild(node));

        const previewCard = $element(settingsRight, 'div', 'tmd-settings-section');
        const previewHead = $element(previewCard, 'div', 'tmd-settings-card-head');
        $element(previewHead, 'div', 'tmd-settings-title', (dialogLang.preview || 'Preview:').replace(/[:：]\s*$/, ''));
        const previewBody = $element(previewCard, 'div');
        previewBody.appendChild(previewRow);
        preview_title.remove();
        const saveRow = $element(previewCard, 'div', 'tmd-settings-footer');
        saveRow.appendChild(saveSettingsBtn);

        const miscCard = $element(settingsRight, 'div', 'tmd-settings-section');
        const miscHead = $element(miscCard, 'div', 'tmd-settings-card-head');
        $element(miscHead, 'div', 'tmd-settings-title', dialogLang.section_misc || 'More options');
        const miscRows = $element(miscCard, 'div', 'tmd-settings-rows');
        [nameLenRow, scaleRow, thumbRow, badgeRow, indexRow, shortcutRow].forEach(node => miscRows.appendChild(node));

        updateView();
        syncDialogHeight();
    }

    addButtonsToArticle(article) {
        const own = selector => Array.from(article.querySelectorAll(selector))
        .filter(el => el.closest('article') === article);
        const remaining = new Set(own('.tmd-down:not(.tmd-media)'));
        const wrapper = article.parentElement?.closest('[role="link"][data-href]');
        const permalink = own('a[href*="/status/"]').find(link => !link.closest('.tmd-down'));
        const path = wrapper?.getAttribute('data-href') || permalink?.pathname || '';
        const statusId = path.match(/\/status\/(\d+)(?:[/?#]|$)/)?.[1];
        const photos = own('a[href*="/photo/"]').filter(link =>
                                                        link.pathname.includes('/status/' + statusId + '/photo/'));
        const hasMedia = photos.length || own([
            'video', '[data-testid="videoPlayer"]', 'button[data-testid="playButton"]',
            'div[role="progressbar"]', 'a[href="/settings/content_you_see"]',
            'div.media-image-container', 'div.media-preview-container',
            'div[aria-labelledby]>div:first-child>div[role="button"][tabindex="0"]',
        ].join(',')).length;

        // Auto reveal sensitive media: click the mask once per post, the next
        // observer pass then finds the real media and adds the download button.
        if (this.app.storage.showSensitive && !article.dataset.tmdRevealed) {
            const mask = own('div[aria-labelledby]>div:first-child>div[role="button"][tabindex="0"]')
            .find(el => !el.closest('.tmd-down'));
            if (mask) {
                article.dataset.tmdRevealed = '1';
                mask.click();
            }
        }

        const ensureButton = (parent, index, after) => {
            const kind = index ? 'tmd-img' : 'tmd-post';
            const existing = Array.from(remaining).find(button =>
                                                        button.parentElement === parent && button.classList.contains(kind) &&
                                                        button.dataset.tmdStatus === statusId && button.dataset.tmdIndex === (index || '') &&
                                                        button.onclick);
            if (existing) {
                remaining.delete(existing);
                return;
            }

            const button = document.createElement('button');
            button.type = 'button';
            button.classList.add('tmd-down', kind);
            if (!index) button.classList.add('text-secondary');
            button.dataset.tmdStatus = statusId;
            button.dataset.tmdIndex = index || '';
            const icon = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">' + Config.svg + '</svg>';
            button.innerHTML = index ? '<div><div>' + icon + '</div></div>' : icon;
            let downloaded = !index && this.app.storage.isDownloaded(statusId);
            if (index) {
                // Judge a per-photo button by that photo's own file key: a
                // whole-post download records every photo, and a single-photo
                // download records that photo's URL slug. Fall back to the post
                // history only when the DOM gives no image slug to check.
                const photoLink = photos.find(link =>
                    link.pathname.match(/\/photo\/(\d+)\/?$/)?.[1] === index);
                const img = photoLink?.querySelector('img');
                const slug = this.app.storage.mediaKeyFromUrl(img?.currentSrc || img?.src || '');
                downloaded = slug ? this.app.storage.hasMedia(slug) : this.app.storage.isDownloaded(statusId);
            }
            this.setButtonStatus(button, downloaded ? 'exist' : 'download', downloaded ? this.lang.completed : this.lang.download);
            button.onclick = e => {
                e.preventDefault();
                e.stopPropagation();
                const context = article.querySelector('[data-testid="socialContext"]');
                const text = context?.textContent.trim() || '';
                const space = text.lastIndexOf(' ');
                const name = space === -1 ? text : text.slice(0, space).trim();
                const user = context?.closest('a')?.getAttribute('href')?.replace('/', '') || '';
                this.app.handleDownloadClick(button, statusId, this.app.storage.isDownloaded(statusId), index, name, user);
                if (this.app.storage.autoBookmarkFlag) {
                    const bookmark = own('button[data-testid="bookmark"], [data-engagement-action="bookmark"] button[aria-pressed="false"]')
                    .find(el => !el.closest('.tmd-down'));
                    bookmark?.click();
                }
            };
            if (after) after.after(button);
            else parent.appendChild(button);
        };

        if (statusId && hasMedia) {
            const share = own('[data-engagement-action="share"]')
            .find(el => !el.closest('.tmd-down') && el.closest('[role="group"]'));
            if (share) {
                ensureButton(share.parentElement, null, share);
            } else {
                const toolbar = own('ul.tweet-actions, ul.tweet-detail-actions, div[role="group"]')
                .filter(el => el.matches('ul') || el.querySelector('button, [role="button"], a, [data-testid]')).pop();
                if (toolbar) ensureButton(toolbar, null);
            }
            if (photos.length > 1) {
                for (const photo of photos) {
                    const index = photo.pathname.match(/\/photo\/(\d+)\/?$/)?.[1];
                    if (index) ensureButton(photo.parentElement, index);
                }
            }
        }
        // Drop obsolete controls when the timeline reuses a post or replaces its toolbar.
        for (const button of remaining) button.remove();
    }

    observePosts() {
        const mediaTileSelector = [
            'li[role="listitem"]',
            '[id^="urt:photos:"] div[role="listitem"]',
            'div[role="list"] > div[role="listitem"]',
        ].join(', ');
        const selector = 'article, ' + mediaTileSelector;
        const collect = (root, pending) => {
            if (root.closest('.tmd-modal-wrapper')) return;
            if (root.matches(selector)) pending.add(root);
            root.querySelectorAll(selector).forEach(el => pending.add(el));
        };
        const update = pending => {
            for (const el of pending) {
                if (!el.isConnected || el.closest('.tmd-modal-wrapper')) continue;
                if (el.matches('article')) this.addButtonsToArticle(el);
                else if (el.matches(mediaTileSelector)) this.addButtonsToMediaList([el]);
            }
        };
        const observer = new MutationObserver(records => {
            const pending = new Set();
            for (const record of records) {
                const target = record.target;
                if (target.closest('.tmd-down')) continue;
                const article = target.closest('article');
                const tile = target.closest(mediaTileSelector);
                if (article) pending.add(article);
                if (tile) pending.add(tile);
                if (record.type === 'attributes') {
                    if (!article && !tile || record.attributeName === 'data-href') collect(target, pending);
                } else {
                    for (const node of record.addedNodes) {
                        if (node.nodeType === 1 && !node.matches('.tmd-down')) collect(node, pending);
                    }
                }
            }
            update(pending);
        });
        this.postObserver = observer;
        this.postObserverOptions = {
            subtree: true, childList: true, attributes: true,
            attributeFilter: ['href', 'data-href', 'role', 'data-testid', 'data-engagement-action'],
        };
        this.postObserverUpdateAll = () => update(document.querySelectorAll(selector));
        this.postObserverDormant = false;
        observer.observe(document.body, this.postObserverOptions);
        update(document.querySelectorAll(selector));
    }

    // Background / unfocused tabs do not need to keep matching every timeline
    // mutation. Disconnect while dormant and catch up once when the page wakes.
    setPostsDormant(dormant) {
        if (!this.postObserver || !this.postObserverOptions) return;
        const want = !!dormant;
        if (want === this.postObserverDormant) return;
        this.postObserverDormant = want;
        if (want) {
            this.postObserver.disconnect();
            return;
        }
        this.postObserver.observe(document.body, this.postObserverOptions);
        this.postObserverUpdateAll?.();
    }

    addButtonsToMediaList(listitems) {
        listitems.forEach(li => {
            const existing = li.querySelector(':scope > .tmd-media');
            if (li.closest('article') || li.querySelector('article')) {
                existing?.remove();
                li.classList.remove('tmd-media-host');
                return;
            }
            const tileLink = li.querySelector(':scope > [role="link"][data-href*="/status/"]');
            const statusLink = li.querySelector('a[href*="/status/"]');
            const statusIdPattern = /\/status\/(\d+)(?:[/?#]|$)/;
            const status_id = tileLink?.getAttribute('data-href').match(statusIdPattern)?.[1]
                || statusLink?.pathname.match(statusIdPattern)?.[1];
            if (existing && existing.dataset.tmdStatus === status_id && existing.onclick) {
                li.classList.add('tmd-media-host');
                return;
            }
            existing?.remove();
            if (!status_id) return;
            let is_exist = this.app.storage.isDownloaded(status_id);

            let btn_down = document.createElement('div');
            btn_down.innerHTML = `<div><div><svg viewBox="0 0 24 24">${Config.svg}</svg></div></div>`;
            btn_down.classList.add('tmd-down', 'tmd-media');
            btn_down.dataset.tmdStatus = status_id;
            this.setButtonStatus(btn_down, is_exist ? 'exist' : 'download', is_exist ? this.lang.completed : this.lang.download);

            li.classList.add('tmd-media-host');
            li.appendChild(btn_down);
            btn_down.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.app.handleDownloadClick(btn_down, status_id, is_exist);
            };
        });
    }
}


// Media tab helper: walks /<user>/media and hands each visible tweet to the
// download queue exactly once. Auto scroll only nudges the page the way a person
// would, and metadata comes from the public endpoint, so walking a tab never
// spends the account's API allowance.
class MediaBatch {
    constructor(app) {
        this.app = app;
        this.seen = new Set();
        this.pending = [];
        this.active = 0;
        this.maxActive = 2;
        this.cap = 2000;
        this.counts = { collected: 0, queued: 0, saved: 0, skipped: 0 };
        this.running = false;
        // False once collecting stops (cap, end of page) while found items still download.
        this.collecting = false;
        this.mode = '';
        this.idleRounds = 0;
        this.observer = null;
        this.scanTimer = null;
        this.scrollHandler = null;
        this.lastScrollScan = 0;
        this.root = null;
        this.fab = null;
        this.badgeEl = null;
        this.hideBtn = null;
        this.expanded = false;
        // Tiles marked with the amber queue state, so stopping can hand them back.
        this.queuedIds = new Set();
        this.tick = null;
        this.quickBtn = null;
        this.dormant = false;
    }

    // Strings always come from the panel, so a language switch applies here too.
    get lang() {
        return this.app.ui.lang;
    }

    refresh() {
        if (!this.root) return;
        this.unmount();
        this.sync();
    }

    static isMediaPage(path = location.pathname) {
        return /^\/[A-Za-z0-9_]+\/media(\/(photo|video))?\/?$/.test(path);
    }

    injectCSS() {
        GM_addStyle(`
            .tmd-batch {position: fixed; right: 22px; bottom: calc(208px + var(--tmd-bar-offset, 0px)); z-index: 9998; width: 248px;
                background: #fff; border: 1px solid #eff3f4; border-radius: 12px; padding: 13px 15px;
                box-shadow: 0 4px 16px rgba(0, 0, 0, 0.16); font-size: 13px; color: #0f1419; line-height: 1.4;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", sans-serif;}
            .tmd-batch.tmd-collapsed {display: none;}
            /* Same size and same right edge as X's own Grok and messages bubbles, so the
               three circles read as one column; 12px above Grok like they sit to each other. */
            .tmd-batch-fab {position: fixed; right: 22px; bottom: calc(152px + var(--tmd-bar-offset, 0px)); z-index: 9998;
                box-sizing: border-box; width: 48px; height: 48px; display: flex; align-items: center; justify-content: center;
                border-radius: 50%; background: #fff; border: 1px solid #cfd9de; color: #0f1419; cursor: pointer;
                box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18); transition: 0.2s;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", sans-serif;}
            .tmd-batch-fab:hover {background: #f0f4f6;}
            .tmd-batch-fab.tmd-dark-theme {background: #15202b; border-color: #38444d; color: #fff;}
            .tmd-batch-fab.tmd-dark-theme:hover {background: #1e2732;}
            .tmd-batch-fab.running {border-color: #1d9bf0; color: #1d9bf0;}
            .tmd-batch-fab svg {width: 30px; height: 30px;}
            .tmd-batch-badge {position: absolute; top: -4px; right: -4px; min-width: 18px; height: 18px; padding: 0 5px;
                border-radius: 9px; background: #1d9bf0; color: #fff; font-size: 11px; font-weight: bold; line-height: 18px;
                text-align: center; font-variant-numeric: tabular-nums;}
            .tmd-batch-badge:empty {display: none;}
            .tmd-batch-hide {position: absolute; top: 9px; right: 9px; width: 22px; height: 22px; padding: 0;
                display: flex; align-items: center; justify-content: center; border: none; border-radius: 50%;
                background: transparent; color: #536471; cursor: pointer;}
            .tmd-batch-hide:hover {background: #eff3f4; color: #0f1419;}
            .tmd-batch.tmd-dark-theme .tmd-batch-hide {color: #8899a6;}
            .tmd-batch.tmd-dark-theme .tmd-batch-hide:hover {background: #2c3640; color: #fff;}
            .tmd-batch.tmd-dark-theme {background: #1e2732; border-color: #38444d; color: #fff;}
            .tmd-batch-head {font-weight: 600; padding-right: 22px;}
            .tmd-batch-count {display: block; margin-top: 5px; color: #536471; font-size: 12px;}
            .tmd-batch.tmd-dark-theme .tmd-batch-count {color: #8899a6;}
            .tmd-batch-actions {display: flex; flex-wrap: wrap; gap: 9px; margin-top: 11px;}
            .tmd-batch-actions button {flex: 1 1 auto; padding: 7px 11px; border: 1px solid #cfd9de; border-radius: 99px;
                background: #eff3f4; color: #0f1419; font-size: 13px; font-weight: bold; cursor: pointer; transition: 0.2s;}
            .tmd-batch-actions button:hover {background: #e1e8ed;}
            .tmd-batch.tmd-dark-theme .tmd-batch-actions button {background: #1e2732; border-color: #38444d; color: #fff;}
            .tmd-batch.tmd-dark-theme .tmd-batch-actions button:hover {background: #2c3640;}
            .tmd-batch-actions button.primary {background: #1d9bf0; border-color: #1d9bf0; color: #fff;}
            .tmd-batch-actions button.primary:hover {background: #1a8cd8;}
            .tmd-batch-actions button:disabled {opacity: 0.5; cursor: default;}
            .tmd-batch-cap {display: flex; align-items: center; gap: 9px; margin-top: 11px; color: #536471; font-size: 12px;}
            .tmd-batch.tmd-dark-theme .tmd-batch-cap {color: #8899a6;}
            .tmd-batch-cap input {width: 62px; padding: 6px 9px; border: 1px solid #cfd9de; border-radius: 8px;
                background: #fff; color: #0f1419; font-size: 13px; text-align: center;}
            .tmd-batch.tmd-dark-theme .tmd-batch-cap input {background: #15202b; border-color: #38444d; color: #fff;}
            .tmd-batch-pause {margin-top: 8px; color: #536471; font-size: 12px;}
            .tmd-batch-pause:empty {display: none;}
            .tmd-batch.tmd-dark-theme .tmd-batch-pause {color: #8899a6;}
        `);
    }
    init() {
        this.injectCSS();
        this.sync();
        // x.com is a single page app: the toolbar has to follow in-app navigation.
        this.startTick();
    }

    startTick() {
        if (this.tick) return;
        this.tick = setInterval(() => {
            // Hidden idle tabs stay asleep; an active grab/download run keeps going.
            if (this.dormant && !this.isBusy()) {
                this.stopTick();
                return;
            }
            this.sync();
        }, 1000);
    }

    stopTick() {
        if (!this.tick) return;
        clearInterval(this.tick);
        this.tick = null;
    }

    isBusy() {
        return !!(this.running || this.collecting || this.active > 0);
    }

    setDormant(dormant) {
        const want = !!dormant;
        if (want === this.dormant) return;
        this.dormant = want;
        if (want) {
            // Keep the 1s tick while collecting or downloading, so background
            // batch runs and progress counters keep working.
            if (!this.isBusy()) this.stopTick();
            return;
        }
        this.startTick();
    }

    // The panel is hidden behind the corner button, so it only opens on request.
    setExpanded(open) {
        this.expanded = !!open;
        this.root?.classList.toggle('tmd-collapsed', !this.expanded);
        this.fab?.classList.toggle('active', this.expanded);
        this.fab?.setAttribute('aria-expanded', String(this.expanded));
        this.fab?.setAttribute('title', this.expanded
            ? (this.lang.batch_hide || '收起面板') : (this.lang.batch_show || '打开批量抓取面板'));
    }

    sync() {
        const active = MediaBatch.isMediaPage();
        if (active && !this.root) this.mount();
        else if (!active && this.root) this.unmount();
        // Follows a theme change made in the settings dialog.
        const dark = this.app.storage.theme === 'dark';
        this.root?.classList.toggle('tmd-dark-theme', dark);
        this.fab?.classList.toggle('tmd-dark-theme', dark);
        // The lookups share one window with the download log, so a wait is shown here too.
        if (this.pauseEl) {
            const wait = this.app.details.pausedMs;
            this.pauseEl.textContent = wait == null ? '' : (this.lang.rate_paused || '').replace('{m}', Math.max(1, Math.ceil(wait / 60000)));
        }
        this.syncQuickButton();
        // The quick-select bar and cursor live on the same media page as this panel.
        this.app.quickSelect?.sync();
    }

    syncQuickButton() {
        if (!this.quickBtn) return;
        const on = !!this.app.quickSelect?.active;
        const label = on
            ? (this.lang.quick_select_exit || 'Exit quick select')
            : (this.lang.quick_select || 'Quick select');
        const nextText = label + ' (Alt+S)';
        if (this.quickBtn.textContent !== nextText) this.quickBtn.textContent = nextText;
        this.quickBtn.classList.toggle('active', on);
    }

    mount() {
        const root = document.createElement('div');
        root.className = 'tmd-batch';
        const head = document.createElement('div');
        head.className = 'tmd-batch-head';
        head.innerText = this.lang.batch_title || '媒体页批量抓取';
        const count = document.createElement('span');
        count.className = 'tmd-batch-count';
        head.appendChild(count);

        const actions = document.createElement('div');
        actions.className = 'tmd-batch-actions';
        const autoBtn = document.createElement('button');
        autoBtn.className = 'primary';
        autoBtn.innerText = this.lang.batch_auto || '自动滚动';
        const manualBtn = document.createElement('button');
        manualBtn.innerText = this.lang.batch_manual || '手动滚动';
        const stopBtn = document.createElement('button');
        stopBtn.innerText = this.lang.batch_stop || '停止';
        stopBtn.disabled = true;
        const resetBtn = document.createElement('button');
        resetBtn.innerText = this.lang.batch_reset || '清零';
        actions.append(autoBtn, manualBtn, stopBtn, resetBtn);

        const capRow = document.createElement('div');
        capRow.className = 'tmd-batch-cap';
        const capLabel = document.createElement('span');
        capLabel.innerText = this.lang.batch_cap || '单次上限';
        const capInput = document.createElement('input');
        capInput.type = 'number';
        capInput.min = '10';
        capInput.max = '20000';
        capInput.step = '10';
        capInput.value = String(this.cap);
        capInput.onchange = () => {
            const value = parseInt(capInput.value, 10);
            this.cap = Number.isFinite(value) ? Math.min(20000, Math.max(10, value)) : 2000;
            capInput.value = String(this.cap);
            this.update();
        };
        capRow.append(capLabel, capInput);

        const quickBtn = document.createElement('button');
        quickBtn.type = 'button';
        quickBtn.className = 'tmd-batch-quick';
        quickBtn.onclick = () => this.app.quickSelect?.toggle();

        const pause = document.createElement('div');
        pause.className = 'tmd-batch-pause';

        const hideBtn = document.createElement('button');
        hideBtn.type = 'button';
        hideBtn.className = 'tmd-batch-hide';
        hideBtn.title = this.lang.batch_hide || '收起面板';
        hideBtn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" '
            + 'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
        hideBtn.onclick = () => this.setExpanded(false);

        root.append(head, actions, capRow, quickBtn, pause, hideBtn);
        document.body.appendChild(root);

        const fab = document.createElement('div');
        fab.className = 'tmd-batch-fab';
        fab.setAttribute('role', 'button');
        fab.tabIndex = 0;
        fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
            + 'stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v9"/><path d="m8 9 4 4 4-4"/>'
            + '<path d="M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3"/></svg>'
            + '<span class="tmd-batch-badge"></span>';
        fab.onclick = () => this.setExpanded(!this.expanded);
        fab.onkeydown = ev => {
            if (ev.key !== 'Enter' && ev.key !== ' ') return;
            ev.preventDefault();
            this.setExpanded(!this.expanded);
        };
        document.body.appendChild(fab);

        this.root = root;
        this.fab = fab;
        this.badgeEl = fab.querySelector('.tmd-batch-badge');
        this.hideBtn = hideBtn;
        this.pauseEl = pause;
        this.root.classList.toggle('tmd-dark-theme', this.app.storage.theme === 'dark');
        fab.classList.toggle('tmd-dark-theme', this.app.storage.theme === 'dark');
        this.capInput = capInput;
        this.countEl = count;
        this.autoBtn = autoBtn;
        this.stopBtn = stopBtn;
        this.manualBtn = manualBtn;
        this.resetBtn = resetBtn;
        this.quickBtn = quickBtn;

        autoBtn.onclick = () => this.start('auto');
        manualBtn.onclick = () => this.start('manual');
        stopBtn.onclick = () => this.stop();
        resetBtn.onclick = () => this.reset();
        this.setExpanded(false);
        this.syncQuickButton();
        this.update();
    }

    unmount() {
        this.stop();
        this.root?.remove();
        this.fab?.remove();
        this.root = null;
        this.fab = null;
        this.badgeEl = null;
        this.hideBtn = null;
        this.expanded = false;
        this.pauseEl = null;
        this.capInput = null;
        this.countEl = null;
        this.autoBtn = null;
        this.stopBtn = null;
        this.manualBtn = null;
        this.resetBtn = null;
        this.quickBtn = null;
    }

    update() {
        if (!this.countEl) return;
        const { collected, queued, saved, skipped } = this.counts;
        const text = (key, fallback, n) => (this.lang[key] || fallback).replace('{n}', n);
        this.countEl.innerText = text('batch_collected', '已发现 {n} 条', collected)
            + ` · ${text('batch_queued', '入队 {n} 条', queued)}`
            + (saved ? ` · ${text('batch_saved', '已保存 {n} 条', saved)}` : '')
            + ` · ${text('batch_skipped', '跳过 {n} 条', skipped)}`
            + (this.pending.length ? ` · ${text('batch_pending', '待下载 {n} 条', this.pending.length)}` : '')
            + (this.collecting ? ` · ${this.cap - collected}` : '');
        if (this.stopBtn) this.stopBtn.disabled = !this.running;
        if (this.autoBtn) this.autoBtn.disabled = this.running;
        // With the panel collapsed the corner button carries the progress.
        if (this.fab) this.fab.classList.toggle('running', this.running);
        if (this.badgeEl) {
            const left = this.active + this.pending.length;
            this.badgeEl.textContent = this.running && left ? String(left) : '';
        }
    }

    // History writes during a batch are coalesced; the storage layer owns the timer.
    beginWriteBatch() {
        if (this.app?.storage?.beginBatch) this.app.storage.beginBatch();
    }

    endWriteBatch() {
        if (this.app?.storage?.endBatch) this.app.storage.endBatch().catch(() => {});
    }

    reset() {
        this.seen.clear();
        this.pending.length = 0;
        this.releaseQueued();
        this.counts = { collected: 0, queued: 0, saved: 0, skipped: 0 };
        if (this.running) this.beginWriteBatch();
        else this.endWriteBatch();
        this.pump();
    }

    // The badge currently drawn on the page for this status id, if that tile is mounted.
    findBadge(id) {
        if (typeof document === 'undefined' || !document.querySelector) return null;
        return document.querySelector(`.tmd-down[data-tmd-status="${id}"]`);
    }

    // The tile badge turns amber the moment the item enters the queue, so the page
    // shows who is waiting instead of looking untouched until the download starts.
    markQueued(id) {
        const btn = this.findBadge(id);
        if (!btn || !btn.classList.contains('download')) return;
        this.app.ui.setButtonStatus(btn, 'queued', this.lang.batch_waiting || '排队中');
        this.queuedIds.add(id);
    }

    // Hand every still-waiting badge back to its normal look (stop / reset).
    releaseQueued() {
        for (const id of this.queuedIds) {
            const btn = this.findBadge(id);
            if (!btn || !btn.classList.contains('queued')) continue;
            const saved = this.app.storage.isDownloaded(id);
            this.app.ui.setButtonStatus(btn, saved ? 'exist' : 'download',
                saved ? this.lang.completed : this.lang.download);
        }
        this.queuedIds.clear();
    }

    start(mode) {
        if (!MediaBatch.isMediaPage()) return;
        if (this.running) this.stop();
        this.mode = mode;
        this.running = true;
        this.collecting = true;
        this.idleRounds = 0;
        // One coalesced write per 1.5 s instead of one full rewrite per saved item.
        this.beginWriteBatch();
        this.attach();
        this.update();
        this.scan();
        if (mode === 'manual') {
            Toast.show(this.lang.batch_manual_hint || '', 4500);
        } else {
            this.autoLoop();
        }
    }

    // Reaching the cap or the end of the page only stops collecting: what was found
    // already still downloads. Only a stop pressed by the user drops the rest.
    stop(reason = '') {
        const wasRunning = this.running;
        this.collecting = false;
        this.mode = '';
        this.detach();
        if (reason === 'cap' || reason === 'end') {
            this.pump();
            this.update();
            if (!wasRunning) return;
            if (reason === 'cap') Toast.show((this.lang.batch_cap_reached || '').replace('{n}', this.cap), 4500);
            else Toast.show(this.lang.batch_end || '', 3500);
            return;
        }
        this.running = false;
        this.pending.length = 0;
        this.releaseQueued();
        this.endWriteBatch();
        this.update();
    }

    attach() {
        this.detach();
        const schedule = () => {
            clearTimeout(this.scanTimer);
            this.scanTimer = setTimeout(() => this.scan(), 300);
        };
        this.observer = new MutationObserver(schedule);
        this.observer.observe(document.body, {
            subtree: true, childList: true,
            attributes: true, attributeFilter: ['src', 'href', 'data-href', 'class'],
        });
        // Lazy loaded images only get their src once they scroll into view. Scan while
        // scrolling too (throttled), not only after it stops: the photo grid changes
        // row heights as images arrive, so a row can otherwise slide past the viewport
        // between two settled scans and never be collected.
        this.lastScrollScan = 0;
        this.scrollHandler = () => {
            const now = Date.now();
            if (now - this.lastScrollScan >= 180) {
                this.lastScrollScan = now;
                this.scan();
            }
            schedule();
        };
        window.addEventListener('scroll', this.scrollHandler, { passive: true });
    }

    detach() {
        this.observer?.disconnect();
        this.observer = null;
        if (this.scrollHandler) window.removeEventListener('scroll', this.scrollHandler);
        this.scrollHandler = null;
        clearTimeout(this.scanTimer);
    }

    isTileInViewport(tile) {
        if (!tile) return false;
        const rect = tile.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        const height = window.innerHeight || document.documentElement.clientHeight || 0;
        // X mounts far more cards below the fold than the viewport shows, so those
        // must wait until the page scrolls to them. Cards at or above the viewport are
        // already passed: keep them too, in case one was mounted late or jumped past
        // when the grid resized while images loaded.
        const margin = 80;
        return rect.top <= height + margin;
    }

    hasMedia(tile) {
        if (tile.querySelector('video, [data-testid="videoPlayer"], [data-testid="videoComponent"], div[role="progressbar"]')) return true;
        const img = tile.querySelector([
            'img[src*="pbs.twimg.com/media"]',
            'img[src*="pbs.twimg.com/ext_tw_video_thumb"]',
            'img[src*="pbs.twimg.com/amplify_video_thumb"]',
            'img[src*="pbs.twimg.com/tweet_video_thumb"]',
            'img[srcset*="pbs.twimg.com/media"]',
        ].join(','));
        if (img) return true;
        // Lazy tile whose <img> has no src yet, or a GIF/video tile without a thumb:
        // the tile link itself opens a photo/video viewer, so the tile is media.
        return Array.from(tile.querySelectorAll('a[href*="/status/"], [data-href*="/status/"]')).some(link =>
            /\/(photo|video)\/\d+/.test(link.getAttribute('href') || link.getAttribute('data-href') || ''));
    }

    scan() {
        if (!this.collecting || !this.root) return;
        // Photo/media grids wrap cards in [role="listitem"], while the video tab uses
        // normal timeline articles. Accept both so auto-scroll can collect video posts.
        const tileSelector = '[role="listitem"], article[data-testid="tweet"], article[role="article"]';
        const links = document.querySelectorAll(
            '[role="listitem"] a[href*="/status/"], [role="listitem"] [data-href*="/status/"], '
            + 'article[data-testid="tweet"] a[href*="/status/"], article[data-testid="tweet"] [data-href*="/status/"], '
            + 'article[role="article"] a[href*="/status/"], article[role="article"] [data-href*="/status/"]'
        );
        for (const link of links) {
            if (this.counts.collected >= this.cap) break;
            const href = link.getAttribute('href') || link.getAttribute('data-href') || '';
            const id = href.match(/\/status\/(\d+)/)?.[1];
            if (!id || this.seen.has(id)) continue;
            const tile = link.closest(tileSelector);
            if (!tile || !this.isTileInViewport(tile) || !this.hasMedia(tile)) continue;
            this.seen.add(id);
            // Scroll download dedupes by tweet id at collection time: a post already in
            // the download history is counted as saved and never queued, so no API lookup
            // and no file-level check are spent on it.
            if (this.app?.storage?.dedupeMedia && this.app.storage.isDownloaded?.(id)) {
                this.counts.saved++;
                this.update();
                continue;
            }
            this.counts.collected++;
            this.pending.push(id);
            this.markQueued(id);
        }
        this.update();
        if (this.counts.collected >= this.cap) {
            this.stop('cap');
            return;
        }
        this.pump();
    }

    pump() {
        while (this.active < this.maxActive && this.pending.length) {
            const id = this.pending.shift();
            this.active++;
            this.download(id).finally(() => {
                this.active--;
                this.pump();
            });
        }
        // Collecting is over and nothing is left: the run is finished.
        if (this.running && !this.collecting && !this.active && !this.pending.length) {
            this.running = false;
            this.endWriteBatch();
            this.update();
        }
    }

    async download(id) {
        let result = 'failed';
        this.queuedIds.delete(id);
        // Use the badge on the picture itself, so the tile shows queued / spinning /
        // completed / failed exactly as the batch moves through it.
        const btn = this.findBadge(id);
        try {
            result = await this.app.batchDownload(id, btn);
        } catch (error) {
            result = 'failed';
            if (btn) this.app.ui.setButtonStatus(btn, 'failed', 'ERROR');
        }
        if (result === 'queued') this.counts.queued++;
        else if (result === 'deduped') this.counts.saved++;
        else this.counts.skipped++;
        this.update();
        // Same pace as the thumbnail backfill: nothing here looks like a crawler.
        await BgSleep.sleep(250 + Math.floor(Math.random() * 200));
    }

    async autoLoop() {
        while (this.running && this.mode === 'auto') {
            const before = this.counts.collected + this.counts.saved + this.counts.skipped;
            const heightBefore = document.documentElement.scrollHeight;
            const yBefore = window.scrollY;
            // Smaller steps than a screen keep neighbouring scans overlapping even when
            // the grid changes row heights as lazy images load.
            window.scrollBy({ top: Math.round(window.innerHeight * (0.55 + Math.random() * 0.3)), behavior: 'smooth' });
            await BgSleep.sleep(1200 + Math.floor(Math.random() * 900));
            if (!this.running) return;
            this.scan();
            const yNow = window.scrollY;
            const heightNow = document.documentElement.scrollHeight;
            const bottom = window.innerHeight + yNow >= heightNow - 240;
            // Growing page height means X appended the next batch below the viewport;
            // that is progress even before the next scroll step reaches it. Counting
            // already-saved ids as progress keeps the loop alive across saved-only screens.
            const after = this.counts.collected + this.counts.saved + this.counts.skipped;
            const grew = heightNow > heightBefore || after > before;
            this.idleRounds = grew ? 0 : this.idleRounds + 1;
            if (this.counts.collected >= this.cap) return;
            // At the bottom X can take a moment to fetch the next batch. Only stop after
            // several quiet rounds, and re-check the page height right before giving up.
            if (bottom && this.idleRounds >= 8) {
                const heightCheck = document.documentElement.scrollHeight;
                await BgSleep.sleep(700);
                if (!this.running) return;
                if (document.documentElement.scrollHeight > heightCheck) {
                    this.idleRounds = 0;
                    continue;
                }
                this.stop('end');
                return;
            }
            // Not at the bottom but neither scrolling nor growing: the page is stuck.
            if (!bottom && Math.abs(yNow - yBefore) < 4 && this.idleRounds >= 8) {
                this.stop('end');
                return;
            }
        }
    }
}

// Quick select for the media / photos grid, modelled on the imgdedup tool:
// Alt+S turns it on, clicking a tile toggles it, holding and dragging draws a
// box that toggles every intersected tile (auto-scrolling at the page edges),
// and the selected tiles are downloaded together from the bottom bar.
class QuickSelect {
    constructor(app) {
        this.app = app;
        this.active = false;
        this.downloading = false;
        this.stopFlag = false;
        this.selected = new Set();
        this.path = typeof location !== 'undefined' ? location.pathname : '';
        this.bar = null;
        this.tagEl = null;
        this.countEl = null;
        this.downloadBtn = null;
        this.clearBtn = null;
        this.stopBtn = null;
        this.exitBtn = null;
        this.allBtn = null;
        this.marquee = null;
        this.drag = null;
        this.clickGuard = 0;
        this.progress = { done: 0, total: 0 };
        this.targetsCache = null;
        this.targetsDirty = true;
        this.lastTargetsScan = 0;
        this.scrolling = false;
        this.scrollTimer = 0;
        this.dormant = false;
        this.targetsTimer = 0;
        this.tileIdCache = new WeakMap();
        this.mediaCache = new WeakMap();
        this.dragRaf = 0;
        this.dragRects = null;
        this.dragRectsDirty = true;
        this.lastDragRectScan = 0;
        this.hitSet = new Set();
        this.moveThreshold = 10;
        this.autoScrollEdge = 50;
        this.autoScrollMaxSpeed = 20;
    }

    get lang() {
        return this.app.ui?.lang || {};
    }

    init() {
        this.injectCSS();
        this.bind();
        this.app.batch?.syncQuickButton?.();
        this.sync();
    }

    bind() {
        document.addEventListener('keydown', e => this.onKeyDown(e), true);
        document.addEventListener('pointerdown', e => this.onPointerDown(e), true);
        document.addEventListener('pointermove', e => this.onPointerMove(e), true);
        window.addEventListener('pointerup', e => this.onPointerUp(e), true);
        window.addEventListener('pointercancel', () => this.cancelDrag(), true);
        document.addEventListener('click', e => this.onClick(e), true);
        document.addEventListener('dragstart', e => this.onDragStart(e), true);
        document.addEventListener('selectstart', e => this.onSelectStart(e), true);
        window.addEventListener('blur', () => this.cancelDrag());
        window.addEventListener('scroll', () => {
            if (this.dormant) return;
            this.targetsDirty = true;
            this.scrolling = true;
            clearTimeout(this.scrollTimer);
            this.scrollTimer = setTimeout(() => {
                this.scrollTimer = 0;
                this.scrolling = false;
                if (this.dormant) return;
                if (this.drag && this.drag.active) {
                    this.dragRectsDirty = true;
                    this.requestDragFrame();
                }
                if (this.needsBar() || this.selected.size) this.sync();
            }, 160);
            // Wheel/scroll changes the pointer's document position; refresh the
            // marquee on the next frame instead of only on pointer moves.
            if (this.drag && this.drag.active) this.requestDragFrame();
        }, { passive: true, capture: true });
        window.addEventListener('resize', () => {
            if (this.drag && this.drag.active) {
                this.dragRectsDirty = true;
                this.requestDragFrame();
            }
        }, { passive: true });
    }

    setDormant(dormant) {
        const want = !!dormant;
        if (want === this.dormant) return;
        this.dormant = want;
        if (want) {
            this.cancelDrag();
            clearTimeout(this.scrollTimer);
            this.scrollTimer = 0;
            this.scrolling = false;
        } else {
            this.targetsDirty = true;
        }
    }

    injectCSS() {
        if (document.getElementById('tmd-quick-css')) return;
        // Native browser cursor: rendered on the OS/compositor cursor path at full
        // mouse-polling rate, independent of main-thread JS work. The previous DOM
        // crosshair div was moved via rAF + transform on every pointer move, so it
        // visibly stuttered whenever X or image decoding kept the main thread busy.
        const cursorSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">'
            + '<circle cx="16" cy="16" r="13" fill="none" stroke="rgba(255,255,255,0.95)" stroke-width="5"/>'
            + '<circle cx="16" cy="16" r="11.5" fill="rgba(29,155,240,0.10)" stroke="#1d9bf0" stroke-width="2"/>'
            + '<path d="M8.5 16h15M16 8.5v15" stroke="#1d9bf0" stroke-width="2.2" stroke-linecap="round"/>'
            + '</svg>';
        const nativeCursor = `url("data:image/svg+xml,${encodeURIComponent(cursorSvg)}") 16 16, crosshair`;
        const style = document.createElement('style');
        style.id = 'tmd-quick-css';
        style.textContent = `
body.tmd-quick-on, body.tmd-quick-on * {cursor: ${nativeCursor} !important;}
body.tmd-quick-on .tmd-batch, body.tmd-quick-on .tmd-batch *,
body.tmd-quick-on .tmd-batch-fab, body.tmd-quick-on .tmd-batch-fab *,
body.tmd-quick-on .tmd-qbar, body.tmd-quick-on .tmd-qbar *,
body.tmd-quick-on .tmd-history-btn, body.tmd-quick-on .tmd-history-btn *,
body.tmd-quick-on .tmd-status, body.tmd-quick-on .tmd-status *,
body.tmd-quick-on .tmd-fail-panel, body.tmd-quick-on .tmd-fail-panel * {cursor: pointer !important;}
body.tmd-quick-on input:not([type="checkbox"]):not([type="radio"]), body.tmd-quick-on textarea,
body.tmd-quick-on [contenteditable="true"] {cursor: text !important;}
body.tmd-quick-on .tmd-modal-wrapper, body.tmd-quick-on .tmd-modal-wrapper * {cursor: auto !important;}
body.tmd-quick-on .tmd-modal-wrapper button, body.tmd-quick-on .tmd-modal-wrapper select,
body.tmd-quick-on .tmd-modal-wrapper input[type="checkbox"] {cursor: pointer !important;}
body.tmd-quick-selecting {user-select: none; -webkit-user-select: none;}
.tmd-qsel {position: relative !important;}
.tmd-qring {position: absolute; inset: 0; z-index: 3; box-sizing: border-box; pointer-events: none;
    border: 3px solid #1d9bf0; border-radius: inherit;}
.tmd-qring > span {position: absolute; top: 6px; left: 6px; width: 22px; height: 22px; border-radius: 50%;
    background: #1d9bf0; display: flex; align-items: center; justify-content: center;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);}
.tmd-qhit {outline: 2px dashed rgba(29, 155, 240, 0.85) !important; outline-offset: -2px !important;}
.tmd-quick-marquee {position: fixed; left: 0; top: 0; z-index: 10000; display: none; box-sizing: border-box;
    border: 1px solid #1d9bf0; border-radius: 2px; background: rgba(29, 155, 240, 0.13); pointer-events: none;
    will-change: transform; contain: layout paint;}
.tmd-qbar {position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%);
    z-index: 9999; zoom: var(--tmd-scale, 1); display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 10px; row-gap: 6px;
    max-width: calc(100vw - 28px); box-sizing: border-box; padding: 9px 13px; border-radius: 22px;
    background: #fff; border: 1px solid #cfd9de; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18);
    font-size: 13px; color: #0f1419; white-space: nowrap;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", sans-serif;}
.tmd-qbar.tmd-dark-theme {background: #1e2732; border-color: #38444d; color: #fff;}
.tmd-qbar .tmd-qtag {display: inline-block; padding: 2px 8px; border-radius: 6px; background: #e8f0fe;
    color: #1a56b0; font-size: 12px; font-weight: 600;}
.tmd-qbar.tmd-dark-theme .tmd-qtag {background: rgba(29, 155, 240, 0.2); color: #8ecdf7;}
.tmd-qbar .tmd-qcount {font-variant-numeric: tabular-nums;}
.tmd-qbar button {padding: 6px 13px; border: 1px solid #cfd9de; border-radius: 99px; background: #eff3f4;
    color: #0f1419; font-size: 13px; font-weight: bold; cursor: pointer; transition: 0.2s;}
.tmd-qbar button:hover {background: #e1e8ed;}
.tmd-qbar.tmd-dark-theme button {background: #1e2732; border-color: #38444d; color: #fff;}
.tmd-qbar.tmd-dark-theme button:hover {background: #2c3640;}
.tmd-qbar button.primary {background: #1d9bf0; border-color: #1d9bf0; color: #fff;}
.tmd-qbar button.primary:hover {background: #1a8cd8;}
.tmd-qbar button:disabled {opacity: 0.5; cursor: default;}
.tmd-qbar button[hidden] {display: none;}
.tmd-batch-quick {display: block; width: 100%; margin-top: 9px; padding: 7px 11px; border: 1px solid #cfd9de;
    border-radius: 99px; background: #eff3f4; color: #0f1419; font-size: 13px; font-weight: bold;
    cursor: pointer; transition: 0.2s;}
.tmd-batch-quick:hover {background: #e1e8ed;}
.tmd-batch.tmd-dark-theme .tmd-batch-quick {background: #1e2732; border-color: #38444d; color: #fff;}
.tmd-batch.tmd-dark-theme .tmd-batch-quick:hover {background: #2c3640;}
.tmd-batch-quick.active, .tmd-batch.tmd-dark-theme .tmd-batch-quick.active {background: #1d9bf0; border-color: #1d9bf0; color: #fff;}
`;
        (document.head || document.documentElement).appendChild(style);
    }

    // Follows the media page: closing when navigating away, clearing when the
    // profile changes, and re-applying the rings after X re-renders tiles.
    sync() {
        if (this.dormant) return;
        const onMedia = MediaBatch.isMediaPage();
        if (this.active && !onMedia) this.setActive(false, { silent: true });
        if (location.pathname !== this.path) {
            this.path = location.pathname;
            this.targetsDirty = true;
            if (this.active) {
                this.selected.clear();
                this.applyVisuals();
                this.updateBar();
            }
        }
        if (!onMedia) {
            if (this.bar) this.removeBar();
            return;
        }
        // While the page is scrolling, keep the bar as is and defer ring repair
        // until scrolling settles; the scroll handler re-syncs after 160ms.
        if (this.scrolling) return;
        if (this.needsBar()) {
            if (this.selected.size) this.applyVisuals();
            if (!this.bar || !this.bar.isConnected) {
                this.bar = null;
                this.mountBar();
            }
            this.updateBar();
        } else if (this.bar) {
            this.removeBar();
        }
    }

    needsBar() {
        return this.active || this.downloading || this.selected.size > 0;
    }

    removeBar() {
        if (this.bar && this.bar.remove) this.bar.remove();
        this.bar = null;
        this.tagEl = null;
        this.countEl = null;
        this.downloadBtn = null;
        this.clearBtn = null;
        this.stopBtn = null;
        this.exitBtn = null;
        this.allBtn = null;
    }

    // Keep the bar visible after leaving quick-select mode while items are
    // still selected or a download is running, so the download command and
    // progress remain available until the run finishes.
    syncBar() {
        if (!MediaBatch.isMediaPage() || !this.needsBar()) {
            if (this.bar) this.removeBar();
            return;
        }
        if (!this.bar || !this.bar.isConnected) {
            this.bar = null;
            this.mountBar();
        }
        this.updateBar();
    }

    toggle() {
        this.setActive(!this.active);
    }

    setActive(on, opts = {}) {
        const want = !!on;
        if (want && !MediaBatch.isMediaPage()) {
            if (!opts.silent) Toast.show(this.lang.quick_only_media || 'Quick select works on a media / photos page', 2600);
            return;
        }
        if (want === this.active) return;
        this.active = want;
        if (!want) {
            this.cancelDrag();
            this.applyVisuals();
            document.body.classList.remove('tmd-quick-selecting');
            this.syncBar();
            document.body.classList.remove('tmd-quick-on');
            if (!opts.silent) Toast.show(this.lang.quick_hint_off || 'Quick select off', 1200);
        } else {
            this.path = location.pathname;
            this.targetsDirty = true;
            this.app.photo?.apply?.();
            document.body.classList.add('tmd-quick-on');
            this.syncBar();
            this.applyVisuals();
            Toast.show(this.lang.quick_hint_on || 'Quick select on', 3600);
        }
        this.app.batch?.syncQuickButton?.();
    }

    mountBar() {
        if (this.bar) return;
        const bar = document.createElement('div');
        bar.className = 'tmd-qbar';
        const tag = document.createElement('span');
        tag.className = 'tmd-qtag';
        const count = document.createElement('span');
        count.className = 'tmd-qcount';
        const mkBtn = (cls, onClick) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = cls;
            btn.onclick = e => {
                e.preventDefault();
                e.stopPropagation();
                onClick();
            };
            return btn;
        };
        const allBtn = mkBtn('', () => this.selectAll());
        const downloadBtn = mkBtn('primary', () => this.downloadSelected());
        const clearBtn = mkBtn('', () => {
            this.selected.clear();
            this.clearVisuals();
            this.syncBar();
        });
        const stopBtn = mkBtn('', () => { this.stopFlag = true; });
        stopBtn.hidden = true;
        const exitBtn = mkBtn('', () => this.setActive(false));
        bar.append(tag, count, allBtn, downloadBtn, clearBtn, stopBtn, exitBtn);
        document.body.appendChild(bar);
        this.bar = bar;
        this.tagEl = tag;
        this.countEl = count;
        this.allBtn = allBtn;
        this.downloadBtn = downloadBtn;
        this.clearBtn = clearBtn;
        this.stopBtn = stopBtn;
        this.exitBtn = exitBtn;
    }

    updateBar() {
        if (!this.bar) return;
        const lang = this.lang;
        // Diff writes: innerText/property assignment on every tick used to replace
        // text nodes and fire MutationObservers even when nothing changed.
        const setText = (el, value) => { if (el && el.textContent !== value) el.textContent = value; };
        const setBool = (el, prop, value) => { if (el && el[prop] !== value) el[prop] = value; };
        this.bar.classList.toggle('tmd-dark-theme', this.app.storage?.theme === 'dark');
        setText(this.tagEl, lang.quick_select || 'Quick select');
        if (this.allBtn) {
            setText(this.allBtn, lang.quick_all || 'Select all');
            setBool(this.allBtn, 'hidden', !this.active);
            setBool(this.allBtn, 'disabled', this.downloading);
        }
        setText(this.downloadBtn, lang.quick_download || 'Download selected');
        setText(this.clearBtn, lang.quick_clear || 'Clear');
        setText(this.stopBtn, lang.batch_stop || 'Stop');
        setText(this.exitBtn, lang.quick_exit || 'Exit');
        if (this.countEl) {
            setText(this.countEl, this.downloading
                ? (lang.quick_downloading || 'Downloading selected: {d}/{t}')
                    .replace('{d}', this.progress.done).replace('{t}', this.progress.total)
                : (lang.quick_selected || '{n} selected').replace('{n}', this.selected.size));
        }
        setBool(this.downloadBtn, 'disabled', this.downloading || !this.selected.size);
        setBool(this.clearBtn, 'disabled', this.downloading || !this.selected.size);
        setBool(this.stopBtn, 'hidden', !this.downloading);
        if (this.exitBtn) {
            // Exiting is allowed while downloading: the bar stays visible with
            // progress and stop controls and closes by itself when done.
            setBool(this.exitBtn, 'hidden', !this.active);
            setBool(this.exitBtn, 'disabled', false);
        }
    }

    // ---- selection targets ------------------------------------------------

    tileId(tile) {
        if (!tile) return '';
        const cache = this.tileIdCache || (this.tileIdCache = new WeakMap());
        const cached = cache.get(tile);
        if (cached && cached.link?.isConnected !== false) {
            const raw = cached.link.getAttribute('data-href') || cached.link.getAttribute('href') || '';
            if (raw === cached.raw) return cached.id;
        }
        const link = tile.querySelector?.('[data-href*="/status/"], a[href*="/status/"]');
        if (!link) return '';
        const raw = link.getAttribute('data-href') || link.getAttribute('href') || '';
        const id = raw.match(/\/status\/(\d+)(?:[/?#]|$)/)?.[1] || '';
        if (id) cache.set(tile, { link, raw, id });
        return id;
    }

    hasMedia(tile) {
        const cache = this.mediaCache || (this.mediaCache = new WeakMap());
        if (cache.get(tile)) return true;
        let yes = !!tile.querySelector('.tmd-media');
        if (!yes && this.app.batch?.hasMedia) yes = this.app.batch.hasMedia(tile);
        if (yes) cache.set(tile, true);
        return yes;
    }

    isTarget(tile, skipRect = false) {
        if (!tile || !tile.matches) return false;
        const isCell = tile.classList?.contains('tmd-photo-cell');
        const isItem = isCell || tile.matches('[role="listitem"]');
        if (!isItem) return false;
        if (isCell) {
            // PhotoGridEnhancer only tags cells inside a detected photo grid
            // (and skips modals), so one scope check is enough here.
            if (!tile.closest('.tmd-photo-grid')) return false;
        } else {
            if (tile.closest('.tmd-modal-wrapper')) return false;
            if (!tile.closest('[role="list"]') && !tile.closest('.tmd-photo-grid')) return false;
        }
        if (!skipRect) {
            const rect = tile.getBoundingClientRect?.();
            if (!rect || rect.width <= 1 || rect.height <= 1) return false;
        }
        return !!(this.tileId(tile) && this.hasMedia(tile));
    }

    tiles(force = false) {
        const now = performance.now();
        if (!force && this.targetsCache && !this.targetsDirty) return this.targetsCache;
        // Continuous scrolling (including marquee edge auto-scroll) invalidates
        // the cache on every scroll event. Rebuilding it every animation frame
        // is what made box-selecting feel heavy, so reuse the cache briefly.
        if (!force && this.targetsCache && this.scrolling && now - this.lastTargetsScan < 200) {
            return this.targetsCache;
        }
        const out = [];
        // querySelectorAll on a selector list returns unique nodes in document
        // order, so no extra dedupe Set is needed. Bulk scans skip the per-cell
        // getBoundingClientRect check: hidden/zero-size tiles simply cannot be
        // hit by the marquee, and clicks still validate the rect in isTarget().
        document.querySelectorAll('.tmd-photo-cell, [role="list"] [role="listitem"]').forEach(tile => {
            if (this.isTarget(tile, true)) out.push(tile);
        });
        this.targetsCache = out;
        this.targetsDirty = false;
        this.lastTargetsScan = now;
        // The cached marquee rects are keyed to this tile list; refresh them
        // lazily on the next drag frame instead of reading layout right now.
        this.dragRectsDirty = true;
        return out;
    }

    // PhotoGrid's observer already watches the whole page; use it to mark the
    // target cache dirty only when the page structure actually changes, instead
    // of rebuilding the full tile list on every one-second sync tick.
    markTargetsDirty() {
        if (this.dormant) return;
        this.targetsDirty = true;
        // While a marquee is active, DOM mutations can move tiles. Scrolling
        // mutates constantly, so only flag immediately when the page is still;
        // the 180ms drag refresh handles the scrolling case.
        if (this.drag && this.drag.active && !this.scrolling) {
            this.dragRectsDirty = true;
            this.requestDragFrame();
        }
        if (this.scrolling || !(this.active || this.selected.size)) return;
        if (this.targetsTimer) clearTimeout(this.targetsTimer);
        this.targetsTimer = setTimeout(() => {
            this.targetsTimer = 0;
            if (this.dormant || this.scrolling) return;
            if (this.active || this.selected.size) this.sync();
        }, 180);
    }

    hasDirectRing(tile) {
        const kids = tile.children || [];
        for (let i = 0; i < kids.length; i++) {
            if (kids[i].classList?.contains('tmd-qring')) return true;
        }
        return false;
    }

    setTileVisual(tile, on) {
        if (!tile || !tile.classList) return;
        if (on) {
            if (!tile.classList.contains('tmd-qsel')) tile.classList.add('tmd-qsel');
            if (this.hasDirectRing(tile)) return;
            const ring = document.createElement('div');
            ring.className = 'tmd-qring';
            ring.innerHTML = '<span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#fff" '
                + 'stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span>';
            tile.appendChild(ring);
        } else {
            if (tile.classList.contains('tmd-qsel')) tile.classList.remove('tmd-qsel');
            const kids = tile.children || [];
            for (let i = kids.length - 1; i >= 0; i--) {
                if (kids[i].classList?.contains('tmd-qring')) kids[i].remove();
            }
        }
    }

    clearVisuals() {
        document.querySelectorAll('.tmd-qsel').forEach(tile => this.setTileVisual(tile, false));
        document.querySelectorAll('.tmd-qring').forEach(ring => ring.remove());
    }

    // Only decorate tiles near the viewport. Selecting all on a long media page
// used to append a ring (border + badge + SVG) to every mounted tile at once,
// which could take the tab down once the grid held hundreds of images.
    tileNearViewport(tile) {
        let r;
        try { r = tile?.getBoundingClientRect?.(); } catch (e) { return true; }
        if (!r) return true;
        if (r.width <= 0 && r.height <= 0) return false;
        const h = window.innerHeight || 0;
        const band = Math.max(h, 600) + 200;
        return r.bottom >= -200 && r.top <= band;
    }

    applyVisuals() {
        const selected = this.selected;
        if (!selected.size) {
            document.querySelectorAll('.tmd-qsel').forEach(tile => this.setTileVisual(tile, false));
            document.querySelectorAll('.tmd-qring').forEach(ring => ring.remove());
            return;
        }
        document.querySelectorAll('.tmd-qsel').forEach(tile => {
            const id = this.tileId(tile);
            if (!id || !selected.has(id) || (tile.isConnected === false)) this.setTileVisual(tile, false);
        });
        document.querySelectorAll('.tmd-qring').forEach(ring => {
            const tile = ring.parentElement;
            if (!tile || !tile.classList.contains('tmd-qsel') || !this.tileNearViewport(tile)) ring.remove();
        });
        const tiles = this.tiles();
        for (let i = 0; i < tiles.length; i++) {
            const tile = tiles[i];
            if (!selected.has(this.tileId(tile))) continue;
            if (!tile.classList.contains('tmd-qsel')) tile.classList.add('tmd-qsel');
            if (!this.hasDirectRing(tile) && this.tileNearViewport(tile)) this.setTileVisual(tile, true);
        }
    }

    toggleTile(tile) {
        const id = this.tileId(tile);
        if (!id) return;
        const on = !this.selected.has(id);
        if (on) this.selected.add(id); else this.selected.delete(id);
        // A multi-photo tweet appears as several tiles with the same status id;
        // keep every matching tile's ring in sync with the shared selection.
        this.setTileVisual(tile, on);
        const tiles = this.tiles();
        for (let i = 0; i < tiles.length; i++) {
            const other = tiles[i];
            if (other !== tile && this.tileId(other) === id) this.setTileVisual(other, on);
        }
        this.updateBar();
    }

    // Select every currently mounted media tile without toggling existing
    // picks (mirrors the reference selection mode's "select all displayed").
    selectAll() {
        if (!this.active || this.downloading) return;
        const tiles = this.tiles();
        const added = new Set();
        for (let i = 0; i < tiles.length; i++) {
            const tile = tiles[i];
            if (tile.isConnected === false) continue;
            const id = this.tileId(tile);
            if (!id || this.selected.has(id)) continue;
            this.selected.add(id);
            added.add(id);
        }
        if (added.size) this.applyVisuals();
        this.updateBar();
        if (!tiles.length) {
            Toast.show(this.lang.quick_none || 'No selectable media on this page', 1600);
        } else {
            Toast.show((this.lang.quick_all_added || 'All displayed selected (+{n})').replace('{n}', added.size), 1400);
        }
    }

    // Commit a marquee by toggle, deduplicating status ids first so a tweet
    // with several photos inside the box toggles once instead of cancelling out.
    commitBoxSelection(hits) {
        const ids = new Set();
        for (let i = 0; i < hits.length; i++) {
            const id = this.tileId(hits[i]);
            if (id) ids.add(id);
        }
        if (!ids.size) return 0;
        ids.forEach(id => {
            if (this.selected.has(id)) this.selected.delete(id);
            else this.selected.add(id);
        });
        this.applyVisuals();
        this.updateBar();
        return ids.size;
    }

    // ---- pointer / keyboard ----------------------------------------------

    overUi(target) {
        return !!(target && target.closest
            && target.closest('.tmd-batch, .tmd-batch-fab, .tmd-qbar, .tmd-history-btn, .tmd-status, .tmd-fail-panel, .tmd-modal-wrapper'));
    }

    onKeyDown(e) {
        if (e.key === 'Escape' && this.drag) {
            e.preventDefault();
            e.stopPropagation();
            this.cancelDrag();
            return;
        }
        if (!e.altKey || e.ctrlKey || e.metaKey) return;
        if (!(e.code === 'KeyS' || (e.key && e.key.toLowerCase() === 's'))) return;
        const t = e.target;
        if (t && t.closest && t.closest('input, textarea, [contenteditable="true"], .tmd-modal-wrapper')) return;
        if (!this.active && !MediaBatch.isMediaPage()) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        this.toggle();
    }

    canStartOn(t) {
        if (!t || !t.closest) return false;
        return !t.closest('.tmd-batch, .tmd-batch-fab, .tmd-qbar, .tmd-history-btn, .tmd-status, .tmd-fail-panel, '
            + '.tmd-modal-wrapper, input, button, select, textarea, summary, [contenteditable="true"], '
            + '[role="banner"], [role="navigation"]');
    }

    // ---- marquee gesture: desktop mouse -------------------------------------

    onPointerDown(e) {
        if (!this.active || e.button !== 0 || document.hidden) return;
        if (typeof document.hasFocus === 'function' && !document.hasFocus()) return;
        if (!this.canStartOn(e.target)) return;
        if (this.drag) this.cancelDrag();
        this.clickGuard = 0;
        this.drag = {
            sx: e.clientX + (window.scrollX || 0), sy: e.clientY + (window.scrollY || 0),
            clientX: e.clientX, clientY: e.clientY,
            pointerId: e.pointerId, active: false,
        };
    }

    onPointerMove(e) {
        // Cursor movement is handled by the browser's native cursor layer; no
        // per-move DOM work or rAF loop is needed when not dragging.
        if (!this.active) return;
        const d = this.drag;
        if (!d || e.pointerId !== d.pointerId) return;
        // A missed pointerup (released outside the window) leaves buttons at 0.
        if (e.buttons === 0) { this.cancelDrag(); return; }
        d.clientX = e.clientX;
        d.clientY = e.clientY;
        if (!d.active) {
            if (Math.hypot(e.clientX + (window.scrollX || 0) - d.sx,
                e.clientY + (window.scrollY || 0) - d.sy) < this.moveThreshold) return;
            this.beginDrag();
        } else {
            this.requestDragFrame();
        }
        if (e.cancelable) e.preventDefault();
    }

    onPointerUp(e) {
        const d = this.drag;
        if (!d || e.pointerId !== d.pointerId) return;
        if (!d.active) { this.cancelDrag(); return; }
        d.clientX = e.clientX;
        d.clientY = e.clientY;
        const hits = this.hitsAt(e.clientX + (window.scrollX || 0), e.clientY + (window.scrollY || 0), true);
        this.cancelDrag();
        this.guardClick();
        const n = this.commitBoxSelection(hits);
        if (n) Toast.show((this.lang.quick_box_toggled || 'Box select: toggled {n} items').replace('{n}', n), 1100);
    }

    guardClick() {
        this.clickGuard = performance.now() + 400;
        setTimeout(() => { this.clickGuard = 0; }, 420);
    }

    onClick(e) {
        if (!this.active) return;
        const t = e.target;
        if (t && t.closest && t.closest('.tmd-qbar, .tmd-batch, .tmd-batch-fab, .tmd-history-btn, .tmd-status, '
            + '.tmd-fail-panel, .tmd-modal-wrapper')) return;
        if (this.clickGuard && performance.now() < this.clickGuard) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation?.();
            this.clickGuard = 0;
            return;
        }
        const tile = t && t.closest
            ? (t.closest('.tmd-photo-cell, [role="listitem"]') || t.closest('[role="listitem"]'))
            : null;
        if (!tile || !this.isTarget(tile)) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        this.toggleTile(tile);
    }

    onDragStart(e) {
        if (!this.active) return;
        const t = e.target;
        if (t && t.closest && t.closest('input, textarea, [contenteditable="true"]')) return;
        e.preventDefault();
    }

    onSelectStart(e) {
        if (!this.active) return;
        const t = e.target;
        if (t && t.closest && t.closest('input, textarea, [contenteditable="true"]')) return;
        e.preventDefault();
    }

    // ---- marquee + edge auto-scroll --------------------------------------

    dragRect(x, y) {
        const d = this.drag || { sx: x, sy: y };
        return {
            left: Math.min(d.sx, x), top: Math.min(d.sy, y),
            right: Math.max(d.sx, x), bottom: Math.max(d.sy, y),
        };
    }

    invalidateDragRects() {
        if (!this.drag || !this.drag.active) return;
        this.dragRectsDirty = true;
        if (!this.scrolling) this.requestDragFrame();
    }

    // Document-space rects for the current tile list. Reading layout once and
    // reusing it across frames removes the 900+ getBoundingClientRect calls
    // that previously ran on every mouse-move frame.
    ensureDragRects(force = false) {
        const now = performance.now();
        const has = !!this.dragRects;
        let refresh = force || !has || this.dragRectsDirty;
        if (!refresh && this.scrolling && this.targetsDirty && now - this.lastDragRectScan >= 180) refresh = true;
        if (!refresh) return this.dragRects;
        // While actively scrolling, layout is constantly shifting with newly
        // mounted rows; cap full rescans to every 180ms and keep the last
        // rects in between (document coordinates stay valid across scroll).
        if (has && !force && this.scrolling && now - this.lastDragRectScan < 180) return this.dragRects;
        const tiles = this.tiles();
        const sx = window.scrollX || 0;
        const sy = window.scrollY || 0;
        const rects = new Array(tiles.length);
        for (let i = 0; i < tiles.length; i++) {
            const b = tiles[i].getBoundingClientRect();
            rects[i] = { tile: tiles[i], left: b.left + sx, top: b.top + sy, right: b.right + sx, bottom: b.bottom + sy };
        }
        this.dragRects = rects;
        this.dragRectsDirty = false;
        this.lastDragRectScan = now;
        return rects;
    }

    hitsAt(x, y, force = false) {
        const r = this.dragRect(x, y);
        const rects = this.ensureDragRects(force);
        const hits = [];
        for (let i = 0; i < rects.length; i++) {
            const rc = rects[i];
            if (rc.left < r.right && rc.right > r.left && rc.top < r.bottom && rc.bottom > r.top) hits.push(rc.tile);
        }
        // Diff only the previous/next hit sets: moving across a large grid no
        // longer touches every tile's class list on each animation frame.
        const prev = this.hitSet || (this.hitSet = new Set());
        const next = new Set(hits);
        for (const tile of prev) {
            if (!next.has(tile)) tile.classList.remove('tmd-qhit');
        }
        for (const tile of next) {
            if (!prev.has(tile)) tile.classList.add('tmd-qhit');
        }
        this.hitSet = next;
        return hits;
    }

    ensureMarquee() {
        if (!this.marquee) {
            this.marquee = document.createElement('div');
            this.marquee.className = 'tmd-quick-marquee';
            document.body.appendChild(this.marquee);
        }
        return this.marquee;
    }

    beginDrag() {
        const d = this.drag;
        if (!d || d.active) return;
        d.active = true;
        d.state = 'dragging';
        this.targetsDirty = true;
        this.dragRects = null;
        this.dragRectsDirty = true;
        this.lastDragRectScan = 0;
        document.body.classList.add('tmd-quick-selecting');
        this.updateDragFrame();
        this.requestDragFrame();
    }

    // Frames are requested on demand (pointer move, wheel scroll, layout
    // invalidation) and while edge auto-scroll is actually moving, instead of
    // spinning a permanent 60fps loop over a stationary pointer.
    requestDragFrame() {
        if (!this.drag || !this.drag.active || this.dragRaf) return;
        this.dragRaf = requestAnimationFrame(() => this.dragTick());
    }

    dragTick() {
        this.dragRaf = 0;
        const d = this.drag;
        if (!d || !d.active) return;
        this.updateDragFrame();
        if (this.updateAutoScroll(d.clientY)) this.requestDragFrame();
    }

    updateDragFrame() {
        const d = this.drag;
        if (!d || !d.active) return;
        const sx = window.scrollX || 0;
        const sy = window.scrollY || 0;
        const x = d.clientX + sx;
        const y = d.clientY + sy;
        const r = this.dragRect(x, y);
        const m = this.ensureMarquee();
        const left = r.left - sx;
        const top = r.top - sy;
        const w = Math.max(0, r.right - r.left);
        const h = Math.max(0, r.bottom - r.top);
        const tf = `translate3d(${left}px, ${top}px, 0)`;
        if (m.style.transform !== tf) m.style.transform = tf;
        const ws = w + 'px';
        if (m.style.width !== ws) m.style.width = ws;
        const hs = h + 'px';
        if (m.style.height !== hs) m.style.height = hs;
        if (m.style.display !== 'block') m.style.display = 'block';
        this.hitsAt(x, y);
    }

    updateAutoScroll(clientY) {
        if (typeof window.innerHeight !== 'number') return false;
        const edge = this.autoScrollEdge;
        const bottom = window.innerHeight - edge;
        let speed = 0;
        if (clientY < edge) {
            speed = -Math.min(this.autoScrollMaxSpeed, Math.ceil(((edge - clientY) / edge) * this.autoScrollMaxSpeed));
        } else if (clientY > bottom) {
            speed = Math.min(this.autoScrollMaxSpeed, Math.ceil(((clientY - bottom) / edge) * this.autoScrollMaxSpeed));
        }
        if (!speed) return false;
        const root = document.scrollingElement || document.documentElement;
        if (!root) return false;
        const before = root.scrollTop || 0;
        const max = Math.max(0, (root.scrollHeight || 0) - (root.clientHeight || 0));
        const next = Math.max(0, Math.min(max, before + speed));
        if (next === before) return false;
        root.scrollTop = next;
        return true;
    }

    cancelDrag() {
        if (this.dragRaf) { cancelAnimationFrame(this.dragRaf); this.dragRaf = 0; }
        this.drag = null;
        this.dragRects = null;
        this.dragRectsDirty = true;
        this.lastDragRectScan = 0;
        if (this.marquee) this.marquee.style.display = 'none';
        if (this.hitSet && this.hitSet.size) {
            for (const tile of this.hitSet) tile.classList.remove('tmd-qhit');
            this.hitSet.clear();
        }
        document.body.classList.remove('tmd-quick-selecting');
    }

    // ---- download selected ------------------------------------------------

    async downloadSelected() {
        if (this.downloading || !this.selected.size) return;
        const ids = Array.from(this.selected);
        const counts = { queued: 0, saved: 0, skipped: 0, failed: 0 };
        const queue = ids.slice();
        this.downloading = true;
        this.stopFlag = false;
        this.progress = { done: 0, total: ids.length };
        this.syncBar();
        this.app.batch?.beginWriteBatch?.();
        const worker = async () => {
            while (queue.length && !this.stopFlag) {
                const id = queue.shift();
                const btn = this.app.batch?.findBadge?.(id) || null;
                if (btn) this.app.batch?.markQueued?.(id);
                let result = 'failed';
                try {
                    result = await this.app.batchDownload(id, btn);
                } catch (error) {
                    result = 'failed';
                    if (btn) this.app.ui.setButtonStatus(btn, 'failed', 'ERROR');
                }
                if (result === 'queued') counts.queued++;
                else if (result === 'deduped') counts.saved++;
                else if (result === 'failed') counts.failed++;
                else counts.skipped++;
                this.progress.done++;
                this.selected.delete(id);
                this.applyVisuals();
                this.updateBar();
                await BgSleep.sleep(250 + Math.floor(Math.random() * 200));
            }
        };
        try {
            await Promise.all([worker(), worker()]);
        } finally {
            this.downloading = false;
            this.app.batch?.endWriteBatch?.();
            this.applyVisuals();
            this.syncBar();
            if (this.stopFlag && queue.length) {
                Toast.show(this.lang.quick_stopped || 'Stopped downloading selected', 2200);
            } else {
                const text = (this.lang.quick_done || 'Selected: {q} queued · {s} already saved · {k} skipped · {f} failed')
                    .replace('{q}', counts.queued).replace('{s}', counts.saved)
                    .replace('{k}', counts.skipped).replace('{f}', counts.failed);
                Toast.show(text, 3200);
            }
        }
    }
}

class PhotoGridEnhancer {
    constructor(app) {
        this.app = app;
        this.observer = null;
        this.interval = null;
        this.timer = null;
        this.legacyRatios = new Map();
        this.paused = false;
        this.preparedCells = new WeakSet();
        this.legacyRowCache = new WeakMap();
        this.legacyRootCache = new WeakMap();
        this.legacyWrapperCache = new WeakMap();
        this.legacyImgCache = new WeakMap();
        this.legacyCellInfoCache = new WeakMap();
        this.legacyImgState = new WeakMap();
        this.gridCellImgs = new WeakMap();
        this.knownGrids = new Set();
        this.knownGridKinds = new WeakMap();
        this.scrolling = false;
        this.scrollSettleTimer = 0;
        this.tickCount = 0;
        this.lastCellCount = 0;
    }

    init() {
        this.injectCSS();
        // Quick-select continuously moves its cursor/marquee and toggles tile
        // classes/rings. Those mutations are irrelevant to the photo grid and
        // used to re-trigger a full grid layout pass after every mouse move or
        // click, making selection mode laggy.
        this.observer = new MutationObserver(records => {
            if (this.paused) return;
            // Newly mounted legacy rows must be reflowed before they are painted:
            // leaving them in X's native 3-per-row layout for even one frame made
            // the virtualized timeline mis-measure row heights and reset the
            // scroll position back to the very top. Do the cheap per-row layout
            // right here (even mid-fling), then keep the full pass deferred.
            const addedCells = [];
            const lateContentCells = new Set();
            for (const record of records) {
                if (record.type !== 'childList' || !record.addedNodes?.length) continue;
                for (const node of record.addedNodes) {
                    if (node.nodeType !== 1) continue;
                    const hostCell = node.closest?.('[role="listitem"]');
                    if (hostCell && hostCell.classList?.contains('tmd-photo-cell')) {
                        lateContentCells.add(hostCell);
                    }
                    if (node.matches?.('[role="listitem"]')) {
                        if (addedCells.length < 400) addedCells.push(node);
                    } else if (node.querySelectorAll) {
                        const found = node.querySelectorAll('[role="listitem"]');
                        for (const cell of found) {
                            if (addedCells.length >= 400) break;
                            addedCells.push(cell);
                        }
                    }
                }
            }
            // X mounts a legacy cell (LI) first as an image-less skeleton and
            // inserts the <img> one commit later (often mid-fling). Lay the
            // skeleton out in N columns immediately so AbsolutePower never
            // measures the native 3-column height, then re-prepare the cell
            // as soon as its real content arrives.
            if (addedCells.length) this.layoutLegacyCellsNow(addedCells);
            if (lateContentCells.size) {
                const original = this.app.storage.photoOriginal !== false;
                lateContentCells.forEach(cell => {
                    if (!cell.isConnected) return;
                    const img = cell.querySelector('img');
                    if (!img) return;
                    if (original) this.prepareLegacyCell(cell);
                    this.watchTile(cell, img);
                    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
                        if (!this.legacyImgState) this.legacyImgState = new WeakMap();
                        this.legacyImgState.set(img, { src: img.src, loaded: true, ratio: img.naturalHeight / img.naturalWidth });
                    }
                    this.schedule();
                });
            }
            for (const record of records) {
                if (this.isRelevantMutation(record)) {
                    if (record.type === 'childList') this.app.quickSelect?.markTargetsDirty?.();
                    this.schedule();
                    return;
                }
            }
        });
        this.observerOptions = {
            childList: true,
            subtree: true,
            attributes: true,
            attributeOldValue: true,
            attributeFilter: ['style', 'class']
        };
        this.observer.observe(document.documentElement, this.observerOptions);
        window.addEventListener('scroll', () => {
            if (this.paused) return;
            this.scrolling = true;
            clearTimeout(this.scrollSettleTimer);
            this.scrollSettleTimer = setTimeout(() => {
                this.scrolling = false;
                if (this.pendingScrollApply && !this.paused) {
                    this.pendingScrollApply = false;
                    this.schedule();
                }
            }, 160);
        }, { passive: true, capture: true });
        window.addEventListener('resize', () => {
            if (!this.paused) this.schedule();
        }, { passive: true });
        this.startInterval();
        this.apply();
    }

    startInterval() {
        if (this.interval) return;
        this.interval = setInterval(() => {
            if (this.paused || document.hidden || this.scrolling) return;
            this.tickCount++;
            // Large media grids are expensive to re-layout as a whole; DOM
            // mutations and image loads already schedule immediate passes, so
            // keep this periodic safety pass to every third tick on big pages.
            if (this.lastCellCount > 250 && this.tickCount % 3 !== 0) return;
            this.apply();
        }, 1000);
    }

    setDormant(dormant) {
        const want = !!dormant;
        if (want === this.paused) return;
        this.paused = want;
        if (want) {
            this.observer?.disconnect();
            clearTimeout(this.timer);
            this.timer = null;
            clearTimeout(this.scrollSettleTimer);
            this.scrolling = false;
            this.pendingScrollApply = false;
            if (this.interval) {
                clearInterval(this.interval);
                this.interval = null;
            }
            return;
        }
        this.observer?.observe(document.documentElement, this.observerOptions);
        this.startInterval();
        this.apply();
    }

    isRelevantMutation(record) {
        const target = record.target;
        const el = target?.nodeType === 1 ? target : target?.parentElement;
        if (!el) return true;
        if (el.closest?.('.tmd-qbar, .tmd-quick-cursor, .tmd-quick-marquee, .tmd-qring, '
            + '.tmd-batch, .tmd-batch-fab, .tmd-history-btn, .tmd-status, .tmd-fail-panel, '
            + '.tmd-toast, .tmd-modal-wrapper')) return false;
        if (record.type === 'attributes' && record.attributeName === 'class') {
            // Ignore class mutations that only add/remove our own state
            // (quick-select state and photo-grid layout classes).
            const stripQuick = value => String(value || '')
                .replace(/\btmd-(?:qsel|qhit|quick-on|quick-selecting|photo-[\w-]+)\b/g, '')
                .replace(/\s+/g, ' ').trim();
            const current = el.getAttribute ? (el.getAttribute('class') || '') : (el.className || '');
            if (stripQuick(record.oldValue) === stripQuick(current)) return false;
        }
        if (record.type === 'childList') {
            const nodes = [...(record.addedNodes || []), ...(record.removedNodes || [])];
            if (nodes.length && nodes.every(node => node.nodeType !== 1
                || node.classList?.contains('tmd-qring') || node.classList.contains('tmd-qhit'))) {
                return false;
            }
        }
        return true;
    }

    injectCSS() {
        if (document.getElementById('tmd-photo-css')) return;
        const style = document.createElement('style');
        style.id = 'tmd-photo-css';
        style.textContent = `
html.tmd-photo-original .tmd-photo-grid .tmd-photo-cell {
    aspect-ratio: auto !important;
    height: auto !important;
    align-self: start !important;
}
/* Keep a square placeholder until the real image is decoded. Without this,
   aspect-ratio:auto + height:auto collapses lazy tiles to zero height and the
   download badges stack on top of each other before the image arrives. */
html.tmd-photo-original .tmd-photo-grid .tmd-photo-cell:not(.tmd-photo-loaded) {
    aspect-ratio: 1 / 1 !important;
}
html.tmd-photo-original .tmd-photo-grid .tmd-photo-cell img {
    width: 100% !important;
    height: auto !important;
    max-height: none !important;
    object-fit: contain !important;
}
/* Legacy selector kept for the classic media grid markup. */
html.tmd-photo-original div[role="list"].grid-cols-3 [role="listitem"] {
    aspect-ratio: auto !important;
    height: auto !important;
    align-self: start !important;
}
html.tmd-photo-original div[role="list"].grid-cols-3 [role="listitem"]:not(.tmd-photo-loaded) {
    aspect-ratio: 1 / 1 !important;
}
html.tmd-photo-original div[role="list"].grid-cols-3 [role="listitem"] img {
    width: 100% !important;
    height: auto !important;
    max-height: none !important;
    object-fit: contain !important;
}
/* Legacy responsive-web (VerticalGridRowHandler) puts 2-3 cells in each
   virtualized timeline row (AbsolutePower renders each row in an absolutely
   positioned data-testid=cellInnerDiv and measures its height). Keep those
   boxes measurable and position the cells inside them as one continuous
   N-column grid; applyLegacyGrid sets the measured row heights. */
.tmd-photo-vgrid .tmd-photo-rowwrap {
    overflow: visible !important;
    overflow-x: visible !important;
    overflow-y: visible !important;
    contain: none !important;
    content-visibility: visible !important;
    clip-path: none !important;
    pointer-events: none !important;
}
.tmd-photo-vgrid .tmd-photo-rowwrap-static {
    position: relative !important;
}
.tmd-photo-vgrid .tmd-photo-rowmid {
    position: static !important;
    display: block !important;
    width: 100% !important;
    height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: visible !important;
    transform: none !important;
}
.tmd-photo-vgrid .tmd-photo-row {
    position: absolute !important;
    top: 0 !important;
    left: 0 !important;
    display: flex !important;
    flex-direction: row !important;
    flex-wrap: nowrap !important;
    width: 100% !important;
    height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    gap: 0 !important;
    overflow: visible !important;
}
.tmd-photo-vgrid .tmd-photo-cell {
    position: absolute !important;
    left: var(--tmd-left, 0px) !important;
    top: var(--tmd-top, 0px) !important;
    width: var(--tmd-width, 100%) !important;
    height: auto !important;
    min-width: 0 !important;
    max-width: none !important;
    margin: 0 !important;
    padding: 0 !important;
    box-sizing: border-box !important;
    display: block !important;
    pointer-events: auto !important;
}
/* Only stretch the media content itself. Badges and the quick-select ring
   are direct children of the cell too and must keep their own fixed size. */
.tmd-photo-vgrid .tmd-photo-cell > :not(.tmd-down):not(.tmd-media):not(.tmd-qring) {
    display: block !important;
    width: 100% !important;
    height: auto !important;
}
.tmd-photo-vgrid .tmd-photo-cell.tmd-qsel {position: absolute !important;}
html.tmd-photo-original .tmd-photo-vgrid .tmd-photo-cell {
    aspect-ratio: auto !important;
    height: auto !important;
    overflow: hidden !important;
}
html.tmd-photo-original .tmd-photo-vgrid .tmd-photo-cell:not(.tmd-photo-loaded) {
    aspect-ratio: 1 / 1 !important;
}
html.tmd-photo-original .tmd-photo-vgrid .tmd-photo-unwrap {
    position: static !important;
    inset: auto !important;
    display: block !important;
    width: 100% !important;
    height: auto !important;
    min-width: 0 !important;
    min-height: 0 !important;
    max-height: none !important;
    aspect-ratio: auto !important;
    margin: 0 !important;
    padding: 0 !important;
    transform: none !important;
    overflow: visible !important;
}
html.tmd-photo-original .tmd-photo-vgrid .tmd-photo-spacer {
    display: none !important;
    height: 0 !important;
    padding: 0 !important;
}
html.tmd-photo-original .tmd-photo-vgrid .tmd-photo-cell img {
    position: static !important;
    inset: auto !important;
    display: block !important;
    width: 100% !important;
    height: auto !important;
    max-height: none !important;
    object-fit: contain !important;
}
/* Full-width mode: keep the native left nav and right sidebar (including search)
   in place and let the main column expand into all space between them. Grid and
   ancestor max-width caps are relaxed per-element by syncFullWidthBoxes() so both
   legacy responsive-web and xweb (A/B) layouts work. */
body.tmd-fw-active header[role="banner"] { flex-grow: 0 !important; }
body.tmd-fw-active main {
    --x-timeline-max-width: none !important;
    max-width: none !important;
    width: 100% !important;
    margin-left: 0 !important;
    margin-right: 0 !important;
}
/* Legacy RNW layout: primaryColumn and sidebarColumn are flex siblings. Let the
   primary column take the free space and shrinkable (RNW Views default to
   flex-shrink:0, which pushed the sidebar off-screen), so the sidebar/search
   stays inside the viewport. */
body.tmd-fw-active div[data-testid="primaryColumn"] {
    max-width: none !important;
    width: auto !important;
    min-width: 0 !important;
    flex-grow: 1 !important;
    flex-shrink: 1 !important;
    flex-basis: 0% !important;
    margin-left: 0 !important;
    margin-right: 0 !important;
}
body.tmd-fw-active main[role="main"] > div { width: 100% !important; }
/* Legacy RNW also bakes max-width:600px into tweet bodies, action rows and
   profile section wrappers (atomic class r-1ye8kvj). Release it inside the column. */
body.tmd-fw-active div[data-testid="primaryColumn"] .r-1ye8kvj { max-width: none !important; }
/* Search box sits 200px from the right edge (page gutter is applied in JS). */
body.tmd-fw-active div[data-testid="sidebarColumn"] { margin-right: 0 !important; }
body.tmd-fw-active main + aside { margin-right: 0 !important; }
/* When "full-width media & cards" is turned off, keep media/cards near their usual width. */
body.tmd-fw-active:not(.tmd-fw-media) div[data-testid="primaryColumn"] [data-testid="tweet"] > div > div > div:nth-of-type(2) > div:nth-of-type(2) > div[id][aria-labelledby]:not(:empty) {
    max-width: 504px !important;
}
body.tmd-fw-active:not(.tmd-fw-media) main :is([data-navigation-stop], [data-cpft-focused-tweet], article[data-testid="tweet"]) [class~="empty:hidden"]:has([style*="aspect-ratio:"], [data-slot="embedded-tweet-frame"], a[href^="https://t.co/"]) {
    max-width: 520px !important;
}
`;
        (document.head || document.documentElement).appendChild(style);
    }

    // X has used several markup versions for the media grid: explicit
    // role=list/listitem cells, Tailwind grid-cols-* containers, and nested
    // tweet wrappers. Detect the grid from the status links themselves so the
    // enhancer and quick-select do not depend on one fixed selector.
    findGrids() {
        const grids = new Set();
        if (this.discoveryPath !== location.pathname) {
            this.discoveryPath = location.pathname;
            this.knownGrids.clear();
            this.knownGridKinds = new WeakMap();
        }
        const prevKnown = this.knownGrids;
        const prevKinds = this.knownGridKinds;

        // Legacy responsive-web (VerticalGridRowHandler): rows are separate
        // timeline entries, each a flex row holding 2-3 role=listitem cells.
        const legacyMap = new Map();
        const rootHasTweet = new Map();
        for (const row of this.findLegacyRows()) {
            const root = this.findLegacyRoot(row);
            if (!root || root === document.body || root === document.documentElement) continue;
            let hasTweet = rootHasTweet.get(root);
            if (hasTweet === undefined) {
                hasTweet = !!root.querySelector('article[data-testid="tweet"]');
                rootHasTweet.set(root, hasTweet);
            }
            if (hasTweet) continue;
            if (!legacyMap.has(root)) legacyMap.set(root, new Set());
            legacyMap.get(root).add(row);
        }
        // Keep a known legacy grid root marked as legacy while X temporarily
        // has no rows mounted, so it is not mistaken for a new-layout grid.
        for (const g of prevKnown) {
            if (g.isConnected && prevKinds.get(g) === 'legacy' && !legacyMap.has(g)) {
                legacyMap.set(g, new Set());
            }
        }
        this.legacyRoots = legacyMap;
        legacyMap.forEach((rows, root) => grids.add(root));

        // Once a legacy grid root is known, its cells are maintained by
        // findLegacyRows/caches; skip the expensive generic link/ancestor scan.
        const legacyKnown = [...legacyMap.keys()].some(root => prevKnown.has(root));
        const knownGeneric = [];
        for (const g of prevKnown) {
            if (g.isConnected && !legacyMap.has(g) && prevKinds.get(g) !== 'legacy') knownGeneric.push(g);
        }

        if (legacyMap.size && legacyKnown) {
            // Already established legacy grid: nothing else to discover here.
        } else if (knownGeneric.length) {
            // Reuse the known new-layout grid container and only tag children
            // that X appended since the previous pass.
            for (const g of knownGeneric) {
                for (const kid of Array.from(g.children || [])) {
                    if (kid.classList?.contains('tmd-photo-cell')) continue;
                    if (kid.matches?.('[data-href*="/status/"], a[href*="/status/"]')
                        || kid.querySelector?.('[data-href*="/status/"], a[href*="/status/"]')) {
                        const cell = kid.closest?.('[role="listitem"]') || kid;
                        if (cell !== g) cell.classList.add('tmd-photo-cell');
                    }
                }
                grids.add(g);
            }
        } else if (!legacyMap.size) {
            const isPhotoLink = el => {
                const raw = el.getAttribute && (el.getAttribute('data-href') || el.getAttribute('href') || '');
                return /\/status\/\d+(?:\/(photo|video))?/.test(raw);
            };
            const mediaLinks = document.querySelectorAll('[role="list"] [role="listitem"], [data-href*="/status/"], a[href*="/status/"]');
            let checked = 0;
            for (const el of mediaLinks) {
                if (++checked > 600) break;
                if (!isPhotoLink(el)) continue;
                if (el.closest('.tmd-modal-wrapper')) continue;
                let node = el.parentElement;
                for (let depth = 0; node && depth < 8; depth++, node = node.parentElement) {
                    if (node === document.body || node === document.documentElement) break;
                    let looksGrid = node.matches?.('[role="list"], .grid, [class*="grid-cols-"]');
                    if (!looksGrid) {
                        let display = '';
                        try { display = getComputedStyle(node).display || ''; } catch (e) { display = ''; }
                        looksGrid = display === 'grid' || display === 'inline-grid';
                    }
                    if (!looksGrid) continue;
                    const kids = Array.from(node.children || []);
                    if (kids.length < 2) continue;
                    const linked = kids.filter(k => k.matches?.('[data-href*="/status/"], a[href*="/status/"]') || k.querySelector?.('[data-href*="/status/"], a[href*="/status/"]'));
                    if (linked.length < 2) continue;
                    // Skip timeline wrappers that contain full tweet articles; the
                    // media grid cells only hold the media link itself.
                    if (kids.some(k => k.matches?.('article[data-testid="tweet"]'))) continue;
                    grids.add(node);
                    linked.forEach(kid => {
                        const cell = kid.closest('[role="listitem"]') || kid;
                        if (node.contains(cell) && cell !== node) cell.classList.add('tmd-photo-cell');
                    });
                    break;
                }
            }
            document.querySelectorAll('div[role="list"].grid-cols-3').forEach(g => {
                if (g.querySelector('[role="listitem"]')) {
                    grids.add(g);
                    g.querySelectorAll('[role="listitem"]').forEach(cell => cell.classList.add('tmd-photo-cell'));
                }
            });
        }
        this.knownGrids = new Set(grids);
        for (const g of grids) {
            this.knownGridKinds.set(g, legacyMap.has(g) ? 'legacy' : 'generic');
        }
        return grids;
    }

    findLegacyRows() {
        const rows = new Set();
        const cache = this.legacyRowCache || (this.legacyRowCache = new WeakMap());
        const cells = document.querySelectorAll('[role="listitem"]');
        let checked = 0;
        for (const cell of cells) {
            const cachedRow = cache.get(cell);
            if (cachedRow && cachedRow.isConnected && cachedRow.contains?.(cell) !== false) {
                rows.add(cachedRow);
                continue;
            }
            if (++checked > 1200) break;
            if (cell.closest('.tmd-modal-wrapper, article, [role="list"]')) continue;
            if (!cell.querySelector('[data-href*="/status/"], a[href*="/status/"]')) continue;
            if (!cell.querySelector('img, video')) continue;
            let row = cell.parentElement;
            for (let depth = 0; row && depth < 4; depth++, row = row.parentElement) {
                if (row.matches?.('article')) { row = null; break; }
                let cs;
                try { cs = getComputedStyle(row); } catch (e) { cs = null; }
                if (cs && (cs.display === 'flex' || cs.display === 'inline-flex')
                    && (cs.flexDirection || 'row').startsWith('row')) break;
            }
            if (!row || row.matches?.('article')) continue;
            const rowCells = Array.from(row.children || []).filter(el => el.matches?.('[role="listitem"]'));
            if (!rowCells.length || rowCells.length > 6) continue;
            rows.add(row);
            for (const rowCell of rowCells) cache.set(rowCell, row);
        }
        return rows;
    }

    findLegacyRoot(row) {
        const cache = this.legacyRootCache || (this.legacyRootCache = new WeakMap());
        const cached = cache.get(row);
        if (cached && cached.isConnected && cached.contains(row)) return cached;
        let result = null;
        let node = row;
        for (let depth = 0; node && depth < 16; depth++, node = node.parentElement) {
            if (node.matches?.('[data-testid="cellInnerDiv"]')) {
                result = node.parentElement;
                break;
            }
        }
        if (!result) {
            const guard = 'body, html, #react-root, main, [role="main"], [data-testid="primaryColumn"]';
            node = row;
            let parent = row.parentElement;
            for (let depth = 0; parent && depth < 4; depth++) {
                if (parent.matches(guard)) break;
                const kids = Array.from(parent.children || []);
                if (kids.length !== 1 || kids[0] !== node) break;
                node = parent;
                parent = parent.parentElement;
            }
            if (parent && !parent.matches(guard)) {
                result = (parent === document.body || parent === document.documentElement) ? node : parent;
            } else {
                result = node;
            }
        }
        if (result) cache.set(row, result);
        return result;
    }

    findLegacyWrapper(row, grid) {
        const cache = this.legacyWrapperCache || (this.legacyWrapperCache = new WeakMap());
        const cached = cache.get(row);
        if (cached && cached.isConnected && grid.contains(cached) && cached.contains(row)) return cached;
        let node = row;
        for (let depth = 0; node && node !== grid && depth < 12; depth++, node = node.parentElement) {
            if (node.parentElement === grid) {
                cache.set(row, node);
                return node;
            }
        }
        return null;
    }

    legacyCellInfo(cell) {
        const cache = this.legacyCellInfoCache || (this.legacyCellInfoCache = new WeakMap());
        const id = cell.id || '';
        const cached = cache.get(cell);
        if (cached && cached.cellId === id) return cached;
        const idMatch = id.match(/^verticalGridItem-(\d+)-(.+)$/);
        const index = idMatch ? Number(idMatch[1]) : -1;
        const moduleId = idMatch ? idMatch[2] : '';
        let info;
        if (moduleId) {
            info = { index, moduleId, key: moduleId + ':' + index, link: null, cellId: id };
        } else {
            const link = cell.querySelector('[data-href*="/status/"], a[href*="/status/"]');
            const raw = link ? (link.getAttribute('data-href') || link.getAttribute('href') || '') : '';
            info = { index, moduleId, key: raw || id, link, cellId: id };
        }
        cache.set(cell, info);
        return info;
    }

    legacyCellImage(cell) {
        const cache = this.legacyImgCache || (this.legacyImgCache = new WeakMap());
        const cached = cache.get(cell);
        if (cached && cached.isConnected !== false && cell.contains?.(cached)) return cached;
        const img = cell.querySelector('img');
        if (img) cache.set(cell, img);
        return img;
    }

    setPxVar(el, name, value) {
        const next = value.toFixed(2) + 'px';
        if (el.style.getPropertyValue(name) !== next) el.style.setProperty(name, next);
    }

    // Tile-size driven badge metrics (same ratios as the old container-query
    // rules: 18px icon on a 187px tile). Published once on the grid root so the
    // badge no longer needs :has()/container-type on every tile.
    setBadgeVars(grid, colW) {
        if (!grid || !grid.style || !(colW > 0)) return;
        const clampValue = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
        const set = (name, value) => {
            const next = value.toFixed(1) + 'px';
            if (grid.style.getPropertyValue(name) !== next) grid.style.setProperty(name, next);
        };
        set('--tmd-badge-size', clampValue(colW * 0.096, 14, 46));
        set('--tmd-badge-pad', clampValue(colW * 0.032, 4, 16));
        set('--tmd-badge-margin', clampValue(colW * 0.012, 2, 8));
    }

    // Only request bigger pbs variants for tiles the user can actually see
    // (plus a screen of slack). Mounted rows far offscreen keep their native
    // small thumbnails until they scroll near, so a fast fling does not kick
    // off hundreds of large image decodes at once.
    nearViewport(el) {
        let r;
        try { r = el?.getBoundingClientRect?.(); } catch (e) { return true; }
        if (!r) return true;
        if (r.width <= 0 && r.height <= 0) return false;
        const h = window.innerHeight || 0;
        return r.bottom >= -h && r.top <= h * 2;
    }

    setImportantHeight(el, value) {
        const next = value.toFixed(2) + 'px';
        if (el.style.getPropertyValue('height') !== next || el.style.getPropertyPriority('height') !== 'important') {
            el.style.setProperty('height', next, 'important');
        }
    }

    // Rows can start partway down a shared grid line, so some cells are
    // positioned with a negative top to reach back into the previous line.
    // X's virtualized wrapper and its intermediate timeline wrappers may clip
    // or paint-contain overflow (clipping the top of images and badges at the
    // wrapper edge). Force every ancestor between the row and the wrapper to
    // stay unclipped, inline with !important so no site rule can beat it.
    clearClipProps(el) {
        if (!el || !el.style) return;
        // Most rows are revisited on every grid pass; skip the computed-style
        // read once every clip property is already forced inline with priority.
        const forced = (prop, val) => el.style.getPropertyValue(prop) === val
            && el.style.getPropertyPriority(prop) === 'important';
        if (forced('overflow-x', 'visible') && forced('overflow-y', 'visible')
            && forced('contain', 'none') && forced('content-visibility', 'visible')
            && forced('clip-path', 'none')) return;
        let cs;
        try { cs = getComputedStyle(el); } catch (e) { return; }
        const set = (prop, val) => {
            if (el.style.getPropertyValue(prop) === val && el.style.getPropertyPriority(prop) === 'important') return;
            el.style.setProperty(prop, val, 'important');
        };
        if (cs.overflowX !== 'visible') set('overflow-x', 'visible');
        if (cs.overflowY !== 'visible') set('overflow-y', 'visible');
        if (cs.contain && cs.contain !== 'none') set('contain', 'none');
        if (cs.contentVisibility && cs.contentVisibility !== 'visible') set('content-visibility', 'visible');
        if (cs.clipPath && cs.clipPath !== 'none') set('clip-path', 'none');
    }

    // Immediate per-row pass for newly mounted legacy rows. Keeps every visible
    // row in the chosen N-column layout during fast scrolling, so no row ever
    // falls back to X's native 3-per-row grid (which also makes the virtualized
    // timeline lose track of row heights and jump back to the top).
    layoutLegacyCellsNow(cells) {
        if (this.paused || !cells || !cells.length) return;
        const original = this.app.storage.photoOriginal !== false;
        const columns = Math.max(Config.photoColumnsMin,
            Number.isFinite(Number(this.app.storage.photoColumns))
                ? Math.round(Number(this.app.storage.photoColumns))
                : Config.defaultPhotoColumns);
        const ratios = this.legacyRatios || (this.legacyRatios = new Map());
        const rows = new Set();
        let seen = 0;
        for (const cell of cells) {
            if (++seen > 400) break;
            if (!cell || cell.nodeType !== 1 || !cell.isConnected) continue;
            if (cell.classList.contains('tmd-photo-cell')) continue;
            if (cell.closest('.tmd-modal-wrapper, article, [role="list"]')) continue;
            if (!cell.querySelector('[data-href*="/status/"], a[href*="/status/"]')) continue;
            let row = cell.parentElement;
            for (let depth = 0; row && depth < 4; depth++, row = row.parentElement) {
                if (row.matches?.('article')) { row = null; break; }
                let cs;
                try { cs = getComputedStyle(row); } catch (e) { cs = null; }
                if (cs && (cs.display === 'flex' || cs.display === 'inline-flex')
                    && (cs.flexDirection || 'row').startsWith('row')) break;
            }
            if (!row || row.matches?.('article')) continue;
            const rowCells = Array.from(row.children || []).filter(el => el.matches?.('[role="listitem"]'));
            if (!rowCells.length || rowCells.length > 6) continue;
            rows.add(row);
        }
        rows.forEach(row => {
            try { this.layoutLegacyRowNow(row, columns, original, ratios); } catch (e) { }
        });
    }

    layoutLegacyRowNow(row, columns, original, ratios) {
        const root = this.findLegacyRoot(row);
        if (!root || root === document.body || root === document.documentElement) return;
        if (root.querySelector('article[data-testid="tweet"]')) return;
        const wrapper = this.findLegacyWrapper(row, root);
        if (!wrapper) return;
        const cells = Array.from(row.children || []).filter(cell =>
            cell.matches?.('[role="listitem"]')
            && cell.querySelector('[data-href*="/status/"], a[href*="/status/"]'));
        if (!cells.length) return;
        if (wrapper.classList.contains('tmd-photo-rowwrap')
            && cells.every(cell => cell.classList.contains('tmd-photo-cell'))) return;
        const width = root.clientWidth || root.getBoundingClientRect().width || 0;
        if (width <= 0) return;
        const pad = 4;
        const hGap = 4;
        const vGap = 4;
        const colW = Math.max(4, (width - pad * 2 - hGap * Math.max(0, columns - 1)) / columns);
        const entries = cells.map(cell => {
            const info = this.legacyCellInfo(cell);
            const img = original ? this.legacyCellImage(cell) : null;
            if (img) {
                const imgState = this.legacyImgState?.get(img);
                if (imgState && imgState.src === img.src && imgState.loaded) {
                    ratios.set(info.key, imgState.ratio);
                    if (!cell.classList.contains('tmd-photo-loaded')) cell.classList.add('tmd-photo-loaded');
                } else {
                    this.watchTile(cell, img);
                    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
                        const ratio = img.naturalHeight / img.naturalWidth;
                        ratios.set(info.key, ratio);
                        (this.legacyImgState || (this.legacyImgState = new WeakMap())).set(img, { src: img.src, loaded: true, ratio });
                    }
                }
            }
            return { cell, info, img };
        });
        // Cells without a verticalGridItem index get sequential fallback indexes
        // only in the full pass; skip them here so positions stay consistent.
        if (entries.some(entry => entry.info.index < 0)) return;
        const moduleId = entries[0].info.moduleId;
        const ratioAt = index => {
            if (!original || !moduleId) return 1;
            const v = ratios.get(moduleId + ':' + index);
            return Number.isFinite(v) && v > 0 ? v : 1;
        };
        const lineCache = new Map();
        const lineHeight = q => {
            if (lineCache.has(q)) return lineCache.get(q);
            let r = 0;
            for (let j = q * columns; j < q * columns + columns; j++) r = Math.max(r, ratioAt(j));
            if (!(r > 0)) r = 1;
            const h = colW * r + vGap;
            lineCache.set(q, h);
            return h;
        };
        const sumLines = (from, to) => {
            let sum = 0;
            for (let q = from; q < to; q++) sum += lineHeight(q);
            return sum;
        };
        const first = entries[0].info;
        const j0 = first.index;
        const count = entries.length;
        const a = Math.floor(j0 / columns);
        const c = Math.floor((j0 + count - 1) / columns);
        const nextStart = j0 + count;
        const startOffset = ((j0 % columns) / columns) * lineHeight(a);
        // Whether this row is the last mounted one is unknown here; end it at
        // the exact bottom of its own cells so its height never depends on
        // neighbouring rows.
        const endOffset = nextStart % columns === 0
            ? lineHeight(c)
            : ((nextStart % columns) / columns) * lineHeight(c);
        const wrapperHeight = sumLines(a, c) + endOffset - startOffset;

        root.classList.add('tmd-photo-grid', 'tmd-photo-vgrid');
        try { this.knownGrids?.add?.(root); this.knownGridKinds?.set?.(root, 'legacy'); } catch (e) { }
        if (!this.legacyRoots) this.legacyRoots = new Map();
        let rowSet = this.legacyRoots.get(root);
        if (!(rowSet instanceof Set)) {
            rowSet = new Set();
            this.legacyRoots.set(root, rowSet);
        }
        rowSet.add(row);
        this.setBadgeVars(root, colW);

        wrapper.classList.add('tmd-photo-rowwrap');
        if (!wrapper.style.position || wrapper.style.position === 'static') {
            wrapper.classList.add('tmd-photo-rowwrap-static');
        } else {
            wrapper.classList.remove('tmd-photo-rowwrap-static');
        }
        this.clearClipProps(wrapper);
        let mid = row.parentElement;
        let guard = 0;
        while (mid && mid !== wrapper && guard++ < 32) {
            mid.classList.add('tmd-photo-rowmid');
            this.clearClipProps(mid);
            mid = mid.parentElement;
        }
        row.classList.add('tmd-photo-row');
        this.clearClipProps(row);
        this.setImportantHeight(wrapper, Math.max(1, wrapperHeight));

        entries.forEach(({ cell, info }) => {
            const j = info.index;
            const q = Math.floor(j / columns);
            const col = j % columns;
            this.setPxVar(cell, '--tmd-left', pad + col * (colW + hGap));
            this.setPxVar(cell, '--tmd-width', colW);
            this.setPxVar(cell, '--tmd-top', sumLines(a, q) - startOffset);
            cell.classList.add('tmd-photo-cell');
            if (original) this.prepareLegacyCell(cell);
        });
    }

    applyLegacyGrid(grid, rows, columns, original) {
        grid.classList.add('tmd-photo-vgrid');
        const width = grid.clientWidth || grid.getBoundingClientRect().width || 0;
        if (width <= 0) return;
        const pad = 4;
        const hGap = 4;
        const vGap = 4;
        const colW = Math.max(4, (width - pad * 2 - hGap * Math.max(0, columns - 1)) / columns);
        this.setBadgeVars(grid, colW);
        const ratios = this.legacyRatios || (this.legacyRatios = new Map());

        // First pass: collect rows/cells, refresh image aspect ratios and
        // upgrade thumbnails before computing line positions.
        const rowInfos = [];
        let fallbackIndex = 0;
        rows.forEach(row => {
            const wrapper = this.findLegacyWrapper(row, grid);
            if (!wrapper) return;
            const cells = Array.from(row.children || []).filter(cell =>
                cell.matches?.('[role="listitem"]')
                && cell.querySelector('[data-href*="/status/"], a[href*="/status/"]'));
            if (!cells.length) return;
            const infos = cells.map(cell => {
                const info = this.legacyCellInfo(cell);
                if (info.index < 0) info.index = fallbackIndex;
                fallbackIndex = Math.max(fallbackIndex, info.index + 1);
                const img = this.legacyCellImage(cell);
                if (original && img) {
                    const imgState = this.legacyImgState?.get(img);
                    if (imgState && imgState.src === img.src && imgState.loaded) {
                        if (this.nearViewport(cell) && this.needsThumbUpgrade(img, cell, colW)) this.upgradeThumb(img, cell, colW);
                        ratios.set(info.key, imgState.ratio);
                        if (!cell.classList.contains('tmd-photo-loaded')) cell.classList.add('tmd-photo-loaded');
                    } else {
                        this.watchTile(cell, img);
                        if (this.nearViewport(cell)) this.upgradeThumb(img, cell, colW);
                        if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
                            const ratio = img.naturalHeight / img.naturalWidth;
                            ratios.set(info.key, ratio);
                            (this.legacyImgState || (this.legacyImgState = new WeakMap())).set(img, { src: img.src, loaded: true, ratio });
                        }
                    }
                }
                return { cell, info, img };
            });
            rowInfos.push({ row, wrapper, cells: infos });
        });
        if (!rowInfos.length) return;
        this.lastCellCount = rowInfos.reduce((total, item) => total + item.cells.length, 0);
        rowInfos.sort((x, y) => x.cells[0].info.index - y.cells[0].info.index);
        const maxJ0 = rowInfos[rowInfos.length - 1].cells[0].info.index;

        const ratioAt = (moduleId, index) => {
            if (!original || !moduleId) return 1;
            const v = ratios.get(moduleId + ':' + index);
            return Number.isFinite(v) && v > 0 ? v : 1;
        };
        const lineCache = new Map();
        const lineHeight = (moduleId, q) => {
            const key = moduleId + ':' + q;
            if (lineCache.has(key)) return lineCache.get(key);
            let r = 0;
            for (let j = q * columns; j < q * columns + columns; j++) {
                r = Math.max(r, ratioAt(moduleId, j));
            }
            if (!(r > 0)) r = 1;
            const h = colW * r + vGap;
            lineCache.set(key, h);
            return h;
        };
        const sumLines = (moduleId, from, to) => {
            let sum = 0;
            for (let q = from; q < to; q++) sum += lineHeight(moduleId, q);
            return sum;
        };

        // Each grid line's height is split between the X rows that share that
        // line, in proportion to how many columns each occupies. This keeps
        // every virtualized wrapper non-zero (so AbsolutePower keeps it
        // mounted while its cells are on screen) while the wrapper heights
        // still add up to the exact N-column grid height.
        rowInfos.forEach(({ row, wrapper, cells }) => {
            const first = cells[0].info;
            const moduleId = first.moduleId;
            const j0 = first.index;
            const count = cells.length;
            const a = Math.floor(j0 / columns);
            const c = Math.floor((j0 + count - 1) / columns);
            const nextStart = j0 + count;
            const startOffset = ((j0 % columns) / columns) * lineHeight(moduleId, a);
            const isLast = j0 >= maxJ0;
            const endOffset = isLast || nextStart % columns === 0
                ? lineHeight(moduleId, c)
                : ((nextStart % columns) / columns) * lineHeight(moduleId, c);
            const wrapperHeight = sumLines(moduleId, a, c) + endOffset - startOffset;

            wrapper.classList.add('tmd-photo-rowwrap');
            if (!wrapper.style.position || wrapper.style.position === 'static') {
                wrapper.classList.add('tmd-photo-rowwrap-static');
            } else {
                wrapper.classList.remove('tmd-photo-rowwrap-static');
            }
            this.clearClipProps(wrapper);
            let mid = row.parentElement;
            let guard = 0;
            while (mid && mid !== wrapper && guard++ < 32) {
                mid.classList.add('tmd-photo-rowmid');
                this.clearClipProps(mid);
                mid = mid.parentElement;
            }
            row.classList.add('tmd-photo-row');
            this.clearClipProps(row);
            this.setImportantHeight(wrapper, Math.max(1, wrapperHeight));

            cells.forEach(({ cell, info, img }) => {
                const j = info.index;
                const q = Math.floor(j / columns);
                const col = j % columns;
                this.setPxVar(cell, '--tmd-left', pad + col * (colW + hGap));
                this.setPxVar(cell, '--tmd-width', colW);
                this.setPxVar(cell, '--tmd-top', sumLines(moduleId, a, q) - startOffset);
                cell.classList.add('tmd-photo-cell');
                if (original) this.prepareLegacyCell(cell);
            });
        });
    }

    prepareLegacyCell(cell) {
        const prepared = this.preparedCells || (this.preparedCells = new WeakSet());
        cell.querySelectorAll('img').forEach(img => {
            if (prepared.has(img)) return;
            prepared.add(img);
            let node = img.parentElement;
            let guard = 0;
            while (node && node !== cell && guard++ < 10) {
                node.classList.add('tmd-photo-unwrap');
                const parent = node.parentElement;
                if (parent) {
                    for (const sib of Array.from(parent.children || [])) {
                        if (sib === node || sib.classList?.contains('tmd-photo-unwrap')) continue;
                        if (sib.querySelector?.('img, svg, video, button')) continue;
                        if ((sib.textContent || '').trim()) continue;
                        let pb = '';
                        try { pb = getComputedStyle(sib).paddingBottom || ''; } catch (e) {}
                        if (sib.style?.paddingBottom || (pb && pb !== '0px' && pb !== '0%')) {
                            sib.classList.add('tmd-photo-spacer');
                        }
                    }
                }
                node = parent;
            }
        });
    }

    fullWidthPageType(pathname) {
        if (!pathname) return '';
        if (/^\/home\/?$/.test(pathname)) return 'home';
        if (/^\/i\/lists\/\d+(?:\/|$)/.test(pathname)) return 'list';
        if (/^\/i\/communities\/\d+(?:\/(?:latest|media|about))?\/?$/.test(pathname)) return 'community';
        if (/^\/notifications(?:\/|$)/.test(pathname)) return 'notifications';
        if (/^\/i\/history(?:\/|$)/.test(pathname)) return 'history';
        if (/^\/[A-Za-z0-9_]{1,20}\/status\/\d+(?:\/(?:photo|video)\/\d+)?\/?$/.test(pathname)) return 'tweet';
        const match = /^\/([A-Za-z0-9_]{1,20})(?:\/(?:all|affiliates|with_replies|reposts|subs|superfollows|highlights|articles|media|likes))?\/?$/.exec(pathname);
        if (match) {
            const reserved = this.fullWidthReserved || (this.fullWidthReserved = new Set([
                'home', 'explore', 'notifications', 'messages', 'settings', 'search', 'hashtag',
                'compose', 'jobs', 'login', 'logout', 'signup', 'i', 'tos', 'privacy', 'download',
                'about', 'help', 'display', 'account', 'safety', 'lists', 'bookmarks', 'communities',
                'premium', 'premium_sign_up', 'verified', 'connect_people', 'calls', 'grok', 'chat', 'history'
            ]));
            if (!reserved.has(match[1].toLowerCase())) return 'profile';
        }
        return '';
    }

    applyFullWidth() {
        const body = document.body;
        if (!body) return;
        const on = this.app.storage.fullWidthContent === true && !!this.fullWidthPageType(location.pathname);
        const media = on && this.app.storage.fullWidthMedia !== false;
        for (const [name, want] of [['tmd-fw-active', on], ['tmd-fw-media', media]]) {
            if (body.classList.contains(name) !== want) body.classList.toggle(name, want);
        }
        this.syncFullWidthBoxes(on);
    }

    // X's A/B layouts both cap the main column with nested max-width containers
    // (legacy 600px primaryColumn, xweb --x-main-column-width + 1280px outer box)
    // and grids that hardcode a 600px track. Relax only the ancestors of main and
    // give each grid track to the child that contains main, leaving nav and the
    // right sidebar (search box included) at their native widths.
    syncFullWidthBoxes(on) {
        if (!this.fwSaved) this.fwSaved = new Map();
        const restoreEl = el => {
            const saved = this.fwSaved.get(el);
            if (!saved) return;
            for (const [prop, [val, prio]] of saved) {
                if (val) el.style.setProperty(prop, val, prio);
                else el.style.removeProperty(prop);
            }
            this.fwSaved.delete(el);
        };
        if (!on) {
            for (const el of [...this.fwSaved.keys()]) restoreEl(el);
            return;
        }
        const main = document.querySelector('main') || document.querySelector('div[data-testid="primaryColumn"]');
        if (!main) return;
        const active = new Set();
        const setProp = (el, name, val) => {
            if (!this.fwSaved.has(el)) this.fwSaved.set(el, new Map());
            const saved = this.fwSaved.get(el);
            if (!saved.has(name)) saved.set(name, [el.style.getPropertyValue(name), el.style.getPropertyPriority(name)]);
            if (el.style.getPropertyValue(name) !== val || el.style.getPropertyPriority(name) !== 'important') {
                el.style.setProperty(name, val, 'important');
            }
            active.add(el);
        };
        let el = main;
        while (el && el !== document.body) {
            const p = el.parentElement;
            if (p === document.body || el === document.body) break;
            const pcs = getComputedStyle(p);
            const pMax = pcs.maxWidth;
            if (pMax && pMax !== 'none' && parseFloat(pMax) > 0) {
                setProp(p, 'max-width', 'none');
            } else {
                // Already relaxed by us: still mark it active so cleanup never restores it mid-chain.
                active.add(p);
            }
            if (pcs.display === 'grid') {
                const kids = [...p.children].filter(k => k.nodeType === 1 && !/^(SCRIPT|STYLE|LINK)$/.test(k.tagName));
                if (kids.length > 1) {
                    const tpl = kids.map(k => (k === main || k.contains(main)) ? 'minmax(0, 1fr)' : 'auto').join(' ');
                    setProp(p, 'grid-template-columns', tpl);
                    setProp(p, 'justify-content', 'stretch');
                }
            }
            if (pcs.display === 'flex' && pcs.flexDirection && pcs.flexDirection.startsWith('row')) {
                for (const kid of p.children) {
                    if (kid.nodeType !== 1 || /^(SCRIPT|STYLE|LINK)$/.test(kid.tagName)) continue;
                    setProp(kid, 'flex-grow', (kid === el || kid.contains(main)) ? '1' : '0');
                }
            }
            el = p;
        }
        // Inset the whole app frame ~200px from both screen edges: the left nav
        // and the right sidebar move inward, main fills the space between.
        if (el && el !== main) {
            setProp(el, 'box-sizing', 'border-box');
            setProp(el, 'padding-left', '200px');
            setProp(el, 'padding-right', '200px');
        }
        // Legacy RNW pages wrap the real column content in a centered
        // max-width:600px box several levels below primaryColumn (e.g. class
        // r-1ye8kvj: width:100%;max-width:600px;margin:0 auto). Relax large
        // caps under primaryColumn too, while leaving media caps (<=520px) be.
        const pc = main.matches('[data-testid="primaryColumn"]')
            ? main
            : main.querySelector('[data-testid="primaryColumn"]');
        if (pc) {
            const mainW = main.getBoundingClientRect().width;
            const queue = [[pc, 0]];
            let seen = 0;
            while (queue.length && seen < 300) {
                const [node, depth] = queue.shift();
                for (const kid of node.children) {
                    if (kid.nodeType !== 1 || /^(SCRIPT|STYLE|LINK)$/.test(kid.tagName)) continue;
                    if (++seen > 300) break;
                    const kw = getComputedStyle(kid).maxWidth;
                    if (kw && kw !== 'none') {
                        const mw = parseFloat(kw);
                        if (mw >= 540 && mw < mainW - 2) setProp(kid, 'max-width', 'none');
                    } else if (this.fwSaved.has(kid) && this.fwSaved.get(kid).has('max-width')) {
                        // Already relaxed by us: keep it marked so cleanup won't restore it mid-run.
                        active.add(kid);
                    }
                    if (depth < 5) queue.push([kid, depth + 1]);
                }
            }
            // Tweet bodies and action rows sit much deeper than the depth-5 walk
            // and still carry a 600px cap (legacy RNW class r-1ye8kvj, e.g. the
            // [role="group"] action bar). Walk up from every action bar in the
            // column and relax large caps on the way (self + ancestors).
            const relaxCap = node => {
                if (!node || node.nodeType !== 1 || /^(SCRIPT|STYLE|LINK)$/.test(node.tagName)) return;
                const kw = getComputedStyle(node).maxWidth;
                if (kw && kw !== 'none') {
                    const mw = parseFloat(kw);
                    if (mw >= 540 && mw < mainW - 2) setProp(node, 'max-width', 'none');
                } else if (this.fwSaved.has(node) && this.fwSaved.get(node).has('max-width')) {
                    active.add(node);
                }
            };
            for (const group of pc.querySelectorAll('[role="group"]')) {
                for (let node = group; node && node !== pc; node = node.parentElement) relaxCap(node);
            }
        }
        for (const prev of [...this.fwSaved.keys()]) {
            if (!active.has(prev)) {
                if (!prev.isConnected) this.fwSaved.delete(prev);
                else restoreEl(prev);
            }
        }
    }

    apply() {
        if (this.paused) return;
        this.applyFullWidth();
        const grids = this.findGrids();
        const legacyRoots = this.legacyRoots || new Map();
        const original = this.app.storage.photoOriginal !== false;
        const columns = Math.max(Config.photoColumnsMin,
            Number.isFinite(Number(this.app.storage.photoColumns))
                ? Math.round(Number(this.app.storage.photoColumns))
                : Config.defaultPhotoColumns);
        const want = `repeat(${columns}, minmax(0px, 1fr))`;

        document.querySelectorAll('.tmd-photo-grid').forEach(g => {
            if (!grids.has(g)) g.classList.remove('tmd-photo-grid', 'tmd-photo-vgrid');
        });
        // Per-cell legacy classes only have styling under .tmd-photo-vgrid, so
        // clearing thousands of them on every pass is unnecessary; clean up only
        // when no legacy grid is present on the page.
        if (!legacyRoots.size) {
            document.querySelectorAll('.tmd-photo-rowwrap').forEach(el => {
                el.classList.remove('tmd-photo-rowwrap', 'tmd-photo-rowwrap-static');
                el.style.removeProperty('height');
            });
            document.querySelectorAll('.tmd-photo-rowmid, .tmd-photo-row').forEach(el => {
                el.classList.remove('tmd-photo-rowmid', 'tmd-photo-row');
            });
            document.querySelectorAll('.tmd-photo-unwrap, .tmd-photo-spacer').forEach(el => {
                el.classList.remove('tmd-photo-unwrap', 'tmd-photo-spacer');
            });
        }
        let otherCells = 0;
        grids.forEach(grid => {
            grid.classList.add('tmd-photo-grid');
            if (legacyRoots.has(grid)) {
                this.applyLegacyGrid(grid, legacyRoots.get(grid), columns, original);
                return;
            }
            if (grid.style.getPropertyValue('grid-template-columns') !== want) {
                grid.style.setProperty('grid-template-columns', want, 'important');
            }
            const cellNodes = grid.querySelectorAll('.tmd-photo-cell, [role="listitem"]');
            otherCells += cellNodes.length;
            if (original) {
                const gridW = grid.clientWidth || 0;
                const colW = gridW > 0 && columns > 0 ? (gridW - 8 - 4 * Math.max(0, columns - 1)) / columns : 0;
                this.setBadgeVars(grid, colW);
                cellNodes.forEach(cell => {
                    let img = this.gridCellImgs.get(cell);
                    if (!img || img.isConnected === false || cell.contains?.(img) === false) {
                        img = cell.querySelector('img');
                        if (img) this.gridCellImgs.set(cell, img);
                    }
                    if (!img) return;
                    const imgState = this.legacyImgState.get(img);
                    if (imgState && imgState.src === img.src && imgState.loaded) {
                        if (this.nearViewport(cell) && this.needsThumbUpgrade(img, cell, colW)) this.upgradeThumb(img, cell, colW);
                        if (!cell.classList.contains('tmd-photo-loaded')) cell.classList.add('tmd-photo-loaded');
                        return;
                    }
                    this.watchTile(cell, img);
                    if (this.nearViewport(cell)) this.upgradeThumb(img, cell, colW);
                    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
                        this.legacyImgState.set(img, { src: img.src, loaded: true, ratio: img.naturalHeight / img.naturalWidth });
                    }
                });
            }
        });
        if (!legacyRoots.size) this.lastCellCount = otherCells;
        document.documentElement.classList.toggle('tmd-photo-original', original && grids.size > 0);
        // Layout may have shifted tile positions (aspect ratio / column changes);
        // the active marquee refreshes its cached rects on the next frame.
        this.app.quickSelect?.invalidateDragRects?.();
    }

    schedule() {
        if (this.paused) return;
        // Fast scrolling mounts/unmounts hundreds of rows per second. Laying
        // the whole grid out on every mutation mid-fling starved the main
        // thread (and made long media pages crash), so wait for the scroll to
        // settle and run one pass then.
        if (this.scrolling) {
            clearTimeout(this.timer);
            this.timer = null;
            this.pendingScrollApply = true;
            return;
        }
        clearTimeout(this.timer);
        this.timer = setTimeout(() => {
            this.timer = null;
            if (!this.paused) this.apply();
        }, 80);
    }

    // Pick the smallest pbs bucket that still covers the tile's physical pixels.
    // Always requesting name=large pulled up to 2048px bitmaps for every tile;
    // on long photo pages that decoded to gigabytes and crashed the tab.
    thumbNameFor(tile, widthHint) {
        const dpr = Math.max(1, Math.min(3, Number(window.devicePixelRatio) || 1));
        let w = Number(widthHint) || 0;
        if (!(w > 0)) {
            try { w = tile?.getBoundingClientRect?.().width || 0; } catch (e) { w = 0; }
        }
        if (!w) w = 360;
        const need = Math.ceil(w * dpr);
        const sizes = [240, 360, 480, 600, 720, 960, 1200];
        for (const size of sizes) if (need <= size) return size + 'x' + size;
        return sizes[sizes.length - 1] + 'x' + sizes[sizes.length - 1];
    }

    needsThumbUpgrade(img, knownTile, widthHint) {
        if (!img.src || !img.src.includes('pbs.twimg.com/media/')) return false;
        const m = /[?&]name=(\d+x\d+|thumb)(?:&|$)/.exec(img.src);
        if (!m) return false;
        return m[1] !== this.thumbNameFor(knownTile || img, widthHint);
    }

    upgradeThumb(img, knownTile, widthHint) {
        // Never swap thumbnail requests mid-fling: a pending bigger decode
        // during fast scrolling is wasted work and keeps the page busy while
        // the virtualized grid is already racing to mount rows. The settle
        // pass upgrades the tiles the user actually stopped on.
        if (this.scrolling) {
            this.pendingScrollApply = true;
            return;
        }
        const tile = knownTile || img.closest('.tmd-photo-cell, [role="listitem"]');
        this.watchTile(tile, img);
        if (!img.src || !img.src.includes('pbs.twimg.com/media/')) return;
        const m = /[?&]name=(\d+x\d+|thumb)(?:&|$)/.exec(img.src);
        const name = m ? m[1] : '';
        if (!name) return;
        const want = this.thumbNameFor(tile || img, widthHint);
        if (name === want) {
            img.dataset.tmdPhotoSrc = img.src;
            return;
        }
        img.dataset.tmdPhotoSrc = img.src;
        try {
            const url = new URL(img.src);
            url.searchParams.set('name', want);
            img.removeAttribute('srcset');
            img.src = url.toString();
            delete img.dataset.tmdPhotoWatch;
        } catch (e) {}
        this.watchTile(tile, img);
    }

    watchTile(tile, img) {
        if (!tile) return;
        if (img.complete && img.naturalWidth > 0) {
            if (!tile.classList.contains('tmd-photo-loaded')) tile.classList.add('tmd-photo-loaded');
            return;
        }
        tile.classList.remove('tmd-photo-loaded');
        if (img.dataset.tmdPhotoWatch === '1') return;
        img.dataset.tmdPhotoWatch = '1';
        img.addEventListener('load', () => {
            if (img.naturalWidth > 0) {
                tile.classList.add('tmd-photo-loaded');
                this.schedule();
            }
        }, { once: true });
    }
}

class TwitterMediaDownloaderApp {
    constructor() {
        this.storage = new StorageManager();
        this.shared = new SharedTabs();
        this.queue = new DownloadQueue(this.storage);
        this.queue.shared = this.shared;
        this.ui = new UIManager(this);
        this.photo = new PhotoGridEnhancer(this);
        this.details = new HistoryDetails(this.storage);
        this.details.shared = this.shared;
        this.isTweetDeck = location.hostname.includes('tweetdeck');
        this.quickSelect = null;
    }

    async init() {
        await this.storage.init();
        // Per-file dedupe keys are written a moment after each download; flush them
        // when the tab is hidden or closed so a finished run is never forgotten.
        const flushMedia = () => { this.storage.flushMedia().catch(() => { }); };
        window.addEventListener('pagehide', flushMedia);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') flushMedia();
        });
        // Strings were built before the saved settings existed; rebuild them now.
        this.ui.lang = this.ui.getLang();
        this.ui.applyScale();
        this.ui.applyBadgeBg();
        this.photo.init();
        await this.shared.init();
        await this.details.loadBacklog();
        this.ui.injectCSS();
        await this.ui.registerHistoryMenu();
        this.ui.renderHistoryUI();
        this.ui.renderStatusUI();
        this.queue.setConcurrency(this.storage.maxConcurrency);
        this.queue.onChange = stats => this.ui.updateStatus(stats);
        this.queue.onAutoLimit = limited => {
            if (limited) Toast.show(this.ui.lang.auto_limit || 'Downloads limited to one at a time', 4000);
        };
        this.registerHistoryCommands();
        this.batch = new MediaBatch(this);
        this.batch.init();
        this.quickSelect = new QuickSelect(this);
        this.quickSelect.init();

        document.addEventListener('mouseover', e => {
            let container = e.target.closest('article') || e.target.closest('[role="dialog"]') || e.target.closest('div[aria-labelledby]');
            if (container) window.tmdHoveredContainer = container;
        });

        document.addEventListener('keydown', e => {
            if (['INPUT', 'TEXTAREA'].includes(e.target.tagName) || e.target.isContentEditable) return;

            if (this.storage.shortcutEnabledFlag && this.storage.shortcutKey && e.key.toUpperCase() === this.storage.shortcutKey.toUpperCase()) {
                let container = window.tmdHoveredContainer;

                if (!container || !document.body.contains(container)) {
                    container = document.querySelector('[role="dialog"]') || document.querySelector('article');
                }

                if (container) {
                    let btn = container.querySelector('.tmd-img:hover') || container.querySelector('.tmd-media:hover') || container.querySelector('.tmd-post') || container.querySelector('.tmd-down');

                    if (btn && !btn.classList.contains('loading')) {
                        e.preventDefault();
                        e.stopPropagation();
                        if (typeof btn.onclick === 'function') {
                            btn.onclick(e);
                        } else {
                            btn.click();
                        }
                    }
                }
            }
        });

        this.ui.observePosts();
        this.bindPageDormancy();
    }

    // Hidden tabs and unfocused windows do not need to keep matching DOM
    // mutations or repainting grids. Pause only the visual observers/timers;
    // the download queue and active batch grabbing keep running.
    bindPageDormancy() {
        this.pageDormant = false;
        this.refreshPageDormancy = () => {
            const dormant = document.hidden
                || (typeof document.hasFocus === 'function' && !document.hasFocus());
            if (dormant === this.pageDormant) return;
            this.pageDormant = dormant;
            this.applyPageDormancy(dormant);
        };
        document.addEventListener('visibilitychange', this.refreshPageDormancy);
        window.addEventListener('focus', this.refreshPageDormancy);
        window.addEventListener('blur', () => setTimeout(this.refreshPageDormancy, 0));
        this.refreshPageDormancy();
    }

    applyPageDormancy(dormant) {
        this.quickSelect?.setDormant(dormant);
        this.photo?.setDormant(dormant);
        this.ui?.setPostsDormant?.(dormant);
        this.batch?.setDormant(dormant);
        if (!dormant) {
            this.batch?.sync?.();
            this.quickSelect?.sync?.();
        }
    }

    // Import and export live in the script menu so the huge history never has to be pasted by hand.
    registerHistoryCommands() {
        GM_registerMenuCommand('导入下载记录（选择 JSON 文件）', () => this.importHistoryFile());
        GM_registerMenuCommand('导出下载记录（备份为 JSON 文件）', () => this.exportHistoryFile());
    }

    importHistoryFile() {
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
            const result = this.storage.importHistory(entries);
            await this.storage.saveHistory();

            // A migration bundle can also carry the "already downloaded" cache and
            // settings from the old script. A plain array (or the old
            // {download_history: [...]} export) still imports history only.
            let mediaCount = 0;
            if (isBundle && Array.isArray(data.downloaded_media)) {
                for (const key of data.downloaded_media) {
                    if (typeof key !== 'string' || !key) continue;
                    this.storage.downloadedMedia.add(key);
                    mediaCount++;
                }
                if (mediaCount) await this.storage.saveMedia();
            }

            let settingCount = 0;
            if (isBundle && data.settings && typeof data.settings === 'object') {
                const allowed = new Set([
                    'merge_photos', 'save_history', 'auto_bookmark', 'download_subfolder',
                    'gif_format', 'photo_format', 'shortcut_enabled', 'index_padding',
                    'filename', 'shortcut_key', 'tmd_theme', 'tmd_lang', 'tmd_ui_scale',
                    'tmd_thumb_mode', 'tmd_badge_bg', 'dedupe_media', 'show_sensitive',
                    'filename_max_length', 'max_concurrency'
                ]);
                for (const [key, value] of Object.entries(data.settings)) {
                    if (!allowed.has(key)) continue;
                    await this.storage.setSetting(key, value);
                    settingCount++;
                }
            }

            this.ui.updateHistoryCount?.();
            const extras = [
                mediaCount ? `恢复去重缓存 ${mediaCount} 条` : '',
                settingCount ? `恢复设置 ${settingCount} 项（刷新后生效）` : ''
            ].filter(Boolean).join('，');
            alert(`导入完成：新增 ${result.added} 条，补全 ${result.enriched} 条，共 ${result.total} 条记录${extras ? '；' + extras : ''}。`);
        };
        input.click();
    }

    exportHistoryFile() {
        const blob = new Blob([JSON.stringify(this.storage.toStored())], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `download_history_${new Date().toISOString().slice(0, 10)}.json`;
        document.documentElement.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }

    async handleDownloadClick(btn, status_id, is_exist, index, retweeter_name = 'unknown', retweeter_id = 'unknown', options = {}) {
        if (btn.classList.contains('loading')) return 'busy';
        this.ui.setButtonStatus(btn, 'loading');

        // A tab open for hours does not know what another tab saved. Refresh the tail
        // chunks first so the dedupe checks below see those rows.
        await this.storage.syncRecent();
        if (this.storage.isDownloaded(status_id)) is_exist = true;

        let out = this.storage.filenamePattern.split('\n').join('');

        // Batch mode hands in already fetched metadata, so walking a whole media tab
        // costs no account API calls at all.
        let tweet = options.tweet || null;
        if (!tweet) {
            try {
                tweet = await TwitterAPI.fetchTweetJson(status_id);
            } catch (e) {
                this.ui.setButtonStatus(btn, 'failed', 'API_ERROR');
                return 'failed';
            }
        }

        if (!tweet || !tweet.legacy) {
            this.ui.setButtonStatus(btn, 'failed', 'API_ERROR');
            return 'failed';
        }

        let user = tweet.core?.user_results?.result?.legacy || { screen_name: 'unknown', name: 'unknown' };
        let invalid = Utils.getInvalidChars();
        let datetime = out.match(/{date-time(-local)?:[^{}]+}/) ? out.match(/{date-time(?:-local)?:([^{}]+)}/)[1].replace(/[\\/|<>*?:"]/g, v => invalid[v] || '') : 'YYYYMMDD-hhmmss';
        let textLength = out.match(/{full-text:(\d+)}/) ? parseInt(out.match(/{full-text:(\d+)}/)[1], 10) : 999;

        let info = {
            'status-id': status_id,
            'user-id': user.screen_name,
            'fav-count': tweet.legacy.favorite_count || 0,
            'user-name': user.name.replace(/[\n\t\\/|<>*?:"]|[\u200b-\u200d\u2060\ufeff]|🔞/g, v => invalid[v] !== undefined ? invalid[v] : ''),
            'date-time': Utils.formatDate(tweet.legacy.created_at, datetime),
            'date-time-local': Utils.formatDate(tweet.legacy.created_at, datetime, true),
            'full-text': (tweet.legacy.full_text || '').replace(/\s*https:\/\/t\.co\/\w+/g, '').replaceAll(/\n+/g, '\n').replace(/[\n\t\\/|<>*?:"]|[\u200b-\u200d\u2060\ufeff]/g, v => invalid[v] !== undefined ? invalid[v] : '').substring(0, textLength),
            'rt-user-name': retweeter_name.replace(/[\n\t\\/|<>*?:"]|[\u200b-\u200d\u2060\ufeff]|🔞/g, v => invalid[v] !== undefined ? invalid[v] : ''),
            'rt-user-id': retweeter_id ? retweeter_id : 'unknown'
        };

        let medias = tweet.legacy.extended_entities?.media || [];
        // Every media_key the post carries, read before index narrowing: only new-style
        // downloads write these per-file records.
        const postMediaKeys = medias.map(media => media?.media_key != null ? String(media.media_key).trim() : '').filter(Boolean);
        // Original 1-based position of every media item, so {index} and the -01/-02
        // suffix always match the tweet's own media order.
        let positions = medias.map((_, i) => i + 1);
        info['media-count'] = medias.length;

        if (index) {
            let idx = parseInt(index, 10) - 1;
            if (medias[idx]) {
                medias = [medias[idx]];
                positions = [idx + 1];
            } else {
                medias = [];
                positions = [];
            }
        }

        // Dedupe. A post whose media are all saved is skipped. Old history rows were
        // written before per-file keys existed and only know the post itself: when the
        // tweet is in history and none of its media has a per-file media_key record,
        // the post counts as fully saved — its old files (0-based numbering included)
        // stay as they are and nothing is downloaded again. Once any photo carries a
        // per-file record the post is judged file by file: fully recorded is skipped,
        // and a partly recorded multi-photo post is downloaded again as a whole because
        // {index} follows the tweet's own order — filling only the gaps would yield
        // files numbered 2,3,4 without 1.
        if (this.storage.dedupeMedia && medias.length) {
            const allSaved = medias.every(media => this.storage.isMediaSaved(media));
            const legacyPost = !index && this.storage.isDownloaded(status_id)
                && !postMediaKeys.some(key => this.storage.hasMedia(key));
            if (allSaved || legacyPost) {
                if (legacyPost) {
                    // Record what history vouched for, so later visits skip the post file
                    // by file even if the old history row is edited or removed.
                    const keys = [];
                    for (const media of tweet.legacy.extended_entities?.media || []) keys.push(...this.storage.mediaKeys(media));
                    this.storage.markMedia(keys);
                }
                this.ui.setButtonStatus(btn, 'exist', this.ui.lang.all_saved || 'Already saved');
                return 'deduped';
            }
        }

        if (medias.length > 0) {
            const collectSource = this.storage.mergePhotosEnabled && !index && medias.length > 1 && medias.every(media => media.type === 'photo');
            const sources = collectSource ? new Array(medias.length) : null;
            const individualNames = new Set();
            const mergeToSubfolder = this.storage.downloadSubfolderFlag;
            let mergedStem;
            let tasksLeft = medias.length;
            let totalBytes = 0;
            let fetchSizePromises = [];
            let missingSourceError;
            let cancelledAny = false;
            let savedFiles = 0;
            let tooLongWarned = false;

            // One place for the history write: a finished post and a partly cancelled
            // post both record what actually reached the disk, otherwise those files
            // look new on the next visit and get downloaded again.
            const recordPost = async () => {
                if (!this.storage.saveHistoryFlag || is_exist || !savedFiles) return;
                await Promise.all(fetchSizePromises);
                const sizeStr = totalBytes > 0 ? (totalBytes / (1024 * 1024)).toFixed(2) + ' MB' : 'Unknown';
                await this.storage.addHistory({
                    id: status_id,
                    user: info['user-name'],
                    type: medias.length > 1 ? 'Gallery' : info['file-type'],
                    postTime: new Date(tweet.legacy.created_at).getTime(),
                    thumb: medias[0]?.media_url_https ? medias[0].media_url_https + ':thumb' : '',
                    size: sizeStr
                });
                this.ui.updateHistoryCount();
            };

            medias.forEach((media, i) => {
                const mediaAliases = this.storage.mediaKeys(media);
                const gifFormat = media.type === 'animated_gif' ? this.storage.gifFormat : null;
                const saveAsGif = gifFormat === 'gif';
                const photoFormat = media.type === 'photo' && Object.hasOwn(Config.photoMime, this.storage.photoFormat)
                ? this.storage.photoFormat : null;
                const variants = media.video_info?.variants || [];
                const mp4Variants = variants.filter(v => v.content_type === 'video/mp4' && v.url);
                let sourcePhotoExt;
                if (media.type === 'photo') {
                    info.url = media.media_url_https;
                    if (info.url?.includes('?')) {
                        const photoUrl = new URL(info.url);
                        sourcePhotoExt = photoUrl.searchParams.get('format');
                        photoUrl.searchParams.set('name', 'orig');
                        info.url = photoUrl.href;
                    } else if (info.url) {
                        info.url = info.url.replace(/(:\w+)?$/, ':orig');
                    }
                } else {
                    const bestMp4 = mp4Variants.reduce((best, v) =>
                        !best || (v.bitrate || 0) > (best.bitrate || 0) ? v : best, null);
                    const nativeGif = saveAsGif && variants.find(v => v.content_type === 'image/gif' && v.url);
                    info.url = nativeGif?.url || bestMp4?.url;
                    if (!info.url && gifFormat !== 'mp4') info.url = variants[0]?.url;
                }

                if (!info.url) {
                    missingSourceError = gifFormat === 'mp4' ? 'NO_MP4_SOURCE' : (missingSourceError || 'NO_URL');
                    if (--tasksLeft === 0) this.ui.setButtonStatus(btn, 'failed', missingSourceError);
                    return;
                }

                if (!collectSource && !saveAsGif && !photoFormat) fetchSizePromises.push(fetch(info.url, { method: 'HEAD' }).then(res => {
                    let cl = res.headers.get('content-length');
                    if (cl) totalBytes += parseInt(cl, 10);
                }).catch(() => { }));

                info.file = info.url.split('/').pop().split(/[:?]/)[0];
                info['file-name'] = info.file.split('.')[0];
                info['file-ext'] = gifFormat || photoFormat || sourcePhotoExt || info.file.split('.').pop();
                info['file-type'] = media.type.replace('animated_', '');
                info.index = Utils.formatIndex(index || positions[i] || (i + 1), this.storage.indexPadding);

                info.out = (out.replace(/\.?{file-ext}/, '') + ((medias.length > 1 || index) && !out.includes('{index}') && !out.includes('{file-name}') ? '-' + info.index : '') + '.{file-ext}')
                    .replace(/{([^{}:]+)(:[^{}]+)?}/g, (_, name) => info[name] != null ? info[name] : '');

                if (!tooLongWarned && info.out.length > this.storage.filenameMaxLength) {
                    tooLongWarned = true;
                    Toast.show((this.ui.lang.filename_too_long || 'File name may be truncated by the browser') +
                        ' (' + info.out.length + ')', 4000);
                }

                if (collectSource) {
                    individualNames.add(info.out.toLowerCase());
                    if (i === 0) mergedStem = info.out.slice(0, -(info['file-ext'].length + 1)) + '_merged';
                }
                this.queue.add({
                    url: info.url, name: info.out, saveAsGif, photoFormat, collectSource,
                    onload: async (outputBytes = 0, source) => {
                        this.storage.markMedia(mediaAliases);
                        if (sources) sources[i] = source;
                        totalBytes += outputBytes;
                        savedFiles++;
                        if (--tasksLeft === 0) {
                            // Land the dedupe keys now, together with the history row.
                            await this.storage.flushMedia();
                            if (cancelledAny) {
                                this.ui.setButtonStatus(btn, 'download', this.ui.lang.download);
                                // Some files of this post did save; record them so they
                                // are not offered again on the next visit.
                                await recordPost();
                                return;
                            }
                            if (missingSourceError) {
                                this.ui.setButtonStatus(btn, 'failed', missingSourceError);
                                return;
                            }
                            let mergeError;
                            if (sources) {
                                try {
                                    const merged = await Utils.mergePhotos(sources);
                                    if (merged) {
                                        while (individualNames.has((mergedStem + '.png').toLowerCase())) mergedStem += '_merged';
                                        await this.queue.saveBlob(merged, mergedStem + '.png', mergeToSubfolder);
                                        totalBytes += merged.size;
                                    }
                                } catch (error) {
                                    mergeError = 'MERGE_FAILED';
                                    console.error('[TMD] Could not save merged image:', error);
                                } finally {
                                    sources.length = 0;
                                }
                            }
                            this.ui.setButtonStatus(btn, mergeError ? 'failed' : 'completed', mergeError || this.ui.lang.completed);
                            await recordPost();
                        }
                    },
                    onerror: error => {
                        tasksLeft = -1;
                        const reason = (gifFormat || photoFormat) && (error?.message || error?.error);
                        this.ui.setButtonStatus(btn, 'failed', reason || 'ERROR');
                    },
                    // Browser save dialog dismissed: not a failure, but files already saved are recorded.
                    oncancel: () => {
                        cancelledAny = true;
                        tasksLeft = Math.max(tasksLeft - 1, 0);
                        if (tasksLeft === 0) {
                            this.ui.setButtonStatus(btn, 'download', this.ui.lang.download);
                            this.storage.flushMedia().catch(() => { }).then(() => recordPost())
                                .catch(error => console.warn('[TMD] 记录下载历史失败：', error));
                        }
                    }
                });
            });
        } else {
            this.ui.setButtonStatus(btn, 'failed', 'MEDIA_NOT_FOUND');
            return 'failed';
        }
        return 'queued';
    }

    // Batch entry. It uses the same lookup as the download log's backfill: the logged-in
    // API first, the public endpoint as the fallback, inside the shared 450 per 15 minutes.
    // The public endpoint alone returns nothing for sensitive or protected posts, which
    // made every batch item end up as "skipped".
    async batchDownload(statusId, btn = null) {
        await this.details.waitForSlot();
        // The visible tile badge is handed in, so the batch updates it in place.
        const target = btn || document.createElement('div');
        return this.handleDownloadClick(target, statusId, this.storage.isDownloaded(statusId),
            null, 'unknown', 'unknown');
    }
}

new TwitterMediaDownloaderApp().init();