# 狀態(現況)

本檔記當前已開發功能之最新狀態:各功能做到哪裡、對應之規則帳本條目與測試檔、已知缺口與待辦、最近一次驗證或發布之版本.只記現況,不寫過程(過程寫入`sgud/exp/experience.md`).規則帳本為藍圖(`sgud/rule/rulebook.md`),兩者比對即知尚未做到者.

## 最近一次驗證(2027-01-02,fd914:p5 換 D2 引擎、邊標籤落在線上、關閉瀏覽器之保護)

- 對象為晚於套件版號 1.0.114 之改動(`dist/` 為 1.0.114 之產物):p5 引擎改用 `@d2lang/d2` 0.5.0 並有 10 分鐘上限、p5 與 p8 之邊標籤移到所屬之線上、十個使用處之瀏覽器關閉不影響產圖結果;行為改變見 README〈After 1.0.114〉.
- 全套 `npm test`(wsemi 1.9.138):1,562 passing、0 failing、1 pending(p1 群組之自我迴圈,引擎限制).標準圖已更換:p5 全部 31 張(引擎不同)、p8 15 張(只有標籤移動).
- 其餘八條產線與 p8 另 16 張之標準圖 0 改動.
- `test/golden/engineCalls.json` 只有 p5 兩組改變:「p5 special svg」多兩個節點之 `width`;「p5 rich svg」「p5 special svg」之邊改為倒序宣告(各區塊之內容相同).其餘逐字相同.
- 十條產線同一套規則(規則帳本規則 5～8、10、11);改動範圍 → 測試檔見規則 9.歷輪紀錄見 `state_rounds_202612.md`.

## 功能與狀態

