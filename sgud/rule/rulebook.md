# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## 分冊索引

2026-12-30 起依類型分冊(只搬移,條號、節號、標題與內容不變).他處所引之「rulebook.md 之某條」依下表找到所在之檔.新增時編號續用、寫入所屬分冊,並更新本表.

| 檔 | 內容 | 條號或節 |
|---|---|---|
| `rulebook.md`(本檔) | 產圖: 節點順序、輸入檢查、查表、嵌入資料、標籤、失敗訊息、各產線一致、p5 之引擎 | 〈規則 4〉、〈規則 5〉、〈規則 6〉、〈規則 7〉、〈規則 8〉、〈規則 10〉、〈規則 11〉、〈規則 12〉 |
| `rulebook_test.md` | 測試: PNG 快照基準之比對度量、瀏覽器啟動一律經 w-playwright、測試不連 CDN、改動範圍 → 測試檔 | 規則 1～3、規則 9 |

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
| R-FC-INPUT-03 | `label`／`title`／`items[j]`:字串或有限數;`label` 給了即以其為準(各產線同,含並給 `title`、`items` 時);未給者取衍生值 `標題 (項1/項2)`,無標題者只列項目 `項1/項2`,三者皆無為空字串.有沒有給由 `normalizeInput` 記於內部欄位 `LABEL_GIVEN`(`src/common/derive.mjs`;Symbol 鍵,不隨資料送進頁面),產線須知有沒有給者(p10 之標題列)依它判定,不比對文字(給的文字可以恰等於衍生值) | `unit-inputGuard.test.mjs`、`unit-engineData.test.mjs`(`deriveLabel`、p10 標題列)、`api-drawn.test.mjs`(p10 標題列之量測與文字) |
| R-FC-INPUT-04 | 回傳新物件,不改動呼叫端物件 | 同上 |
| R-FC-INPUT-05 | `cls` 以 `Object.hasOwn` 查色票;不在色票者改固定類別名 `clsOther`(保留 G／G2 字尾),使用端字串不進入引擎語法 | 同上;`api-adv-p*.test.mjs` 之 cls 位置 |
| R-FC-INPUT-06 | `dir`:`TB`、`LR` 各產線;`BT`、`RL` 為 `MODES_ALL_DIR`(p3、p10 以外之八條產線,與各引擎實際能畫者一致);其他值 `TB` | `unit-inputGuard.test.mjs`、`unit-engineData.test.mjs`(交給引擎之方向)、`api-drawn.test.mjs`(實際畫出之方向) |
| R-FC-INPUT-07 | `opt.mode`、`opt.output` 以 wsemi `getOptReader` 之 `rd.enum` 讀(跨套件規格〈輸入參數之檢測機制〉S3、K3):不在列舉內者取預設,`opt.debug` 時警告;只有兩個有效值不能並用(p9 與 svg)才 reject | `unit-inputGuard.test.mjs` |
| R-FC-INPUT-08 | `inp`、各節點、各邊須為一般物件,以 wsemi `isPlainObj` 判定(`Object.create(null)` 與另一執行環境之物件亦是;類別之實例不是);`inp` 另須有自有之鍵(`iseobj`) | `unit-inputGuard.test.mjs`(無效輸入表 3 案、一般物件 1 案) |
| R-FC-WAIT-01 | `page.waitForFunction` 之逾時寫在第三個引數(第二個是傳入頁面之資料):`waitForFunction(fn, null, { timeout })` | `unit-engineData.test.mjs`(各產線實際交給頁面之逾時) |

**盤點指令**(站點全集):

