# 歷輪驗證紀錄(2026-12-22 自 state.md 搬出,原文逐字)

現況見 `state.md`;本檔只在需要某輪細節時查閱.段名「最近一次驗證」「前次驗證」係搬出當時之相對稱呼.

## 最近一次驗證(2026-12-31,gf1985:外部審查與排程第 1970、1519 項之處置)

- 對象為晚於套件版號 1.0.113 之改動(`dist/` 為 1.0.113 之產物):p10 明給之 `label` 一律顯示、類別之實例不收、p8 以成員全為群組之群組為端點之邊計入排版、p6 PNG 之記憶體;行為改變見 README〈After 1.0.113〉.
- 全套 `npm test`(wsemi 1.9.132):1488 passing、0 failing、1 pending(p1 群組之自我迴圈,引擎限制);標準圖只重產 1 張(`test/pics/p8/微服務叢集架構圖.png`:閘道移至叢集上方,經主控看過改前、改後之圖),其餘 0 改動.
- `test/golden/engineCalls.json` 重產:只有 p6 png 四組之頁上畫布邊長由 2200 改 200,其餘逐字相同.
- p6 PNG 改前改後逐位元組相同:標準圖 31 案與固定種子之隨機圖 10 張.
- 十條產線同一套規則(規則帳本規則 5～8、11);改動範圍 → 測試檔見規則 9.歷輪紀錄見 `state_rounds_202612.md`.

## 最近一次驗證(2026-12-30,fc1799:外部審查之發現逐條處理)

- 對象為晚於套件版號 1.0.112 之改動(`dist/` 仍為 1.0.112 之產物):沒有成員之群組、色票外配色、四方向、斷行、SVG 單獨開啟、只有 `items` 之節點、整張圖之時限;行為改變見 README〈After 1.0.112〉.
- 全套 `npm test`(wsemi 1.9.130):1458 passing、0 failing、1 pending(p1 群組之自我迴圈,引擎限制);標準圖 0 改動.另以隨機圖 45 張(空群組、巢狀、只有項目、表情符號、四方向)經十條產線,皆成功且文字齊全.
- `test/golden/engineCalls.json` 重產:p2、p3、p6、p10 之 `rich` 與 p6 之 `special`(svg)為刻意差異,其餘逐字相同.
- 十條產線同一套規則(規則帳本規則 5～8、11);改動範圍 → 測試檔見規則 9.歷輪紀錄見 `state_rounds_202612.md`.

## 最近一次驗證(2026-12-24:產圖失敗之訊息帶出原因與 CDN 網址)

- 套件版號 1.0.109;規則帳本規則 10 之改動未發布(`dist/` 仍為 1.0.109 之產物),標準圖 0 改動.
- 不起真瀏覽器之測試已跑:`unit-renderFail` 67、`unit-engineData` 29、`unit-inputGuard` 101、`unit-inlineScript` 5、`unit-wpwOnly` 4、`unit-cdnWiring`(R-FC-CDN-02 以外)14、`api-wpwWiring`(真瀏覽器 1 案以外)19,皆通過.
- **待跑**:以真瀏覽器渲染之測試檔(`p1`～`p10`、`api-adv-p1`～`p10`、`api-drawn`、`wflowchart`、`unit-p10CycleOrder`、`unit-cdnWiring` 之 R-FC-CDN-02、`api-wpwWiring` 之真瀏覽器案);交付前跑全套.
- 前一次全套 `npm test`(2026-12-22,規則 5~8):1291 passing、0 failing、1 pending(p1 群組之自我迴圈).
- 十條產線同一套規則(規則帳本規則 5~8);改動範圍 → 測試檔見規則 9(含交給引擎之資料 golden:`test/unit-engineData.test.mjs`).歷輪紀錄見 `state_rounds_202612.md`.

## 最近一次驗證(2026-12-08,排程第 992 項:p10 含環圖之根層斷環依數據之節點順序,Gitea semi/opensrcOper #321)

- 套件版號 1.0.88(本輪未改版、未發布、未提交;`dist/`、`script.txt`、`package.json`、標準圖皆 0 改動).
- `src/p10/gen.mjs` `build()`:含環時根層 children 依數據序混排(規則帳本規則 4);不含環與巢狀容器之順序不變.
- 新增 `test/unit-p10CycleOrder.test.mjs` 7 案;全套 `npm test`:**398 passing、0 failing、0 pending**(約 3 分;前次記錄之 391 + 7).p10 之 43 個渲染案 SVG 逐字與 PNG 快照 0 變更.
- 手列變異 12 項全數擊殺(改動行在 `PAGE_HTML` 字串內,機械變異不適用).