| 功能 | 狀態 | 規則帳本 | 測試 |
|---|---|---|---|
| 以資料自動佈局並繪製流程圖(`src/WFlowchart.mjs`,p1~p10 十條產線) | 可用 | — | `test/wflowchart.test.mjs`、`test/p1~p9.test.mjs`、`test/p10.test.mjs` |
| 輸入於入口一次檢查與正規化(`src/common/normalize.mjs`;固定英文訊息,瀏覽器未啟動即拋) | 已完成 | 規則 5(R-FC-INPUT-01~08) | `test/unit-inputGuard.test.mjs`、`test/api-adv-p1~p10.test.mjs` |
| 以節點／群組／引擎識別字為鍵一律 `Map`(頁內程式同) | 已完成 | 規則 6(R-FC-ID-01~03) | `test/api-adv-p*.test.mjs` |
| 嵌入頁面之資料經共用函式(`src/common/toScript.mjs`;原始碼掃描守門) | 已完成 | 規則 7 | `test/unit-inlineScript.test.mjs` |
| 標籤各引擎各自跳脫、一律照字面顯示 | 已完成;p1、p2 對 mermaid 內部佔位寫法有上游限制(規則 8〈已知限制〉) | 規則 8 | `test/api-adv-p1~p10.test.mjs`(每格:30 標籤 × 6 位置) |
| 產圖失敗之訊息帶出原因與 CDN 網址(`src/common/drawPage.mjs`,九條瀏覽器產線共用;CDN 請求、`cdnFetchText` 與整張圖皆有時限) | 已完成 | 規則 10(R-FC-FAIL-01~06) | `test/unit-renderFail.test.mjs`、`test/api-drawn.test.mjs` |
| 關閉瀏覽器之成敗不改變產圖結果,且有時限(`src/common/launchBrowser.mjs` 之 `closeBrowser`,10 站點) | 已完成 | 規則 10(R-FC-FAIL-07) | `test/api-closeBrowser.test.mjs` |
| 各產線畫出同一內容(沒有成員之群組、色票外配色、四方向之標籤位置與子群組方向、以群組為端點之邊、斷行、SVG 單獨開啟) | 已完成;p3、p4 對以群組為端點之邊見已知缺口 | 規則 11(R-FC-DRAW-01~06) | `test/api-drawn.test.mjs`、`test/api-edgeLabel.test.mjs`(p5、p8 之邊標籤)、`test/unit-engineData.test.mjs`、`test/api-adv-p*.test.mjs` |
| p5 之引擎 `@d2lang/d2`(0.5)與其輸出之後處理(工作執行緒之結束與 10 分鐘時限、字型、框寬、邊標籤、節點次序) | 已完成 | 規則 12(R-FC-P5-01~04) | `test/api-p5Engine.test.mjs`、`test/api-edgeLabel.test.mjs`、`test/unit-engineData.test.mjs` |
| p1~p9 渲染回歸(PNG 快照基準) | 已涵蓋 16 合成案 + 12 範例圖,基準為 `test/pics/<mode>/<案>.png` | 規則 1 | `test/snapshot.mjs`(共用層)經各 `pN.test.mjs` 調用 |
| p10 渲染回歸(結構不變量 + SVG 逐字 + PNG 快照) | 已涵蓋合成案、菱形、方位、真圖,另含菱形 13 種進出組合單元驗證 | 規則 1 | `test/p10.test.mjs` |
| p10 含環圖之回邊依數據之節點順序(根層) | 已完成;巢狀容器內部之環不依數據序(見已知缺口) | 規則 4(R-FC-P10-ORDER-01~04) | `test/unit-p10CycleOrder.test.mjs` |
| 影像比對度量(pixelmatch 8) | 已套用於兩處呼叫點,守門為 p1~p10 渲染回歸之比對本身 | 規則 1 | `test/p10.test.mjs`、`test/snapshot.mjs` |
| 渲染瀏覽器(經 w-playwright;實裝版號之讀法見規則 1) | p1~p10 標準圖於 playwright-core 1.66.1、Chromium headless shell 161.0.8219.4(修訂號 1260)全數通過(2026-12-29);換版處置程序見規則 1(換版即升 w-playwright) | 規則 1 | 同上 |
| 瀏覽器啟動經 w-playwright(單一啟動點 `src/common/launchBrowser.mjs`,10 站點) | 已完成;接線測試 20 案＋盤點 4 案;逐站點變異 11 次皆轉紅;`src/test/toolg` 直接匯入 playwright 0 處 | 規則 2(R-FC-WPW-01~04) | `test/api-wpwWiring.test.mjs`、`test/unit-wpwOnly.test.mjs` |
| 測試不連 CDN(共用函式 `createCdnLocal` 之接線:啟動後鉤子路由、Node 端 fetch 補丁、清單、離線) | 已完成;接線測試 18 案;鉤子接線 10 類變異全轉紅;斷網情境、冷快取、發布包配置全套皆綠 | 規則 3(R-FC-CDN-01~05) | `test/unit-cdnWiring.test.mjs`(橋接檔 `test/tools/cdn.mjs`);各 pN 測試經 `snapshot.mjs`／`lib.mjs` 接線 |

## 已知缺口與待辦