```
git grep -n --untracked "normalizeInput(" -- src                                  # 預期 2:normalize.mjs 定義、WFlowchart.mjs 呼叫
git grep -n --untracked -E "\.(cls|dir|label|items|title)\s*(\|\||\?\?)" -- "src/p*"   # 預期 2:p10 之 headOf(標題列之文字;量測與繪出同取此值)、p4 之 ed.label || undefined(引擎格式),皆非補缺漏
git grep -n --untracked "LABEL_GIVEN" -- src                                       # 預期 derive.mjs 定義、normalize.mjs 寫入、p10 讀取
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

## 規則 10:產圖失敗之訊息帶出原因與網址(2026-12-24)

**規則**:瀏覽器產線一律經 `src/common/drawPage.mjs` 之 `drawPage(browser, { label, html, fn, ready, timeout, pageOpt }, draw)` 開頁、載入、等候就緒與繪圖,不自行 `newPage`、`setContent` 或收集頁面錯誤;`draw(page)` 失敗時只拋出原因(`throw new Error(res.err)`),前綴與附註由 `drawPage` 加上.載入失敗之寫法由 `src/common/cdn.mjs` 之 `cdnFailText` 統一.

| 條 | 規則 | 測試(`unit-renderFail.test.mjs`) |
|---|---|---|
| R-FC-FAIL-01 | CDN 連線失敗、HTTP 錯誤狀態、回網頁而非腳本或逾時,訊息為 `<產線> render failed: <原因> \| CDN load failed: <網址> (<timed out／net 錯誤碼／HTTP 狀態／content type text/html>)`,被轉址者列轉址前之網址,不得只有 `… is not a function` | 九條產線 17 個產圖路徑各「連線失敗」「懸置」兩案 |
| R-FC-FAIL-02 | 頁內繪圖或擷取失敗時,訊息為引擎之原因;頁面之 `pageerror` 與 `console.error` 併於其後 | 同上 17 個路徑,另 p6 之擷取 2 案 |
| R-FC-FAIL-03 | 各筆只取第一行(其後為堆疊或輸入片段)並限長度,載入失敗與頁面錯誤各先去重再取前 3 筆,造成逾時者先列;不附原錯誤;只列本表 CDN 之網址;開頁失敗(`newPage`)同一寫法 | `drawPage` 各案 |
| R-FC-FAIL-04 | 成功時不輸出、結果不變:頁面錯誤或非必要資源載入失敗而仍畫得出者照常成功;結束時(成功與失敗)清除尚未完成之請求之計時器 | 同上;交給引擎之資料另由 `unit-engineData.test.mjs` 核對 |
| R-FC-FAIL-05 | Node 端 `cdnFetchText` 以 30 秒為限(含收完內容),型別為 `text/html` 者視為失敗(判定與頁面端同用 `isHtmlType`),失敗不留快取 | 本機伺服器 5 案 |
| R-FC-FAIL-06 | 整張圖(自開頁至擷取完成)以 `DRAW_LIMIT`(10 分鐘)為限,任一步懸置(含頁內程式不返回、`document.fonts.ready` 未完成)皆於該時限內以同一寫法拋錯而使呼叫端得以關閉瀏覽器;結束時清除計時器.各產線用預設值,`limit` 只供測試給短值.調低前先以大圖(3,000 節點)量各產線之耗時,不可使原本畫得出者失敗 | 各步懸置、預設值與清除計時器 2 案;經公開入口之頁內繪圖函式不返回 17 案(下表全部站點之 png、svg)與 p6 擷取畫面不返回 2 案;`api-drawn.test.mjs` 真瀏覽器 1 案 |
| R-FC-FAIL-07 | 瀏覽器一律以 `src/common/launchBrowser.mjs` 之 `closeBrowser(browser)` 關閉,置於 `finally`,不直接 `await browser.close()`:關閉失敗不蓋掉原錯誤、不使已取得之圖遺失,10 秒內關不掉者以啟動時取得之行程識別碼結束其行程(`wpw.closeBrowser`;不拋錯) | `api-closeBrowser.test.mjs`:17 個產圖路徑各「關閉失敗」「關閉不返回」兩案(各含取圖成功與開頁失敗),真瀏覽器結束行程 1 案 |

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

p5 不用瀏覽器,R-FC-FAIL-01～05、07 不適用:失敗時為引擎之原錯誤(README 已載明);其時限見規則 12 之 R-FC-P5-01.

**盤點指令**(站點全集):

```
git grep -n --untracked "await drawPage(" -- src                                  # 預期 10 處,與上表一致
git grep -n --untracked "await closeBrowser(browser)" -- src                      # 預期 10 處,與上表一致
git grep -n --untracked "browser\.close()" -- "src/*.mjs"                         # 預期 0
git grep -n --untracked -E "\.newPage\(|\.setContent\(|page\.on\(" -- "src/*.mjs"    # 預期僅 src/common/drawPage.mjs
```

## 規則 11:同一輸入於各產線畫出同一內容(2026-12-29,fc1799)

**規則**:引擎各異,但使用端給之節點、群組、邊、文字與配色須在每條產線都看得到;引擎之特例由該產線轉換,不留給使用端避開.圖面內容以實際產出之 PNG 像素或 SVG 量測斷言,不只看「沒有失敗」.

| 條 | 規則 | 測試(`api-drawn.test.mjs`) |
|---|---|---|
| R-FC-DRAW-01 | 沒有成員之群組畫成一個群組配色之框,標題橫排,邊接到該框;可作邊之端點、自我迴圈、別的群組之成員.引擎之容器以「有成員」判定(`src/common/containers.mjs` 之 `containerIds`),不以 `cls` 結尾判定:空容器在多個引擎沒有寬高或不能當端點 | 十條產線各 1 案;`api-adv-p*` 之結構案 3 種;`unit-engineData`(`containerIds`、p6 端點改接) |
| R-FC-DRAW-02 | 不在色票之 `cls` 以 `colorOf` 之預設配色畫,不落入引擎自己之預設色 | p3 1 案;`unit-engineData`(p3 之樣式指令) |
| R-FC-DRAW-03 | 依 `dir` 分支之版面算法須四個方向都對:`BT` 同 `TB`、`RL` 同 `LR` 之軸向.邊標籤之中心取所屬之線上之點(引擎算出線之後才定位,不以節點座標推估),不與節點、箭頭、其他標籤重疊,不超出畫布,且畫在全部線之上;p8 另不壓群組標題,有空處時不壓其他之線(p5 取線上最近之點,不避開群組標題、箭頭與其他之線) | `api-edgeLabel`(p5、p8:四方向 × 五種群組歸屬、範例圖,以畫出之元素量距離 ≤ 3;p8 須讓開之物各一圖);p8 同軸兩方向之圖幅 1 案;`unit-engineData`(p2 子群組方向四方向、p5 移線之座標) |
| R-FC-DRAW-04 | 自行斷行者以字素為單位 | p7、p8 各 1 案 |
| R-FC-DRAW-05 | 回傳之 SVG 單獨開啟時,文字與字型同頁面:`foreignObject` 內之 HTML 帶 XHTML 命名空間(`withHtmlNs`),字型宣告在圖檔內而非只在頁面樣式(`withRootFont`,寫在根元素,不改各文字自己之宣告) | 九條可出 SVG 之產線各 1 案;`unit-engineData`(p1、p2、p3、p7、p8、p10 之輸出字串各 1 案) |
| R-FC-DRAW-06 | 端點為群組之邊亦決定上下游:引擎不接受以容器為端點者(p6、p8、p9),改接該群組之代表節點,自該群組起逐層往下找到非容器者(含沒有成員之群組)為止,不得因直屬成員全為群組而略過該邊.p6、p9 取各層第一個成員.p8 取第一個直屬節點,沒有直屬節點者往第一個子群組逐層找(兩種選法不同,不為一致而互換:會使子群組列在節點之前之圖改變) | p6、p9 各 1 案,p8 四方向各 1 案;`unit-engineData`(p6 端點改接) |

p6 頁上畫布之大小:PNG 版為 `CANVAS_PNG`(200),擷圖時 G6 依圖之外框另建畫布,輸出與它無關;頁上之畫布由多層點陣疊成,瀏覽器單一行程之用量隨其面積成長(邊長 2200 時約 1.6 GB,200 時兩節點之圖約 0.1 GB),不得為「留空間」而調大.SVG 版無點陣,維持 `CANVAS_SVG`.由 `unit-engineData` 之 golden 釘住.

| 產線 | 沒有成員之群組 | 依 `dir` 之分支 | SVG 之字型與命名空間 |
|---|---|---|---|
| p1 | 引擎可畫(mermaid 10 把空的 `subgraph` 畫成一個框) | 無 | 引擎自帶 |
| p2 | 以一般節點輸出 | `innerDir`:已套四方向 | 引擎自帶 |
| p3 | 群組本就畫成一般節點 | 只有 `TB`、`LR`(R-FC-INPUT-06) | `withRootFont` |
| p4、p5 | 引擎可畫 | 無 | p4 於根元素內加樣式;p5 由 `injectFont` 改寫,並對 `.text-bold` 另給字重 |
| p6 | 以節點輸出 | 無 | 各文字自帶 |
| p7 | 內容區寬度下限 `MINW` | 無 | `withHtmlNs` |
| p8 | 引擎可畫(無成員者本就當節點) | `isHorizontal`:間距與標籤之期望位置皆已套;實際落點由 `placeLabels` 取折線上之點,不分方向 | `withHtmlNs` |
| p9 | 以節點放置(頁內 `grpIds` 取有成員者) | 連接點依相對位置決定 | 不支援 SVG |
| p10 | 以節點輸出 | 只有 `TB`、`LR` | `withRootFont` |

**盤點指令**:

```
git grep -n --untracked -E "isGroupCls\(|containerIds\(" -- "src/*.mjs"             # 判群組之站點:改變引擎容器與否者須用 containerIds;isGroupCls 只剩輸入檢查、p1、p5 與線寬
git grep -n --untracked -E "(dir|rankDir) === '" -- "src/*.mjs" "src/*.html"          # 依方向分支之站點;只比一個方向者須確認其餘方向之結果
git grep -n --untracked -E "Intl\.Segmenter|Array\.from\(label" -- "src/*.mjs"        # 自行斷行之站點;預期 p7、p8 各一處 Intl.Segmenter
git grep -n --untracked -E "withRootFont\(|withHtmlNs\(" -- "src/p*"                 # 預期 p3、p7、p8、p10 各 1 處
```

## 規則 12:p5 之引擎與其輸出之後處理(2027-01-02)

**規則**:引擎為 `@d2lang/d2`(於 `package.json` 釘精確版本).後處理依引擎輸出之類別名與結構比對,比對不到時不報錯而畫面變樣,故每一項後處理各有一案以真引擎之輸出驗證;升級引擎時先跑下表各檔,再逐張看標準圖.

| 條 | 規則 | 測試 |
|---|---|---|
| R-FC-P5-01 | 每張圖各建一個 D2,於 `finally` 結束其工作執行緒(成功、引擎出錯、逾時皆然);自建立至取得 SVG 以 `DRAW_LIMIT`(10 分鐘)為限,逾時訊息同規則 10 之寫法,引擎之錯誤照原樣拋出;`@d2lang/d2` 與 `sharp` 於出圖時才載入 | `api-p5Engine`(實際計工作執行緒之建立與結束;子行程驗載入時機與自行結束) |
| R-FC-P5-02 | PNG 之解析度依 SVG 根元素之 `viewBox` 寬換算(讀不到時以 1000 計,不報錯) | `api-p5Engine`(三種倍率各 1 案) |
| R-FC-P5-03 | 文字不溢出框外:引擎以內建字型定框,半形字多之節點另以描繪字型實量字寬指定框寬(`boxWidths`) | `api-p5Engine`(PNG 之文字至框邊之距離 3 案);`unit-engineData`(何者指定、何者不指定) |
| R-FC-P5-04 | 邊以 `edges` 之倒序交給引擎,使同一起點之各終點依 `edges` 之次序由左而右(`LR`、`RL` 為由上而下);引擎為減少交叉而改變者不強制.倒序者有交叉時另以原次序排一次,取交叉較少者(相同者用倒序).此為引擎 0.5 之排法,升級後若轉紅,重新量測兩種次序 | `api-p5Engine`(四個方向與群組各 1 案;交叉數相同 1 案、不同 4 案) |

| 後處理(`src/p5/gen.mjs`) | 依引擎輸出之何物 | 驗證比對得到之案 |
|---|---|---|
| `injectEdgeLabelHalo` 之遮罩 | `<mask id="d2-N">` 與 `mask="url(#d2-N)"`;`d2-N-cgM`(線交叉處之缺口)保留 | `api-edgeLabel`〈標籤處之線不被截斷也不被蓋住〉 |
| `injectEdgeLabelHalo` 之白底 | `class="edge-label-wash …"` | 同上 |
| `injectEdgeLabelHalo` 之光暈 | 邊標籤之 `class="text …"` | `api-edgeLabel` 各案(實際採用之描邊) |
| `snapEdgeLabels` | `class="connection …"` 之路徑(`M`、`C`、`L`)後接 `<text x y … font-size:Npx>` | `api-edgeLabel` 各案(標籤中心至其線之距離) |
| `injectFont` | `<style>` 內之 `font-family`、`.text-bold` | `api-drawn` 之 R-FC-DRAW-05 兩案(實際採用之字型與字重) |
| `drawOrdered` 之交叉數 | 交叉處之缺口 `<mask id="d2-N-cgM"`(每處一個;比對不到時即一律用倒序) | `api-p5Engine` 之 R-FC-P5-04 |
| `genPng` 之 `viewBox` | 根元素之 `viewBox="0 0 寬 高"` | `api-p5Engine` 之 R-FC-P5-02 |
| `esc`、`createQid` | 引擎之語法(跳脫、保留字) | `api-adv-p5`(30 標籤 × 6 位置、29 識別字 × 4 位置) |
