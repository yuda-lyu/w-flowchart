# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## 規則 1:PNG 快照基準之比對度量(pixelmatch 8)

**規則**:測試中所有 PNG 像素比對一律以 pixelmatch 8 之下列選項判定,容差(反鋸齒雜訊像素上限)`MAXDIFF = 60`:

```js
pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1, includeAA: false, checkerboard: true })
```

- `threshold: 0.1`、`includeAA: false`、`checkerboard: true` 皆**明寫**,不依賴函式庫預設(8 之 `checkerboard` 預設為 true,明寫為避免日後預設改變而悄悄改變判定).
- **度量變更(破壞性,2026-11-09)**:pixelmatch 8 之色差度量由 YIQ 改為 OKLab HyAB,無選項可還原 7 之判定.8 比 7 敏感之處:近黑區 16~31 級明度差、飽和色 16~31 級色偏;透明背景下半透明內容之真實改變 8 抓得到而 7 抓不到(`checkerboard: true`).每通道 ≤ 12 級之雜訊兩版皆不計.參數與容差之取捨來自上游自有套件(w-package-tools-e2e)之量測,本套件沿用同值,不自行放寬.
- **瀏覽器變更(破壞性,2026-11-09)**:`playwright` `^1.63.0` → `^1.64.1`(Chromium 153.0.8010.12 → 156.0.8078.4;headless shell 1243 → 1248)改變 p9 連線標籤(React Flow `edge-textwrapper`)之文字量測與次像素定位:標籤矩形變動 ≤ 1.4 CSS px、字形原點位移 ≤ 0.9 CSS px,節點、群組、連線路徑 0 變動、文字與折行不變、畫布尺寸不變.p9 含連線標籤之標準圖 20 張因此重產(清單見 `sgud/state/state_rounds_202612.md`);無連線標籤之案與其他產線(p1~p8、p10)比對結果不變.
- 不放寬 `MAXDIFF` 與 `threshold` 去吸收度量或瀏覽器差異;不整批重產.
- **實裝版號以程式讀,不寫死於 README 與本檔之現況敘述**:playwright-core 為 `node_modules/playwright-core/package.json` 之 `version`;Chromium 與 headless shell 為同夾 `browsers.json` 內 `chromium-headless-shell` 之 `browserVersion`、`revision`.標準圖最近一次全數通過之版本記於 `sgud/state/state.md`.

**單一擁有者**:`pngCompare` 於兩處各內嵌一份(`test/p10.test.mjs`、`test/snapshot.mjs`),選項與容差必須同值.

**盤點指令**(站點全集;預期恰 2 處且選項字串相同):

```
git grep -n "pixelmatch(" -- test
git grep -n "MAXDIFF = " -- test
```

| 站點 | 選項 | 容差 | 判定 |
|---|---|---|---|
| `test/p10.test.mjs:38` | `{ threshold: 0.1, includeAA: false, checkerboard: true }` | `MAXDIFF = 60`(`:23`) | 已套 |
| `test/snapshot.mjs:29` | 同上 | `MAXDIFF = 60`(`:15`) | 已套 |

**升度量或瀏覽器(playwright)後標準圖比對失敗之處置**(只在度量變更、瀏覽器換版時適用;對照組一律「暫裝舊版」,**不寫入 `package.json` 與 lock**):
1. 先跑既有測試,全綠者無須處理.動工前先存一份 `git diff -- package.json package-lock.json`(還原後比對用).
2. 有失敗者,依變更類型暫裝舊版取得對照:
   - **度量(pixelmatch)**:`npm i --no-save pixelmatch7@npm:pixelmatch@7.2.0`,對「標準圖 vs 當次輸出」以 7 與 8 各算一次(同一組選項).`snapshot.mjs` 失敗時 `<案>.new.png` 為當次輸出;`p10.test.mjs` 只存 `<案>.diff.png`,須先重跑取得當次輸出;有 `<案>.alt.png` 者主基準與 alt 都要算.
   - **瀏覽器(playwright-core;2026-11-13 起經 w-playwright,規則 2)**:版本由 w-playwright 精確釘住,本套件不直接宣告 `playwright`／`playwright-core`;且 w-playwright 於實裝 playwright-core ≠ 其內附表時拒絕啟動(`E_PW_VERSION`),故不能只換 playwright-core.對照組改暫裝舊版 w-playwright(`npm i --no-save w-playwright@<舊版>`,其精確釘住之 playwright-core 隨之換版;**此作法尚未實跑**,舊版須存在於私有倉庫、其 headless shell 須已在 `%LOCALAPPDATA%/ms-playwright`),先確認 `node_modules/playwright-core/package.json` 為舊版,再單檔跑失敗之 `test/pN.test.mjs`(標準圖由舊版產出者,舊版應全綠).要取得「每案」像素計數(單檔測試只在失敗時回報計數)與兩版並排,可另裝別名 `npm i --no-save pw_old@npm:playwright@<舊版>`,於暫存腳本內同一行程各 import 一次、各渲染同一案;單檔測試之失敗證據 `<案>.new.png` 在還原後重跑時會再產生.
3. 分類:METRIC-ONLY(7 之計數 ≤ 容差 < 8 之計數)、BROWSER-ONLY(舊版綠、新版紅)為重產候選;度量兩版計數皆 > 容差、或瀏覽器舊版也紅(BOTH-FAIL)非該變更所致,依一般流程查因,**不得以重產處理**,寫入報告由主控裁定.
4. **還原**(瀏覽器):`npm i --no-audit --no-fund`(依現 lock;別名套件隨之被修剪),確認 `node_modules/w-playwright`、`playwright-core` 為新版、`package.json` 仍為新版範圍,且 `git diff -- package.json package-lock.json` 與第 1 步所存相同.
5. 只重產候選中**逐張目視確認畫面內容確實未改變**者:`UPDATE_BASELINE=1` 搭配 `--grep`(`it` 標題為 `[合成|範例圖|菱形|方位|真圖] <名>`;mocha 之 `--grep` 須寫成 `"/…(a|b|c)$/"` 才視為正規式,否則字串被跳脫)只跑該案,實跑 passing 數須等於候選數;重產後 `git diff --stat test/pics` 須只含這些張,且重產檔與當次輸出位元相同(兩次渲染位元決定性).
   - 瀏覽器換版之「內容未改變」判準(三項皆須成立,不能只憑目視):①並存兩版渲染同一案並傾印 `#shot` 內全部元素與文字節點之版面矩形(`getBoundingClientRect`、`Range.getClientRects`):元素集與順序相同、節點與群組容器與連線路徑 ≤ 0.01 CSS px、文字內容與折行相同、畫布尺寸相同;②差異像素 100% 落在「版面有變動之元素矩形(外擴 4 CSS px)」內;③新舊並排放大逐張目視(基準 | 新輸出 | 差異×8),存證據夾.任一項不成立(節點位移、換行改變、尺寸不同)即屬內容改變,不重產,列入報告附放大圖與座標.
6. 結束前移除暫裝之舊版,`package.json` 與 lock 不得含 `pixelmatch7`、舊版 w-playwright／playwright 或別名套件;刪除 `test/pics/*/` 內之 `*.new.png`、`*.diff.png`.

**對應測試**:`test/p10.test.mjs`、`test/p1.test.mjs`~`test/p9.test.mjs`(經 `test/snapshot.mjs`);指令 `npm test`.