- **p1 群組之自我迴圈**:mermaid 10.9.6 之 dagre 佈局無法畫(引擎限制),對抗案例列 pending.
- **p5 字型覆寫對 `font-family="…"` 屬性之處理**:替換值含雙引號,D2 若改以屬性宣告字型會產生不合法 XML;`@d2lang/d2` 0.5.0 之輸出只用 CSS 宣告(31 張標準圖之 SVG 內屬性寫法 0 處),未改.
- **p10 回邊判定之範圍**(規則帳本規則 4〈已知限制〉):巢狀容器內部之環由 ELK 預設策略斷,不依數據序(elkjs 0.11.1 於巢狀容器設 `MODEL_ORDER` 會拋錯);容器之序取群組節點之位置,群組節點宣告在流程位置之外者回邊會落在非預期之邊.
- **p6 `flat-tb` 之偶發逾時(2026-11-25,根因未證實)**:第一次冷快取全套中 p6 之第一案(`[合成] flat-tb`)逾 180 秒(其餘 396 案通過);同案單檔重跑 10 次全過,其後 18 次全套(含冷快取 4 次)0 失敗(2026-11-25 改用共用函式後再 6 次全套含冷快取 1 次亦 0 失敗).該案頁面僅載入 `g6` 一檔並於 `page.evaluate(renderFig)`／`snap` 等待 G6,這兩處與 `document.fonts.ready` 沒有各自之逾時,2026-12-29 起由整張圖之 10 分鐘上限涵蓋(規則 10 之 R-FC-FAIL-06);該上限長於 mocha 之 180 秒,再現時測試仍以 mocha 逾時失敗,但瀏覽器不再無限期留著.未發現路由或快取路徑會致懸置之機制,也無法排除為既有之 G6／瀏覽器偶發;失敗率 1/25 次全套.再現時請保留當次 log 並比對是否為首輪啟動之尖峰負載.
- **p5 之版面由引擎決定,不避開群組標題**:邊可能劃過群組標題(標準圖「工單處理流程圖」「訂單處理流程圖」各一條);長於群組框之標題在框上方左右突出(見 `src/p5/README.md`〈已知限制〉).
- **p8 多條邊共用同一段折線時線本身仍重疊**,各標籤取不同之點.
- **p3、p4 以群組為端點之邊**:p4 之排版(cytoscape-dagre)不計端點為有成員之群組之邊,兩端可能並排;p3 之群組為一般節點、以虛線連到成員,只含子群組時邊之終點可能與群組內容同高或更高.p1、p2、p5～p7、p9、p10 之兩端依 `dir` 分先後(2026-12-31 以一張圖逐產線量測).
- **p9 頁內未用之程式**:`src/p9/page9.html` 之 `layoutExplicit`、`groupNode`、`groupTitle` 不會走到(`translate` 之 `layout` 固定為 `dagrec`).
- **大圖**:p1、p2 於 500 條邊(含)以上由 mermaid 拒畫(引擎之 `maxEdges`);p4、p8、p9 於大量跨群組邊時 dagre 本身失敗;p6 於 3,000 節點逾 100 秒.自寫程式占各產線總耗時之比例最高 8.7%(p3,1,000 節點),未做效能改寫.
- 取得鎖之「判定殘留與改名之間」仍有極小空窗(共用庫 README §2.13〈限制〉⑧),至多重複下載,不損檔.
- `test/snapshot.mjs`(含 p5)於 `before` 一律 `cdn.ensure()`;p5(D2/WASM)不用 CDN,離線且快取缺檔時 p5 也會因此失敗(輕微).

- `test/pics/<mode>/<案>.alt.png`(替代基準)目前僅 1 張(`test/pics/p6/物聯網平台架構圖.alt.png`),用於存在佈局雙吸子非決定性之引擎;主基準不符時改比對 alt(`test/snapshot.mjs` 之 `definePngSuite`).判定度量所致之失敗時,主基準與 alt 兩者都要對當次輸出各算一次(規則 1 之重產程序).
- 比對失敗時之證據形式兩處不同:`test/snapshot.mjs` 寫出 `<案>.new.png`(當次輸出)與 `<案>.diff.png`;`test/p10.test.mjs` 只寫 `<案>.diff.png`,**不存當次輸出**.p10 之 PNG 比對失敗要分類度量所致與否時,須先重跑取得當次輸出(見經驗).
- 兩測試之比對函式(`pngCompare`)與選項各自內嵌一份,升度量時須同步改兩處(規則 1 之盤點指令以此防分叉).
- p9 含連線標籤之標準圖,其標籤次像素定位隨瀏覽器版本而變(現行標準圖產自 Chromium 156,於 161 之差異在容差內);再換瀏覽器版本時依規則 1 之程序分類與重產.
- 測試每案各自啟動 headless shell(全套約 245 次),同檔共用瀏覽器屬效能(設計 §5.2 選做),本輪未做;只啟動 headless shell,不觸發 `LogonUser`.
- 規則 1 之瀏覽器換版對照改為暫裝舊版 w-playwright(2026-11-13 起),該作法尚未實跑(私有倉庫現僅確認有 1.0.1).
- `dist/` 為發布時自動產製(現為 1.0.114 之產物),不含晚於 1.0.114 之改動(仍引用舊名之 D2 引擎).
- `test/snapshot.mjs` 通過之案不記錄像素計數,通過案距容差之餘裕無資料;需要時以暫存腳本逐案算計數(見經驗).