## 前次驗證(2026-11-26,排程第 651 項:測試之 CDN 路由改用 w-playwright 啟動後鉤子)

- 套件版號 1.0.67(本輪未改版、未發布、未提交;`src/`、`package.json`、`script.txt`、`dist/`、標準圖皆 0 改動;只改測試端 4 檔:`test/tools/cdn.mjs`、`test/unit-cdnWiring.test.mjs`、`test/api-wpwWiring.test.mjs`、`test/p10.test.mjs`;相依為 w-playwright 1.0.6、w-package-tools-e2e 1.0.55).
- `installCdn()` 改以 `wpw.onBrowserCreated((t) => cdn.routeBrowser(t))` 掛路由(鉤子之註冊集中於橋接檔一處),回傳還原函數;刪除 `setBrowserTypeForTest` 替身內自包 `cdn.routeBrowser(await next())` 之接線(橋接檔與 `api-wpwWiring.test.mjs`)與其「每處 `next()` 皆包裝」之靜態守門;改為「鉤子已掛、啟動出口 `cdn.isRouted(browser)`」守門(規則帳本 R-FC-CDN-04,8 案;R-FC-CDN-02 增 1 案).`p10.test.mjs` 之 `before` 時限改 `cdn.hookTimeoutMs + wpw.LAUNCH_HOOK_TIMEOUT_MS`(串行相加).
- 全套 `npm test`:**391 passing、0 failing、0 pending**(約 3 分;385 舊案 + 6 新案:`unit-cdnWiring.test.mjs` 12 → 18 案);`npm pack` 發布包解開之目錄配置(複製 `test/` 含 `_cache` 與 `node_modules` 之非連結副本)391 passing;斷網情境(`W_CDN_OFFLINE=1`、全域 `fetch` 對非回送位址拒絕、Chromium 加 `--host-resolver-rules=MAP * ~NOTFOUND`)391 passing,啟動 299 次、被阻擋之 `fetch` 0 筆.受影響三檔(`unit-cdnWiring`、`api-wpwWiring`、`p10`)連跑 5 次皆 82 passing.標準圖 0 張改變.變異驗證見規則帳本規則 3.
- eslint:四檔無新增(`p10.test.mjs` 既有 5 項同改前).

## 前次驗證(2026-11-25,排程第 632 項續:測試不連 CDN 改用共用函式;已被上段更新接線方式與案數)

- 套件版號 1.0.63(本輪未改版、未發布、未提交;`src/`、`script.txt`、`dist/` 皆 0 改動;`package.json` 只加 `devDependencies.w-package-tools-e2e ^1.0.51`,`package-lock.json` 隨之更新,wsemi 1.9.74 → 1.9.75 為該套件所依).
- 「測試不連 CDN」改由自有套件 **w-package-tools-e2e 之 `createCdnLocal`**(README §2.13)提供,本庫移除自寫之原型(`test/tools/cdnLocal.mjs`、`genCdnManifest.mjs`、`cdnAcquireChild.mjs`、`cdnLocal.manifest.json`、`test/unit-cdnLocal.test.mjs` 29 案);保留本庫專屬之接線:橋接檔 `test/tools/cdn.mjs`、`test/tools/cdn.roots.mjs`(根網址＝`src/common/cdn.mjs` 之 `PKG` 表)、清單 `test/tools/cdn.manifest.json`(共用庫 CLI 產生,內容與原型之清單 126 檔逐一相同)、`test/unit-cdnWiring.test.mjs`(12 案);`snapshot.mjs`、`lib.mjs`、`p10.test.mjs`、`wflowchart.test.mjs`、`api-wpwWiring.test.mjs` 改接 `cdn`.規則見規則帳本規則 3(R-FC-CDN-01~05).
- 全套 `npm test`:**385 passing、0 failing、0 pending**(約 3 分;373 舊案 + 12 新案).清空快取後平行全套 385 passing,`downloads.jsonl` 125 列/125 種內容各 1 列/1 個行程;暖快取連跑 3 次皆 385 passing;發布包解開之目錄配置(`npm pack` 解開後複製 `test/` 與 `node_modules`)385 passing;斷網情境(`W_CDN_OFFLINE=1`、全域 `fetch` 對非回送位址拒絕、Chromium 加 `--host-resolver-rules=MAP * ~NOTFOUND`)385 passing,攔截紀錄 0 筆;`unit-cdnWiring.test.mjs` 單檔連跑 20 次皆 12 passing.標準圖 0 張改變(`git status --short test/pics` 無輸出).19 項接線變異全轉紅.
- 測試首次執行會自 jsDelivr 下載 126 個網址(約 14 MB)至 `test/_cache/cdn/`(`W_CDN_OFFLINE=1` 時不連網);修改 `src/common/cdn.mjs` 後須以共用庫 CLI 重產清單(規則 3).