## 規則 2:瀏覽器啟動一律經 w-playwright(2026-11-13,排程第 442 項;w-playwright 帳本 R-PW-ONLY、R-PW-WIRING 於本套件之落實)

**背景**:Windows 上 Chromium 系瀏覽器(真 Chrome 153 起、完整 Chromium、Edge)每啟動一個新根行程即以錯誤密碼替目前使用者呼叫一次 `LogonUser`,10 分鐘內 10 次即鎖帳號.w-playwright 於每次啟動合併出恰一串 `--disable-features`(Playwright 預設＋`AutofillAiWalletPrivatePasses`＋呼叫端自給者)並統一 Playwright 版本(`playwright-core` 精確版本;實裝版號之讀法見規則 1).本套件只啟動無頭 headless shell(不觸發 `LogonUser`),但依全庫規則一律經 w-playwright.

| 條 | 規則 | 測試 |
|---|---|---|
| R-FC-WPW-01 | `src/common/launchBrowser.mjs` 為**唯一**瀏覽器啟動點(內部呼叫 `wpw.launchChromium({ headless: true })`),p1~p10 之 10 個站點皆呼叫 `launchBrowser()`,不得出現第二個 `wpw.launchChromium(` 於 `src/`;每個站點送出之選項含守門:恰一個 `--disable-features`、置於 `args` 最後、含 `AutofillAiWalletPrivatePasses`、`ignoreDefaultArgs` 含 Playwright 預設串、`headless: true` | `test/api-wpwWiring.test.mjs`(站點全集 1 案;17 個 (模式,輸出) 組合各 1 案,以 `setBrowserTypeForTest` 替身斷言**替身確被呼叫**且選項含守門) |
| R-FC-WPW-02 | 接縫至少一案不用替身:替身 `next()` 走真路徑,真啟動 headless shell 產出合法 PNG,且送出之選項含守門;受管瀏覽器缺檔時 `WFlowchart()` reject 帶 `code: 'E_BROWSER_MISSING'`(本套件不自動安裝,`autoInstall` 維持預設關) | `test/api-wpwWiring.test.mjs`(末二案);全套之真啟動 |
| R-FC-WPW-03 | `src`、`test`、`toolg` 之 `.mjs`／`.js` 不得以靜態匯入、動態 `import()`、`require` 引用 `playwright`／`playwright-core`;`package.json` 不宣告兩者,`dependencies` 宣告 `w-playwright`;`toolg/gDistRollup.mjs` 之 `external` 與 `globals` 以 `w-playwright` 取代 `playwright`;不得為對照舊版瀏覽器而把 playwright 加回 `package.json`(對照用暫裝,規則 1) | `test/unit-wpwOnly.test.mjs`(4 案,含掃描檔數防空集合與正則自檢) |
| R-FC-WPW-04 | `README.md` 之安裝段寫明:安裝即帶入 playwright-core(版號與 headless shell 修訂號寫讀法,不寫死)、受管瀏覽器以 `wpw.ensureChromium()` 取得且不寫 `npx playwright install`、離線以 `PLAYWRIGHT_BROWSERS_PATH`(載入前設定)、本套件不用系統 Chrome／Edge、一律加入之守門參數與原因、`PWDEBUG`／`SELENIUM_REMOTE_URL` 不支援、行為變更 | 人工(盤點指令見下) |

**盤點指令**(站點全集;預期 10 處站點、`wpw.launchChromium(` 於 `src/` 恰 1 處):