## 前次驗證(2026-11-25,排程第 632 項:測試不連 CDN,自寫原型版;已被上段取代)

- 全套 402 passing(373 + 29 新案)、冷快取／暖快取／發布包配置／斷網情境皆綠,19 次全套 1 次失敗(p6 `flat-tb` 逾時,見〈已知缺口〉);修前(HEAD 之測試,斷網阻擋器):62 passing、311 failing(15 分 44 秒).

## 前次驗證(2026-11-13,排程第 442 項:改經 w-playwright 啟動)

- 套件版號 1.0.45(該輪未改版、未發布、未提交;`dist/` 未重建).
- 渲染瀏覽器一律經自有套件 **w-playwright ^1.0.1**(實裝 1.0.1;其依賴 `playwright-core` 精確 1.64.1,與前版 `playwright` 1.64.1 同版),本套件 `package.json` 已無 `playwright`／`playwright-core`(規則 2).
- 全套 `npm test`(`mocha --parallel "test/*.test.mjs" --timeout 180000`):**373 passing、0 failing、0 pending**(約 3.5 分;其中新增 24 案:`test/api-wpwWiring.test.mjs` 20 案、`test/unit-wpwOnly.test.mjs` 4 案).標準圖 0 張改變(`git status --short test/pics` 無輸出).
- 只啟動 headless shell(無頭預設),未啟動真 Chrome／Edge／完整 Chromium;全套前後錯誤密碼次數皆 0.

## 更早之驗證(2026-11-09;p9 標準圖基線之來源)

- 套件版號 1.0.38(該輪未改版、未發布).
- 全套 `mocha --parallel "test/*.test.mjs" --timeout 180000`:**349 passing、0 failing、0 pending**(約 2.5 分).
- 渲染瀏覽器(該輪為 `dependencies.playwright` **^1.64.1**,lock 1.64.1;現已改由 w-playwright 釘住同版):Chromium 156.0.8078.4、headless shell 1248;前版 1.63.0 為 Chromium 153.0.8010.12、1243.升版後 p9 有 20 案比對失敗(151~3872 像素差,容差 60),經對照舊版(1.63.0 全 31 案綠且與標準圖逐像素 0 差)分類為 BROWSER-ONLY,逐張目視與 DOM 幾何對照確認僅連線標籤之文字次像素定位不同(節點、連線、文字、折行、尺寸不變)後,**重產 p9 標準圖 20 張**(`test/pics/p9/`):
  - 合成 8:`diamond`、`edges-mix`、`cycle`、`english`、`group-edge`、`newline-label`、`newline-multi`、`newline-lr`.
  - 範例圖 12:電商平台架構圖、微服務叢集架構圖、物聯網平台架構圖、系統分層架構圖、訂單處理流程圖、會員註冊流程圖、資料清洗流程圖、工單處理流程圖、模組組成圖、頁面導覽關聯圖、資料流向圖、權限角色關聯圖.
  - 其餘 303 張標準圖(含 p10 與 p9 之 11 案)0 變更;`git diff --stat test/pics` 恰為上列 20 張.
- 影像比對度量已隨 `devDependencies.pixelmatch` 升至 **8.0.0**(lock 釘 8.0.0),判定選項統一為 `{ threshold: 0.1, includeAA: false, checkerboard: true }`,容差 `MAXDIFF = 60` 不變;該次升版時 323 張標準圖 0 張比對失敗、0 張重產.
  其中含半透明像素(0 < alpha < 255)者 66 張(p4 5 張、p5 29 張、p6 32 張),亦全數通過.