```
git grep -n --untracked "launchBrowser()" -- "src/*.mjs"
git grep -n --untracked "wpw\.launchChromium(" -- src
rg -n --glob "*.{mjs,js}" --glob "!**/node_modules/**" --glob "!**/dist/**" "(from\s+|import\(\s*|require\(\s*)['\"`]playwright(-core)?['\"`/]" src test toolg
rg -n --glob "**/package.json" --glob "!**/node_modules/**" "\"playwright(-core)?\"\s*:" .
```

| 站點(`launchBrowser()` 呼叫) | 可達之 (模式,輸出) | 判定 |
|---|---|---|
| `src/p1/gen.mjs` | p1 png、svg | 已套 |
| `src/p2/gen.mjs` | p2 png、svg | 已套 |
| `src/p3/gen.mjs` | p3 png、svg | 已套 |
| `src/p4/gen.mjs` | p4 png、svg | 已套 |
| `src/p6/gen.mjs`(第一處) | p6 png | 已套 |
| `src/p6/gen.mjs`(第二處) | p6 svg | 已套 |
| `src/p7/gen.mjs` | p7 png、svg | 已套 |
| `src/p8/gen.mjs` | p8 png、svg | 已套 |
| `src/p9/gen.mjs` | p9 png(不支援 svg) | 已套 |
| `src/p10/gen.mjs` | p10 png、svg | 已套 |
| p5(D2/WASM,無瀏覽器) | — | 不適用 |

測試側之直接啟動(非 production 站點,亦經 w-playwright):`test/lib.mjs`(p10 舞台頁)、`test/wflowchart.test.mjs`(SVG XML 解析案).

**逐站點變異**(2026-11-13):將各站點改為不經 w-playwright(拋出帶 `E_LAUNCH` 之錯,使判別只剩「替身應被呼叫」),11 次變異(10 站點＋共同啟動點)接線測試皆轉紅且恰為該站點可達之組合(單站點 1~2 案、共同啟動點 17 案),還原後 `git diff -- src` 位元不變.

**行為變更**(寫於 README):啟動失敗之 `Error` 帶 w-playwright 之 `code`(`E_BROWSER_MISSING`、`E_LAUNCH`、`E_LAUNCH_TIMEOUT`、`E_ENV`、`E_PW_VERSION`;`E_LOGON_GUARD` 只用於非 headless shell,本套件不會遇到),訊息為固定詞彙,不再是 Playwright 之原訊息.輸出之 PNG／SVG 不變(標準圖 0 張改變).

**不納入**:`dist/` 為發布時自動產製,本輪未重建(`toolg/gDistRollup.mjs` 已改 external;以相同選項建置至暫存夾,UMD 包為 `require("w-playwright")`,經該包真渲染 p10 一張為合法 PNG).

## 規則 3:測試不連 CDN(2026-11-24,排程第 632 項;全域技能 role-coder-for-test §5.3;2026-11-25 改用共用函式)

**背景**:產品之渲染頁自 jsDelivr 載入 21 個鍵(16 個庫;`src/common/cdn.mjs` 之 `PKG`,版本精確鎖定),p8 另於 Node 端 `fetch` 其 CSS.測試依賴外網,網路不穩時大量轉紅(本機 2026-11-24 外網不穩時全套 81 紅,錯誤為 `dagre`／`G6`／`ELK`／`ReactDOM` 未定義、`Failed to fetch dynamically imported module`).**本規則只改測試端,不改產品**:`src/` 不含任何測試接縫,未經測試接縫時產品仍照舊連 CDN(R-FC-CDN-05 守門).

**設計**:取得、校驗、鎖、路由、`fetch` 補丁等通用機制由自有套件 **w-package-tools-e2e 之 `createCdnLocal`**(`devDependencies ^1.0.51`;介面、限制與時限見其 `README.md` §2.13)提供,**本庫不再自寫**(2026-11-24 之原型 `test/tools/cdnLocal.mjs` 與其 29 案已於 2026-11-25 移除,各案之涵蓋對照見下);本庫只保留「接線」與「與產品網址表之一致性」:
1. **橋接檔 `test/tools/cdn.mjs`**:建立本行程唯一之實例 `cdn`(`manifest: test/tools/cdn.manifest.json`、`cacheDir: test/_cache/cdn`〔以檔案位置定位,不隨 `process.cwd()`〕、`allowLoopback: false`——本套件之頁面皆 `setContent`、不連本機服務,回送位址亦視為外部);`installCdn()` 只呼叫共用庫之 `cdn.install({ wpw, patchFetch: true })`(2026-12-29 起,取代本庫自寫之安裝與撤回;行程內只裝一次,任一步失敗即全撤回,**回傳還原函數**——呼叫即撤回兩者,之後再呼叫即重裝,已裝好時重複呼叫回傳同一還原函數):以 w-playwright 之**啟動後鉤子** `onBrowserCreated` 對每個**最終回傳給呼叫端**之 browser 掛路由(本套件之單一啟動出口 `src/common/launchBrowser.mjs` 與測試端直接 `wpw.launchChromium` 皆經此),並補丁 Node 端 `fetch`(p8 之 `cdnFetchText`).鉤子與 `setBrowserTypeForTest`(替換、只有堆疊頂之替身被呼叫)正交:測試檔自設之替身(`api-wpwWiring.test.mjs` 之 `makeProbe(true)`)內直接回傳 `next()` 之結果即可,**不自包 `cdn.routeBrowser`**,鉤子之註冊只在橋接檔此一處.鉤子於替身回傳**之後**才對最終回傳者套用(替身內 `next()` 之內層結果當下尚未掛),故 `cdn.isRouted` 須於啟動完成後斷言;替身若回傳非 Playwright 物件之假物件,鉤子之 `routeBrowser` 拋 `E_CDN_ARG` 而啟動 reject `E_LAUNCH_HOOK`,以假物件驗接線之測試須先呼叫還原函數(本庫之替身只拋錯或回傳真 browser,不涉及).R-FC-CDN-04 守門之內容見下表.
2. **清單 `test/tools/cdn.manifest.json`**(126 個網址、125 種內容、21 個根,約 14 MB;sha256 為首次取得時釘選)由共用庫 CLI 依 `test/tools/cdn.roots.mjs`(單一事實來源＝`src/common/cdn.mjs` 之 `PKG` 表)產生:`node node_modules/w-package-tools-e2e/tools/genCdnManifest.mjs --roots test/tools/cdn.roots.mjs --out test/tools/cdn.manifest.json`(需連網;加 `--check` 重新下載比對、不寫檔).
3. **取得點與檢查**:各測試檔之 `before` 以 `this.timeout(cdn.hookTimeoutMs)`(35.5 分;`p10.test.mjs` 之 `before` 串行 `cdn.ensure()` 再啟動舞台頁,故為 `cdn.hookTimeoutMs + wpw.LAUNCH_HOOK_TIMEOUT_MS`〔w-playwright 之含首次安裝之啟動建議時限,1150000 毫秒;兩段最壞時間相加,常數取自 `wpw`、不自寫數字〕)呼叫 `cdn.ensure()` 再取 `cdn.violationMark()`,`after` 以 `cdn.assertNoViolation(mark)` 檢查(涵蓋 `close()` 未呼叫或其錯誤被吞掉者);不沿用 mocha 全域 180 秒.快取 `test/_cache/cdn/<sha256>`(內容定址;不入版控,`.gitignore`／`.npmignore` 皆列),`downloads.jsonl` 每個下載之檔一列(只下載一次之證據);**首次須能連 jsDelivr 下載約 14 MB**,多個 mocha worker 同時首次取得時只由一個行程下載(`.lock` 資料夾鎖,殘留回收、心跳、等候上限皆在共用庫).離線:`W_CDN_OFFLINE=1`(缺檔不連網,直接 `E_CDN_OFFLINE_MISSING`).
4. **npm 包**:依 dspec〈自有套件之npm發布範圍〉第 4 條 `test/tools/` 一律不排除,故 `.npmignore` 為 `/test/*` 加 `!/test/tools/`(`npm pack --dry-run`:`test/tools/` 3 檔入包,`test/pics`／`_cache`／`_tmp` 不入包).

| 條 | 規則 | 測試 |
|---|---|---|
| R-FC-CDN-01 | 清單之 `roots` 與 `cdn.roots.mjs`(＝`cdn.mjs` 之 `PKG` 表)之鍵與含版本網址逐一相同,每個根皆在清單內;清單內 `.mjs` 之相對匯入(含 `import()`)閉包完整 | `test/unit-cdnWiring.test.mjs`(2 案) |
| R-FC-CDN-02 | 本庫之啟動出口(`launchBrowser()`、測試端直接 `wpw.launchChromium`)回傳之 browser 與其頁面皆已 `isRouted`,頁面載入之庫由本地副本供應(`served.browser` 增加);表外網址(含同庫不同版本)被中止、`close()` 拋 `E_CDN_EXTERNAL` 且 `violations` 含逐筆網址、`assertNoViolation` 失敗;使用端自設 `setBrowserTypeForTest` 之替身且直呼 `next()` 者,回傳之 browser 與其頁面亦已 `isRouted` | 同上(4 案) |
| R-FC-CDN-03 | Node 端:`cdnFetchText` 取得之內容 sha256 與清單相同;補丁之 `fetch` 對清單內網址回本地副本(`served.fetch` +1),對表外網址與回送位址(本庫 `allowLoopback: false`)拋 `E_CDN_EXTERNAL` 並記違規 | 同上(3 案) |
| R-FC-CDN-04 | 涵蓋盤點:凡會啟動瀏覽器之測試檔(相對匯入閉包含產線入口,或 `launchChromium(`／`launchChromiumPersistent(`)皆呼叫 `installCdn()`、`cdn.ensure()`、`this.timeout(cdn.hookTimeoutMs…)`、`cdn.violationMark()`、`cdn.assertNoViolation(`(剔除註解);盤點器有合成檔集自檢.**啟動後鉤子之接線**(2026-11-26 起,取代原「替身內每處 `next()` 皆自包 `cdn.routeBrowser(await next())`」):①鉤子已掛——不起 Chrome 之案:替身(不呼叫 `next`)回傳具 `routeBrowser` 介面之假 browser,啟動後 `cdn.isRouted(b)` 為真;替身回傳 `{}` 者啟動 reject `E_LAUNCH_HOOK`(鉤子確在作用且失敗語意如文件);②啟動出口 `cdn.isRouted(browser)`——見 R-FC-CDN-02 之替身直呼 `next()` 案與 `api-wpwWiring.test.mjs` 真路徑案(啟動後斷言 `isRouted(next() 之結果)` 且 `served.browser` 增加);③`installCdn()` 回傳還原函數且只裝一次:還原後啟動之 browser 不再掛路由、全域 `fetch` 還原,再呼叫 `installCdn()` 重新掛上;舊還原函數於重裝後呼叫不影響新安裝(掛接失敗之撤回由共用庫之測試涵蓋);④靜態盤點(剔除註解與字串;本檔自身不掃):接線集中於橋接檔恰一處 `cdn.install({ wpw, patchFetch: true })`,橋接檔不自行掛鉤子、不改 `fetch`、不用 `setBrowserTypeForTest`;其餘測試檔(含 `tools/`)不接線(不呼叫 `cdn.install(`、`onBrowserCreated(`、`routeBrowser(`、`patchFetch(`);盤點器有合成檔集自檢(已接線／未接／漏接 fetch／多處／橋接檔自行接線／他檔自行接線／註解與字串不算) | 同上(8 案) |
| R-FC-CDN-05 | `src` 不含 `createCdnLocal`／`w-package-tools-e2e`／`cdn.manifest`／`W_CDN`／`setBrowserTypeForTest`／`installCdn`(產品預設行為不變) | 同上(1 案) |

**原型 29 案移除後之涵蓋對照**(共用庫測試位於 `node_modules/w-package-tools-e2e/test/`,案號於案名之 `[...]`;逐一以 Grep 核對案號與案名存在):

| 原型之案 | 共用庫之案 |
|---|---|
| 快取每檔大小與 sha256 獨立重算;清單格式檢核 | CL05、CL15、CL16;CL01、CL02 |
| 頁面端:表內回本地副本、chunk 式 ESM、表外中止且 `close()` 拋錯、`newContext`、`data:` 不計 | CE01、CE02、CE03、CE04(含 CL32)、CE08(含 CL23、CL29) |
| Node 端 `fetch`:表內回本地副本、表外拋錯、非 http(s) 通過、違規標記 | CL22、CL23／CL23b、CL21 |
| 取得流程:4 行程只下載一次、殘留鎖(行程已結束／心跳逾時)回收、持鎖者持續心跳不誤判、等候逾時、兩回收者交錯、同內容只取一次、逾預算不派發、sha256 不符拒收、快取損毀只重取、離線、時限對齊 | CA01、CL06／CA02、CL07、CL08／CA03／DL07、CL09、CL10／DL06、CL11、CL12、CL13／CL14、CL15／CL16、CL19／CA04、CL04 |
| 清單之鍵＝`cdn.mjs`、ESM 閉包完整、涵蓋盤點、`src` 不含接縫 | **本庫專屬,保留**於 `unit-cdnWiring.test.mjs`(R-FC-CDN-01、04、05) |

**盤點指令**(站點全集):

```
git grep -n -E "cdnScript\(|cdnUrl\(|cdnStyle\(|cdnFetchText\(" -- "src/*/gen.mjs"   # 外部載入站點;預期 25 處(不含 import 列),鍵皆須在清單內
git grep -n "fetch(" -- src                                  # Node 端 fetch;預期僅 src/common/cdn.mjs 一處
git grep -n -E "https?://" -- src                            # 外部網址;預期除 w3.org 命名空間外僅 src/common/cdn.mjs:6 之 BASE
git grep -n --untracked "installCdn()" -- test               # 預期 snapshot.mjs、lib.mjs、wflowchart.test.mjs、api-wpwWiring.test.mjs、unit-inputGuard.test.mjs、unit-engineData.test.mjs、api-drawn.test.mjs、tools/adversarial.mjs、tools/genEngineCalls.mjs 各 1 處呼叫,unit-renderFail.test.mjs 3 處(含暫時還原後重裝)(unit-cdnWiring.test.mjs 另有多處字串與自測;tools/cdn.mjs 為定義)
git grep -n --untracked -E "launchChromium(Persistent)?\(|setBrowserTypeForTest\(" -- test src
git grep -n --untracked -E "cdn\.install\(|onBrowserCreated\(|routeBrowser\(|patchFetch\(" -- test src   # 預期除 unit-cdnWiring.test.mjs(守門與字串)外,僅 tools/cdn.mjs 之 installCdn 一處 cdn.install
node node_modules/w-package-tools-e2e/tools/genCdnManifest.mjs --roots test/tools/cdn.roots.mjs --out test/tools/cdn.manifest.json --check   # 連網;清單與線上內容一致
```

| 站點(外部載入) | 鍵 | 經由 | 判定 |
|---|---|---|---|
| `src/p1/gen.mjs` | mermaid10 | 頁面 `<script src>` | 已套(snapshot.mjs、wflowchart.test、wiring) |
| `src/p2/gen.mjs` | mermaid11-esm、layout-elk-esm(含 chunk 閉包) | 頁面 `import()` | 已套 |
| `src/p3/gen.mjs` | graphre、nomnoml | 頁面 | 已套 |
| `src/p4/gen.mjs` | cytoscape、dagre、cytoscape-dagre、cytoscape-svg | 頁面 | 已套 |
| `src/p6/gen.mjs` | g6、g-lite、g-svg | 頁面(png／svg 兩站點) | 已套 |
| `src/p7/gen.mjs` | joint、dagre | 頁面 | 已套 |
| `src/p8/gen.mjs`(頁面) | logicflow-css、logicflow、dagre | 頁面 | 已套 |
| `src/p8/gen.mjs`(`genSvg`) | logicflow-css | **Node 端 `fetch`** | 已套(R-FC-CDN-03) |
| `src/p9/gen.mjs` | xyflow-css、react、react-dom、xyflow、dagrejs-dagre | 頁面 | 已套 |
| `src/p10/gen.mjs` | elkjs | 頁面(`test/lib.mjs` 之舞台頁亦同) | 已套(p10.test.mjs、lib.mjs) |
| p5(D2/WASM) | — | 無瀏覽器、無 CDN | 不適用 |

**修前紅／修後綠**(2026-11-24 原型輪;2026-11-25 改用共用函式後同結論):斷網情境＝以預載腳本使全域 `fetch` 拒絕 http(s)、並對 `wpw.launchChromium` 回傳之 browser 之 context 掛 `route('**/*')` 一律中止外部請求.①修前(HEAD 之測試未動):`npm test` 62 passing、**311 failing**(15 分 44 秒;`ELK is not defined`、`dagre is not defined`、`Failed to fetch dynamically imported module`…);②修後:斷網強化版(`W_CDN_OFFLINE=1`〔原型輪為 `W_FC_CDN_OFFLINE`〕、全域 `fetch` 對非回送位址拒絕、Chromium 加 `--host-resolver-rules=MAP * ~NOTFOUND` 使任何主機名稱皆無法解析)全套全綠、預載腳本攔截紀錄 0 筆;③清空快取後 `npm test`(平行)全綠,`downloads.jsonl` 125 列、125 種內容各 1 列、1 個行程(發布包解開之目錄配置之冷快取全套亦同);④暖快取全套連跑皆綠.改用共用函式後最終數字見 `sgud/state/state_rounds_202612.md`.預載腳本為一次性暫存檔(未入庫);要重做斷網驗收時,以 `NODE_OPTIONS=--import=<預載腳本>` 掛於 mocha 主行程與各 worker.

**變異驗證(2026-11-26,啟動後鉤子接線;就地改檔、跑後以存檔副本還原並逐檔 `cmp` 驗證相同)**:10 類皆轉紅、0 存活——①舊接線(橋接檔仍以 `setBrowserTypeForTest` 替身自包、不掛鉤子;即修前紅,新測試 6 紅;以下①~⑧之紅燈數皆為補⑨⑩案前之實測)②橋接檔不掛鉤子(`restoreHook = () => {}`;8 紅,含 R-FC-CDN-02 三處啟動出口、替身直呼 `next()`、鉤子已掛、失敗語意、還原;另以「啟動加死 proxy」版之 `api-wpwWiring` 真路徑案證明該案獨自轉紅〔頁面載不到繪圖庫:`ELK is not defined`〕,正確橋接檔下同版為綠,過程不連真來源)③鉤子不對 target 呼叫 `cdn.routeBrowser`(`(t) => {}`;7 紅,含靜態盤點之 `bridgeRoutes`)④還原函數不撤鉤子(1 紅:還原後假物件仍使啟動 reject `E_LAUNCH_HOOK`)⑤還原函數不還原 `fetch`(1 紅)⑥`installCdn()` 非冪等、重複呼叫不回傳同一還原函數(1 紅)⑦測試檔於替身內自包 `cdn.routeBrowser(await next())`(靜態盤點 1 紅;行為案仍綠,因 `routeBrowser` 對同一 browser 冪等,故此類只有靜態盤點抓得到)⑧他測試檔自行註冊 `onBrowserCreated`(靜態盤點 1 紅)⑨還原函數之身分守衛移除(舊還原函數於重裝後使旗標歸零;1 紅)⑩`patchFetch` 失敗時不撤回已掛之鉤子(1 紅:殘留鉤子使假物件啟動 reject).⑨⑩為獨立複審指出「兩者原無測試」後補案.**以改前之測試檔(unit-cdnWiring、api-wpwWiring)對新橋接檔重跑**:僅舊靜態守門(寫死「橋接檔含 `setBrowserTypeForTest`」)1 紅,其餘 31 案綠;再對新橋接檔套用變異④⑤⑥組合,仍為同一 31 綠 1 紅——改前之測試抓不到還原／冪等之缺陷,新案補到洞.注意:挑案之 `--grep` 須涵蓋「對照表以外之外部網址」案(其於未路由時會讓頁面直連真來源),本輪一次疏漏見經驗.
**變異驗證(2026-11-25,舊接線,已過時;該些接線改為啟動後鉤子)**(鏡像根 `./tmp`,不動 repo;基準 12 案全綠;錨點不存在或不唯一即報失敗):19 項接線變異全轉紅、0 存活——`snapshot.mjs`／`lib.mjs`／`wflowchart.test.mjs`／`api-wpwWiring.test.mjs` 未呼叫 `installCdn()`、wiring 走真路徑之 `next()` 未包裝、wiring 另有一處未包裝之 `next()`、橋接檔之 `launch` 替身未呼叫 `routeBrowser`／回傳未包裝之 browser、橋接檔未呼叫 `cdn.patchFetch()`、橋接檔未設 `allowLoopback: false`、`cdn.mjs` 版本與清單不一致、`cdn.roots.mjs` 之網址與 `cdn.mjs` 不同、清單少一個 chunk 檔、清單 sha256 被改、`src` 含接縫字樣、`snapshot.mjs` 之 `after` 不檢查違規／取得點未掛 `cdn.hookTimeoutMs`／未取 `violationMark`、`p10.test.mjs` 之 `before` 不呼叫 `cdn.ensure()`.共用庫本身之機制(鎖、取得、路由、補丁)之變異由該庫之測試與變異(119 項)涵蓋.變異腳本為一次性暫存檔(未入庫);要重做時於 `./tmp` 建鏡像根(複製 `test/` 與 `src/`)逐項改鏡像檔再跑 `unit-cdnWiring.test.mjs`.

**修改 `src/common/cdn.mjs`(增刪庫或改版本)之處置**:① 執行上列 `genCdnManifest.mjs`(連網;不加 `--check`)重產清單並入版控,審視差異;② 跑 `test/unit-cdnWiring.test.mjs`(R-FC-CDN-01 轉綠);③ 渲染結果改變者依規則 1 之程序處理標準圖;④ 舊快取檔不會被清(內容定址,無害),要釋放空間時直接刪除 `test/_cache`.

**已知限制**(共用庫 README §2.13〈限制〉):路由只攔 Playwright 看得到之網路請求;SharedWorker 之請求、任何 Worker 內之 WebSocket、`context.request`(`APIRequestContext`)無 route 亦無事件(本套件之頁面皆不用);Node 端只覆寫全域 `fetch`.清單之 sha256 於首次取得時釘選,信任錨為首次產生清單當下之 jsDelivr 內容.`test/snapshot.mjs` 對 p5(無瀏覽器)亦 `cdn.ensure()`,離線且快取缺檔時 p5 亦失敗(輕微).

## 規則 4:p10 含環圖之根層斷環依數據之節點順序(2026-12-08,使用端回報,Gitea semi/opensrcOper #321)

**背景**:p10 對含環之圖於根層設 `elk.layered.cycleBreaking.strategy=MODEL_ORDER`(位置提示 `elk.position` 在含環時根層不加).該策略以「子項交給 ELK 之順序」判定回邊,而 `build()` 先放全部群組、再放葉節點,與數據序不一致:數據序在群組之前之葉節點指向群組成員之邊被反轉(畫成逆流向).

**ELK 之依據**(elkjs 0.11.1 之 `elk.bundled.js`;GWT 混淆後之函式名,換版即變):`ElkGraphImporter.importHierarchicalGraph`(`K$b`)依 children 陣列順序給 `MODEL_ORDER` 序號,且只給「父圖設有 model order 類選項」(`M$b` 判定)者之直接子項;`ModelOrderCycleBreaker.process`(`cCc`)把「目標序小於來源序」之邊一律反轉(不論是否在環上).

| 條 | 規則 | 測試(`test/unit-p10CycleOrder.test.mjs`) |
|---|---|---|
| R-FC-P10-ORDER-01 | 含環(`hasCycle`)時,根層交給 ELK 之 children 依數據序 `mi` 混排(容器以其群組節點在 `nodes` 之位置) | TB、LR 各一案;環只在容器內一案;群組節點宣告在成員之後一案;根層子項順序一案;公開入口 SVG 一案 |
| R-FC-P10-ORDER-02 | 不含環之圖不重排(各層維持群組在前、葉節點在後),ELK 輸入逐字不變 | 不含環之子項順序一案;`test/p10.test.mjs` 之 SVG 逐字快照 |
| R-FC-P10-ORDER-03 | 巢狀容器不重排(含環亦然):其子項拿不到 model order,重排只改 ELK 預設斷環之平手處理與 SVG 繪製順序;不得於巢狀容器另設 `MODEL_ORDER`(elkjs 0.11.1 拋 `TypeError`) | 根層子項順序一案(斷言巢狀容器順序不變) |
| R-FC-P10-ORDER-04 | 邊之放入順序不處理:斷環只比節點序,邊序不參與 | —(依上列函式;對調邊序之版面相同) |

**盤點指令**:

```
git grep -n -E "cycleBreaking|MODEL_ORDER'|considerModelOrder|forceNodeModelOrder" -- "src/*.mjs"
git grep -n -E "children\.(push|sort)\(" -- src/p10/gen.mjs        # 子項之放入與重排站點
git grep -n -i -E "elkjs|layout-elk" -- "src/*.mjs"                 # 使用 ELK 之產線;預期只有 p2、p10(另命中 common/cdn.mjs 之版本表)
```

| 站點 | 判定 |
|---|---|
| `src/p10/gen.mjs` `build()` 根層(`!parentId && hasCycle`) | 已套 |
| `src/p10/gen.mjs` `build()` 巢狀層 | 刻意不套(R-FC-P10-ORDER-03) |
| `src/p10/gen.mjs` `build()` 邊之放入 | 刻意不套(R-FC-P10-ORDER-04) |
| `src/p2`(mermaid 11 + layout-elk) | 不適用:未設斷環策略(`config.elk.cycleBreakingStrategy` 無值,ELK 預設 GREEDY);節點與子群組由 mermaid 依數據序建立 |
| `src/p1`、`p3`~`p9` | 不適用:非 ELK(dagre／graphre／D2 dagre／antv-dagre) |

**已知限制**(改前即有或屬設計取捨,本規則不處理):
- 容器之序＝其群組節點在 `nodes` 之位置;群組節點宣告在某個「指向其成員之節點」之前後,決定該邊是正向邊或回邊.群組節點排在整個陣列末尾者,指向其成員之邊皆被視為回邊.
- 巢狀容器內部之環由 ELK 預設策略斷,不依數據序.
- `hasCycle` 依邊之端點 id 判定;只在「葉節點提升到容器」後才成環之圖不算含環,走原路徑.

**變異驗證**(2026-12-08):改動行位於 `PAGE_HTML` template literal 內,機械變異產生 0 項,改以 `mutcheck --custom` 手列 12 項(拿掉排序、條件之 5 種改法、比較反向、改依 id 排、數據序表漏群組／漏葉節點／一律 0、容器之序改取群組節點與直接成員之最小序),對 `unit-p10CycleOrder.test.mjs` + `p10.test.mjs` 全數擊殺.

## 規則 5:輸入只在入口檢查與正規化(2026-12-22,fc1033)

**規則**:`src/common/normalize.mjs` 之 `normalizeInput(inp, mode)` 為唯一之輸入檢查與正規化處,`src/WFlowchart.mjs` 於 `await LOADERS[m]()` 之前呼叫一次;各產線(`gen.mjs`、`page9.html`)只收其輸出,不得自行補預設或判斷缺漏,只做該引擎之轉換.新增輸入欄位者在此檔加檢查,並補 `test/unit-inputGuard.test.mjs` 之無效輸入表與 README〈Input data〉.

| 條 | 規則 | 測試 |
|---|---|---|
| R-FC-INPUT-01 | 失敗訊息一律 `invalid <欄位路徑>: <固定英文>`,不含給入之值(可含陣列索引);失敗時不啟動瀏覽器、不載入引擎 | `unit-inputGuard.test.mjs`(無效輸入表,假瀏覽器計啟動次數 0) |
| R-FC-INPUT-02 | `id`／`from`／`to`／`group`:非空字串或有限數,轉字串;`id` 不得重複;端點須為節點 id;`group` 須為群組節點(`cls` 結尾 G／G2)之 id;群組包含不得成環 | 同上;`api-adv-p*.test.mjs` 之成環案(10 產線各 2 案) |
| R-FC-INPUT-03 | `label`／`title`／`items[j]`:字串或有限數;`label` 給了即以其為準(各產線同,含並給 `title`、`items` 時);未給者取衍生值 `標題 (項1/項2)`,無標題者只列項目 `項1/項2`,三者皆無為空字串 | `unit-inputGuard.test.mjs`、`unit-engineData.test.mjs`(`deriveLabel`、p10 標題列)、`api-drawn.test.mjs`(p10 標題列之量測與文字) |
| R-FC-INPUT-04 | 回傳新物件,不改動呼叫端物件 | 同上 |
| R-FC-INPUT-05 | `cls` 以 `Object.hasOwn` 查色票;不在色票者改固定類別名 `clsOther`(保留 G／G2 字尾),使用端字串不進入引擎語法 | 同上;`api-adv-p*.test.mjs` 之 cls 位置 |
| R-FC-INPUT-06 | `dir`:`TB`、`LR` 各產線;`BT`、`RL` 為 `MODES_ALL_DIR`(p3、p10 以外之八條產線,與各引擎實際能畫者一致);其他值 `TB` | `unit-inputGuard.test.mjs`、`unit-engineData.test.mjs`(交給引擎之方向)、`api-drawn.test.mjs`(實際畫出之方向) |
| R-FC-INPUT-07 | `opt.mode`、`opt.output` 以 wsemi `getOptReader` 之 `rd.enum` 讀(跨套件規格〈輸入參數之檢測機制〉S3、K3):不在列舉內者取預設,`opt.debug` 時警告;只有兩個有效值不能並用(p9 與 svg)才 reject | `unit-inputGuard.test.mjs` |
| R-FC-WAIT-01 | `page.waitForFunction` 之逾時寫在第三個引數(第二個是傳入頁面之資料):`waitForFunction(fn, null, { timeout })` | `unit-engineData.test.mjs`(各產線實際交給頁面之逾時) |

**盤點指令**(站點全集):

```
git grep -n --untracked "normalizeInput(" -- src                                  # 預期 2:normalize.mjs 定義、WFlowchart.mjs 呼叫
git grep -n --untracked -E "\.(cls|dir|label|items|title)\s*(\|\||\?\?)" -- "src/p*"   # 預期 2:p10 之 headOf(標題列之文字;量測與繪出同取此值)、p4 之 ed.label || undefined(引擎格式),皆非補缺漏
git grep -n --untracked -E "isearr|isarr1|iseobj" -- src                               # 判輸入是否有內容;預期只有 normalize.mjs.陣列是否有元素用 isarr1:isearr 對 [{}]、[null]、[''] 皆回 false,逐項錯誤會變成「非空陣列」之訊息
```

## 規則 6:以識別字為鍵之查表一律 `Map`(2026-12-22,fc1033)

**規則**:以節點 id、群組 id、引擎識別字、使用端字串為鍵者,Node 端與頁內程式(含 `page9.html`)一律用 `Map`／`Set`;`opt.mode` 以 `rd.enum` 比對、色票以 `Object.hasOwn` 查.

| 條 | 規則 | 測試 |
|---|---|---|
| R-FC-ID-01 | 本套件自寫之查表不得以一般物件存 id | `api-adv-p*.test.mjs` 之識別字案(29 值 × 節點／群組／cls／clsG) |
| R-FC-ID-02 | 引擎內部以一般物件存 id 者(cytoscape、G6、JointJS、LogicFlow、dagre／graphlib)交給引擎前經 `safeIds(data)`:只有撞到 `Object.prototype` 成員或 `length` 之 id 改別名,無此類 id 時原物件原樣傳回(產出不變) | 同上 |
| R-FC-ID-03 | 以識別字組引擎語法者(mermaid p1／p2、D2 p5)一律經 `src/common/qid.mjs` 之 `createQid()`(唯一一份) | 同上(只差標點而同名之兩 id) |

**盤點指令**:

```
git grep -n --untracked "safeIds(" -- src                                              # 預期 6:定義＋p4、p6、p7、p8、p9
git grep -n --untracked "createQid()" -- src                                           # 預期 4:定義＋p1、p2、p5
git grep -n --untracked -E "\[[A-Za-z]+\.(id|parent|group|source|target)\]" -- "src/*.mjs" "src/*.html"   # 預期 0
```

## 規則 7:嵌入頁面之資料一律經 `toScript`(2026-12-22,fc1033)

**規則**:傳入頁內之資料優先以 `page.evaluate` 之引數傳;寫進 inline `<script>` 本體之插值一律為整個 `toScript(...)` 呼叫(`src/common/toScript.mjs`,唯一一份:`JSON.stringify` 後把 `<`、U+2028、U+2029 改 `\u` 跳脫);不得以字串串接組 script、不得用 `addScriptTag`／`addInitScript`.HTML 屬性上之 CDN 網址(`<script src="…">`)不在此限.

**測試**:`test/unit-inlineScript.test.mjs`(掃描器先以正反例自測,再掃全 `src/`;站點全集為有 inline script 本體之 9 檔:`p1`、`p2`、`p3`、`p4`、`p6`、`p7`、`p8`、`p10` 之 `gen.mjs` 與 `p9/page9.html`,新增站點須改測試之清單).

**盤點指令**:

```
git grep -n -E "toScript\(" -- src                                    # 插值站點
git grep -n -E "JSON\.stringify\(" -- "src/*.mjs" "src/*.html"          # 逐一確認非用於組 inline script
```

## 規則 8:標籤一律照字面顯示(2026-12-22,fc1033)

**規則**:任何標籤(節點、菱形、群組、邊、`title`、`items`)之畫面文字等於輸入(換行與空白之既有處理除外),不被當成標記或引擎語法,不執行.各引擎各寫自己之跳脫,新增標籤輸出站點須經下表之跳脫.

| 產線 | 引擎如何解讀文字 | 處置 |
|---|---|---|
| p1、p2 | mermaid 語法(引號、實體碼 `#35;`、HTML) | `src/common/mermaidText.mjs`(`" # & < >` 與反引號改 mermaid 實體寫法;空字串改單一空白);節點、菱形、`subgraph` 標題、邊標籤皆加引號;p1 換行為 `<br/>`;`genSvg` 把 `<br>` 補成合法 XML `<br/>` |
| p3 | nomnoml 語法(`[ ] | ; \`、開頭 `<`) | 含語法字元之列以私用區佔位字代入 DSL,渲染與量測時換回原文(`literals` 表;`renderSvg` 須給 `document` 才以畫布量字,否則框寬依佔位字而算錯,`api-drawn.test.mjs` 之框寬案);空白標籤各給唯一佔位;節點以標籤之首個非空行為識別子,該行與前面之節點相同者改以唯一佔位字代入,每個節點各畫一框(`api-drawn.test.mjs`) |
| p4 | cytoscape 畫布文字,不解讀 | 免跳脫;空白標籤之節點另給固定尺寸(類別 `blankNode`) |
| p5 | D2 雙引號字串 | `gen.mjs` 之 `esc`(`\ " $` 前加 `\`,換行寫 `\n`) |
| p6 | G6 畫布文字,不解讀;`@antv/g-svg` 輸出 `\|` 有誤 | `genSvg` 以佔位字保留 `\|`(`holdPipe`);佔位字由 `common/freeChar.mjs` 取該圖之 id 與標籤皆未用到之私用區字元,不得寫死(寫死者會把使用端之同一字元換掉) |
| p7、p8、p9 | SVG `<text>`／React 文字節點,不解讀 | 免跳脫;p7、p8 自行斷行者以字素(`Intl.Segmenter`)為單位,不拆開由多個碼位組成之字(R-FC-DRAW-04) |
| p10 | 自寫 SVG,`foreignObject` 內為 HTML | `gen.mjs` 之 `esc`(頁內唯一一份,`& < >`)套於所有文字 |

**測試**:`api-adv-p*.test.mjs` 之標籤案(30 標籤 × 6 位置:SVG／DOM 文字等於輸入、無 `img`／`script`、頁內旗標未設、XML 合法、無多出文字).

**已知限制**(上游):p1、p2 之標籤含 mermaid 內部之實體佔位寫法 `ﬂ°`、`¶ß` 者會被 mermaid 還原成別的字元(如 `¶ß` 顯示為 `;`);mermaid 對最終 SVG 整串還原,輸入端無法避開.其餘產線照字面顯示.

**盤點指令**:

```
git grep -n -E "mermaidText\(|esc\(|holdPipe\(|token\(" -- "src/*.mjs"
git grep -n -E "innerHTML|textContent" -- "src/*.mjs" "src/*.html"      # 寫入端逐一確認文字已跳脫或以 textContent 寫入
```

## 規則 9:改動範圍 → 測試檔

改碼中途先跑下表所列,交付前跑全套 `npm test`;不確定屬哪一列者跑全套.

**改 `src/` 任一檔皆先跑 `unit-engineData`**(假瀏覽器,約 4 秒,不需引擎檔):①`src/common` 之行為(輸出逐欄比對);②十條產線交給引擎之資料(頁面引數、頁面 HTML、D2 原始碼、輸出結果)逐字等於 `test/golden/engineCalls.json`(夾具 `test/tools/engineFixtures.mjs`,44 組).有意改變交給引擎之資料時,以 `node test/tools/genEngineCalls.mjs` 重產 golden,差異逐列核對後列入該輪報告;不得為轉綠而重產.

| 改動範圍 | 測試檔 |
|---|---|
| `src/common/normalize.mjs`、`derive.mjs`、`palette.mjs`、`src/WFlowchart.mjs` | `unit-inputGuard`、`wflowchart`、`p1`～`p10`、`api-adv-p1`～`p10` |
| `src/pN/` 內檔 | `pN`、`api-adv-pN`、`unit-inlineScript`、`unit-renderFail`(p10 另加 `unit-p10CycleOrder`) |
| `src/common/mermaidText.mjs` | p1、p2 之列 |
| `src/common/qid.mjs` | p1、p2、p5 之列 |
| `src/common/safeIds.mjs` | p4、p6～p9 之列 |
| `src/common/toScript.mjs` | `unit-inlineScript`、p1～p4、p6～p8、p10 之列 |
| `src/common/containers.mjs` | p2、p6、p10 之列、`api-drawn` |
| `src/common/freeChar.mjs` | p6 之列 |
| `src/common/standaloneSvg.mjs` | p3、p7、p8、p10 之列、`api-drawn`、`wflowchart` |
| 圖面之內容(空群組、配色、標籤位置、斷行、SVG 之字型與命名空間) | `api-drawn` |
| `src/common/launchBrowser.mjs` | `api-wpwWiring`、`unit-wpwOnly`、全部產線 |
| `src/common/drawPage.mjs` | `unit-renderFail`、`api-wpwWiring`、全部產線(p5 除外) |
| `src/common/cdn.mjs`、`test/tools/cdn*` | `unit-cdnWiring`、`unit-renderFail`、全部產線 |

## 規則 10:產圖失敗之訊息帶出原因與網址(2026-12-24)

**規則**:瀏覽器產線一律經 `src/common/drawPage.mjs` 之 `drawPage(browser, { label, html, fn, ready, timeout, pageOpt }, draw)` 開頁、載入、等候就緒與繪圖,不自行 `newPage`、`setContent` 或收集頁面錯誤;`draw(page)` 失敗時只拋出原因(`throw new Error(res.err)`),前綴與附註由 `drawPage` 加上.載入失敗之寫法由 `src/common/cdn.mjs` 之 `cdnFailText` 統一.

| 條 | 規則 | 測試(`unit-renderFail.test.mjs`) |
|---|---|---|
| R-FC-FAIL-01 | CDN 連線失敗、HTTP 錯誤狀態、回網頁而非腳本或逾時,訊息為 `<產線> render failed: <原因> \| CDN load failed: <網址> (<timed out／net 錯誤碼／HTTP 狀態／content type text/html>)`,被轉址者列轉址前之網址,不得只有 `… is not a function` | 九條產線 17 個產圖路徑各「連線失敗」「懸置」兩案 |
| R-FC-FAIL-02 | 頁內繪圖或擷取失敗時,訊息為引擎之原因;頁面之 `pageerror` 與 `console.error` 併於其後 | 同上 17 個路徑,另 p6 之擷取 2 案 |
| R-FC-FAIL-03 | 各筆只取第一行(其後為堆疊或輸入片段)並限長度,載入失敗與頁面錯誤各先去重再取前 3 筆,造成逾時者先列;不附原錯誤;只列本表 CDN 之網址;開頁失敗(`newPage`)同一寫法 | `drawPage` 各案 |
| R-FC-FAIL-04 | 成功時不輸出、結果不變:頁面錯誤或非必要資源載入失敗而仍畫得出者照常成功;結束時(成功與失敗)清除尚未完成之請求之計時器 | 同上;交給引擎之資料另由 `unit-engineData.test.mjs` 核對 |
| R-FC-FAIL-05 | Node 端 `cdnFetchText` 以 30 秒為限(含收完內容),型別為 `text/html` 者視為失敗(判定與頁面端同用 `isHtmlType`),失敗不留快取 | 本機伺服器 5 案 |
| R-FC-FAIL-06 | 整張圖(自開頁至擷取完成)以 `DRAW_LIMIT`(10 分鐘)為限,任一步懸置(含頁內程式不返回、`document.fonts.ready` 未完成)皆於該時限內以同一寫法拋錯而使呼叫端得以關閉瀏覽器;結束時清除計時器.各產線用預設值,`limit` 只供測試給短值.調低前先以大圖(3,000 節點)量各產線之耗時,不可使原本畫得出者失敗 | 各步懸置、預設值與清除計時器 2 案;`api-drawn.test.mjs` 真瀏覽器 1 案 |

等候上限:載入頁面為 Playwright 預設之 30 秒;就緒與單一 CDN 請求同一數值(下表).單一請求之上限涵蓋繪圖中才由 `import()` 載入之模組(p2),該段沒有其他上限.

| 站點 | 繪圖函式 `fn` | 就緒條件 `ready` | 上限(毫秒) | 判定 |
|---|---|---|---|---|
| `src/p1/gen.mjs` | `renderFig` | 無(`load` 後即可用) | 30000 | 已套 |
| `src/p2/gen.mjs` | `renderFig` | `__ready` 或 `__setupErr` | 90000 | 已套 |
| `src/p3/gen.mjs` | `renderAndDetect` | `__ready` | 60000 | 已套 |
| `src/p4/gen.mjs` | `renderFig` | `__ready` | 60000 | 已套 |
| `src/p6/gen.mjs`(png) | `renderFig` | `__ready` | 60000 | 已套 |
| `src/p6/gen.mjs`(svg) | `renderFigSvg` | `__readySvg` | 60000 | 已套 |
| `src/p7/gen.mjs` | `renderFig` | `__ready` | 60000 | 已套 |
| `src/p8/gen.mjs` | `renderFig` | `__ready` | 30000 | 已套 |
| `src/p9/gen.mjs` | `renderFig` | 標題為 `READY` 或 `FAIL` | 60000 | 已套 |
| `src/p10/gen.mjs` | `renderFig` | `__ready` | 60000 | 已套 |

p5 不用瀏覽器,不適用:失敗時為引擎之原錯誤(README 已載明).

**盤點指令**(站點全集):

```
git grep -n --untracked "await drawPage(" -- src                                  # 預期 10 處,與上表一致
git grep -n --untracked -E "\.newPage\(|\.setContent\(|page\.on\(" -- "src/*.mjs"    # 預期僅 src/common/drawPage.mjs
```

## 規則 11:同一輸入於各產線畫出同一內容(2026-12-29,fc1799)

**規則**:引擎各異,但使用端給之節點、群組、邊、文字與配色須在每條產線都看得到;引擎之特例由該產線轉換,不留給使用端避開.圖面內容以實際產出之 PNG 像素或 SVG 量測斷言,不只看「沒有失敗」.

| 條 | 規則 | 測試(`api-drawn.test.mjs`) |
|---|---|---|
| R-FC-DRAW-01 | 沒有成員之群組畫成一個群組配色之框,標題橫排,邊接到該框;可作邊之端點、自我迴圈、別的群組之成員.引擎之容器以「有成員」判定(`src/common/containers.mjs` 之 `containerIds`),不以 `cls` 結尾判定:空容器在多個引擎沒有寬高或不能當端點 | 十條產線各 1 案;`api-adv-p*` 之結構案 3 種;`unit-engineData`(`containerIds`、p6 端點改接) |
| R-FC-DRAW-02 | 不在色票之 `cls` 以 `colorOf` 之預設配色畫,不落入引擎自己之預設色 | p3 1 案;`unit-engineData`(p3 之樣式指令) |
| R-FC-DRAW-03 | 依 `dir` 分支之版面算法須四個方向都對:`BT` 同 `TB`、`RL` 同 `LR` 之軸向.標籤落在該邊之線段上 | p8 四方向各 1 案與同軸兩方向之圖幅 1 案;`unit-engineData`(p2 子群組方向四方向) |
| R-FC-DRAW-04 | 自行斷行者以字素為單位 | p7、p8 各 1 案 |
| R-FC-DRAW-05 | 回傳之 SVG 單獨開啟時,文字與字型同頁面:`foreignObject` 內之 HTML 帶 XHTML 命名空間(`withHtmlNs`),字型宣告在圖檔內而非只在頁面樣式(`withRootFont`,寫在根元素,不改各文字自己之宣告) | 九條可出 SVG 之產線各 1 案;`unit-engineData`(p1、p2、p3、p7、p8、p10 之輸出字串各 1 案) |

| 產線 | 沒有成員之群組 | 依 `dir` 之分支 | SVG 之字型與命名空間 |
|---|---|---|---|
| p1 | 引擎可畫(mermaid 10 把空的 `subgraph` 畫成一個框) | 無 | 引擎自帶 |
| p2 | 以一般節點輸出 | `innerDir`:已套四方向 | 引擎自帶 |
| p3 | 群組本就畫成一般節點 | 只有 `TB`、`LR`(R-FC-INPUT-06) | `withRootFont` |
| p4、p5 | 引擎可畫 | 無 | p4 於根元素內加樣式;p5 由 `injectFont` 改寫 |
| p6 | 以節點輸出 | 無 | 各文字自帶 |
| p7 | 內容區寬度下限 `MINW` | 無 | `withHtmlNs` |
| p8 | 引擎可畫(無成員者本就當節點) | `isHorizontal`:間距與標籤位置皆已套 | `withHtmlNs` |
| p9 | 以節點放置(頁內 `grpIds` 取有成員者) | 連接點依相對位置決定 | 不支援 SVG |
| p10 | 以節點輸出 | 只有 `TB`、`LR` | `withRootFont` |

**盤點指令**:

```
git grep -n --untracked -E "isGroupCls\(|containerIds\(" -- "src/*.mjs"             # 判群組之站點:改變引擎容器與否者須用 containerIds;isGroupCls 只剩輸入檢查、p1、p5 與線寬
git grep -n --untracked -E "(dir|rankDir) === '" -- "src/*.mjs" "src/*.html"          # 依方向分支之站點;只比一個方向者須確認其餘方向之結果(page9.html 之 layoutDagre 不會走到:translate 之 layout 固定為 dagrec)
git grep -n --untracked -E "Intl\.Segmenter|Array\.from\(label" -- "src/*.mjs"        # 自行斷行之站點;預期 p7、p8 各一處 Intl.Segmenter
git grep -n --untracked -E "withRootFont\(|withHtmlNs\(" -- "src/p*"                 # 預期 p3、p7、p8、p10 各 1 處
```
