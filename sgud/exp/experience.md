# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.過長時抽出舊者為`experience_<年月日>.md`,並於本檔註明何時抽出.

## 2027-01-02 p5 換 D2 引擎、邊標籤落在線上、瀏覽器之關閉(fd914)

- **以正規式改寫引擎輸出者,引擎升版後「沒有命中」不會報錯**:本輪之白底、遮罩、字型、`viewBox` 四處,只有把改前、改後之 SVG 各印一份逐段對照才看得出哪些已不命中.每一處各留一案,在沒有命中時轉紅(對照表在規則帳本規則 12);升級引擎時先跑這幾檔.
- **D2 新版之標籤位置取自各控制點連成之折線,不是畫出來之曲線**:彎度大者標籤離線數十 px,看整張圖不明顯,要逐標籤量「中心至其線之距離」.量測以 `getPointAtLength` 取樣加 `getScreenCTM`,節點、標籤、線同一座標系.
- **遮罩是轉 PNG 慢之主因**:引擎以一張全圖大小之遮罩使線在標籤處中斷,librsvg 逐邊重算整張圖;只清空遮罩內容者畫面相同而耗時不變,連同引用一起移除才快.
- **文字溢框要用描繪之字型量,不以引擎之字寬推算**:引擎以內建字型定框、本套件以系統字型畫字,全形字引擎多計、半形字少計,中文圖看不出,長大寫英文才溢出.量 PNG 之文字像素與填色像素之左右距離即可斷言;引擎新舊之內距不同,舊版沒事不代表新版沒事.
- **群組分「有成員」與「沒有成員」兩種路徑**:框寬之修正起初只套一般節點,沒有成員之群組同樣溢出,由合成案才看到;凡對節點之規則都要各問一次.
- **p8(LogicFlow)移動標籤用 `moveText`**:`setText` 就地改值而不觸發重繪,畫面仍在原處、取回之座標卻已是新值,以資料斷言會誤判為已移動.起訖為同一節點之邊,`pointsList` 只有一個點.
- **標籤擺放之代價以「重疊面積」計,不以「有沒有重疊」計**:找不到完全空位時,後者會在壓到一半與壓到一角之間任選.候選點對全圖逐一比對者,邊數一多耗時以平方增加,先以線段範圍篩出鄰近之物.
- **引擎之工作執行緒以 `worker_threads` 之 `Worker` 計數**:換掉類別後 `syncBuiltinESMExports()`,引擎動態匯入時即取得替身;逾時之案以「只起執行緒、不送就緒訊息」之替身重現,不必真的等引擎卡住.
- **關閉瀏覽器也要有時限與不拋錯**:`finally` 內之 `await browser.close()` 拋錯會蓋掉原錯誤、使已取得之圖遺失,不返回則整個呼叫不結束.行程識別碼要在啟動後隨即取得,瀏覽器卡住後即取不到.
- **新舊引擎並比用解析掛鉤**:`module.registerHooks` 之 `resolve` 把套件名導向暫存夾內之舊版,改前 `src` 副本與現行 `src` 各配一版,一張圖一個行程;同時得到耗時、記憶體與圖.
- **量測得到全 0 時,先確認量得到東西**:p8 之節點文字與群組標題畫在 `foreignObject` 內,以 `<text>` 去找得 0 個,「不壓標題」之檢查因而一律成立.斷言之前先核對找到之標題數等於輸入之群組數.
- **替身於 `afterEach` 還原,不只寫在被測呼叫之後**:以改前版驗紅時,不返回之案逾時,替身留給後面各案而連帶卡住,測試行程也因未結束之執行緒而不退出.
- **找能分辨變異之圖**:各變異版之 `src` 各存一份,對同一批小圖量壓節點、箭頭、標題、畫布、跨線之數,取「現行為 0、變異不為 0」者,再逐邊刪到最小;比憑想像造圖快.
- **引擎升版要核對同層節點之左右次序**:新版引擎把同一分支之各節點以相反次序排列,連線、文字、重疊等量測全部合格而看不出,逐張與舊圖並看才發現「是／否」與各類別左右對調.把邊倒序交給引擎即回復宣告之次序,但有三張圖因此多出交叉線,故有交叉時再以原次序畫一次,取交叉較少者(規則帳本 R-FC-P5-04);交叉數由引擎輸出之遮罩數計得,每多畫一次約多 0.4 秒(編譯 0.29、繪製 0.07).

## 2026-12-31 內部欄位、代表節點、p6 之畫布與不返回之替身(gf1985)

- **「有沒有給」要在正規化時記下,不能事後以文字比對推得**:使用端給的文字可以恰等於衍生值.以 Symbol 鍵記在正規化後之節點,展開(`{ ...n }`)時會跟著走,`JSON.stringify` 與結構複製則不帶,故不會進到頁面;再正規化時須沿用原值,否則冪等之測試轉紅.
- **p6 PNG 之輸出與頁上畫布之大小無關**:G6 擷圖時依圖之外框另建畫布,頁上那張只佔記憶體(多層、2 倍像素密度).先以記憶體上限工具由小到大量(200、600、1100),再以標準圖與固定種子之隨機圖逐位元組比對,才下「可縮小」之結論;超寬圖(同層 90 節點)與特殊文字另比.
- **改排版規則前先查標準圖有沒有踩到該情形**:以條件(端點為成員全為群組之群組)掃過標準圖之資料即知會改變哪幾張;本輪改完跑全套才發現 `p8/微服務叢集架構圖` 正是該情形,修法只好先移出,經主控看過改前、改後之圖才套用並只重產該張.
- **代表節點之選法照該產線現況,不為一致而換**:p8 取第一個直屬節點,p6、p9 取第一個成員(可能是子群組);改成同一種會使子群組列在節點之前之圖改變,補「沒有直屬節點」之情形即可.
- **不返回之替身要逐產線經公開入口驗**:整張圖之上限為 10 分鐘,測試以攔截該毫秒數之計時器使其提早到期(其餘計時器照舊);p1 不等繪圖函式返回,到期的是等候完成之 30 秒.
- **一張圖逐產線量「起點、群組內容、終點」之座標**即可看出哪些產線之排版不計某類邊;寫「與其他產線相同」之前須先量,本輪量到 p3、p4、p8 不然.

## 2026-12-29 外部審查之逐條處理:空群組、方向、字素、SVG 單獨開啟(fc1799)

- **「沒有失敗」不等於「畫出來」**:空群組在 p2、p9、p10 不拋錯而沒有框或只剩一個點,既有之對抗案例只看標籤文字是否在圖內,全綠.圖面內容改以 PNG 之填色像素(框之寬高、兩框之間有沒有線)斷言後才看得到.
- **群組與容器是兩件事**:`cls` 結尾 G 只決定配色與能否當 `group`;要不要交給引擎當容器,須看有沒有成員.dagre、ELK、G6、mermaid 11 對空容器各有不同之失敗法.
- **SVG 要單獨開啟才驗得到**:頁內量測時字型取自頁面樣式、`foreignObject` 內之 `div` 由 HTML 剖析得到命名空間;取 `outerHTML` 存檔後兩者都不見(文字不顯示或用檢視器之預設字型).以 `data:image/svg+xml` 開新頁再量 `getComputedStyle` 與 `getBoundingClientRect` 即可驗.
- **「自 HTML 序列化之 SVG 補字型」寫在根元素之屬性**(`font-family="…"`):優先序低於樣式表與 `style`,不影響文字自己之宣告;在圖內加 `<style>` 則會蓋過屬性寫法之文字.
- **mermaid 之實體佔位寫法無法從輸入端避開**:它對最終 SVG 整串還原 `ﬂ°`、`¶ß`,把這兩個字元先改寫成實體後,還原之結果又成為同樣字元而再被處理.試過後還原原碼,列為上游限制.
- **改正規化之輸出前先看冪等之測試**:曾試在 `normalizeInput` 內改寫 `title` 以解 p10 之 label 與 title 並給,破壞「再正規化一次結果相同」;改在 p10 之轉換處決定標題列文字,契約不變.
- **只比一個方向之分支要列全**:`dir === 'LR'` 之寫法把 `RL` 靜默歸入另一軸;p2 與 p8 各一處.盤點以 `(dir|rankDir) === '` 搜尋.
- **以預載腳本把 `src/` 換成改前內容驗紅**:`module.registerHooks` 之 `load` 對 `src/` 之網址改供副本內容,另包 `fs.readFileSync` 供頁面 HTML;副本沒有之新檔照讀現檔,新測試不必改寫即可對改前碼執行.
- **新舊對拍之記憶體**:p5 於 node 行程內執行 D2 之 WASM,每張圖約 175 MB 且累積,兩版並比須一張圖一個行程;p6 PNG 之瀏覽器單一行程即約 1.57 GB.其餘產線一段 37 張圖皆在 1 GB 內.
- **變異工具之同行程模式不適用本庫**:CDN 攔截與假瀏覽器裝在全行程,重複安裝會拋錯,三個單元測試檔皆退回逐行程執行;估時以每項約 8 秒計.

## 2026-12-24 產圖失敗之訊息帶出原因與 CDN 網址

- **頁內模組之頂層 `await import()` 不擋 `load`**(無頭瀏覽器實測,全部請求於頁內攔截):`setContent(html, { waitUntil: 'load' })` 先返回,模組請求其後才送出.故 p2 之載入懸置表現為「就緒條件逾時」,其餘產線之 `<script src>` 懸置則表現為 `setContent` 逾時.
- **載入失敗之事件次序**:連線失敗為 `request` → `requestfailed` → `console.error`(Failed to load resource,不含網址)→ `pageerror`(某庫 is not defined);HTTP 404 另先有 `response`,其 `requestfailed` 之原因為 `net::ERR_ABORTED`,故狀態碼須於 `response` 事件記下.網址只能自請求事件取得.
- **ESM 版 mermaid 於 `render()` 中才匯入流程圖與排版之 chunk**:等候就緒之上限涵蓋不到,而 `page.evaluate` 沒有逾時;以每個 CDN 請求各自計時補上.
- **不起瀏覽器驗全部產線之失敗訊息**:假頁面以 `vm` 實跑頁內腳本而不提供繪圖庫,依上述次序送出事件,1 秒內跑完 17 個產圖路徑.假頁面缺瀏覽器 API 時會先拋別的錯而看似通過,須逐條印出訊息核對原因是否為繪圖庫未載入.
- **對 `src` 做變異而不動工作目錄**:以 `module.registerHooks` 之 `load` 把 `src/` 之模組改讀複本之內容(網址不變),相對匯入與 `node_modules` 之解析都不受影響,不需複製或連結 `node_modules`.

## 2026-12-22 輸入入口檢查、Map 查表、各引擎標籤跳脫(fc1033)

- **「以字串為鍵」要連引擎那一側一起看**:自己改用 `Map` 不夠,cytoscape、joint、logicflow 等引擎內部仍以物件存 id,`constructor`／`toString`／`__proto__` 照樣撞原型鏈.作法:只對「`Object.prototype` 之成員與 `length`」另給引擎用別名(`src/common/safeIds.mjs`),其餘 id 原樣交給引擎,既有輸出才逐字不變.
- **跳脫要以實際渲染之文字內容判定,不以引擎文件推定**:各引擎之坑——mermaid 菱形與 subgraph 標題不加引號即斷語法;nomnoml 以標籤為節點識別(同標籤即併);G6 之 SVG 渲染器吃掉 `|`(另以佔位字元傳入、頁內還原);cytoscape-dagre 對空白標籤節點須給尺寸否則不畫;空字串標籤在多個引擎會讓元素不產生.
- **XSS 之對抗字串要挑「真的會執行」者**:`onerror="…"` 之引號版經 `JSON.stringify` 後屬性值變成不合法之 JS,改前碼也不執行,案例沒有鑑別力;不帶引號之 `<img src=x onerror=window.__xss=1>` 在改前 p1 確實執行.
- **改前碼上跑含環之案例會懸置或耗盡記憶體**(p5、p7 懸置,p10 heap OOM):紅綠對照不能把這類案例併進同一個 mocha 行程,要逐案起子行程並給逾時.
- **帶 `<`、`/` 之測試字串不經 Git Bash 之環境變數傳**:MSYS 會改寫值,探針收到的不是原字串而回報「成功」;寫在腳本內.
- **Playwright `page.waitForFunction(fn, arg, options)`**:`{ timeout }` 寫在第二個引數即被當 `arg`,逾時選項無效(本庫各產線原皆如此,2026-12-22 已改為第三個引數並有測試核對).
- **「有效輸入輸出不變」之證法**:掛鉤 `page.setContent`／`page.evaluate` 之引數(即交給引擎之資料),改前改後逐案逐字比;比 PNG 更能定位差異,且只因跳脫而不同者可逐項列出.
- **渲染類測試做不了全量機械變異**:每案起瀏覽器,數百項變異要數小時;另寫假瀏覽器(只記頁面引數)比對 golden 之測試(`test/unit-engineData.test.mjs`,約 4 秒),產線改動之變異即可逐項判殺.整機 CPU 滿載時,`mutcheck` 之 `--cpu-max` 會每項都等,進度慢數倍.
- **驗「不改動呼叫端物件」用 `structuredClone` 取對照**:lodash `cloneDeep` 把稀疏陣列之空位變成 `undefined`,與原物件 `deepStrictEqual` 即假紅.

## 2026-12-08 p10 含環圖之根層斷環依數據序(Gitea semi/opensrcOper #321)

- **ELK 之 model order 只給「父圖設有 model order 類選項」者之直接子項**:本產線只在根層設 `cycleBreaking.strategy=MODEL_ORDER`,故巢狀容器重排 children 不影響其斷環依據,只改 ELK 預設策略之平手處理(實測:巢狀含環案兩節點上下對調)與 SVG 繪製順序.直覺之「各層一致排序」會多改一張基準且可能翻轉巢狀版面.
- **查 elkjs 行為可直接讀快取之 bundle**:`test/_cache/cdn/<sha256>`(清單 `test/tools/cdn.manifest.json` 查 `elk.bundled.js`),GWT 混淆但屬性鍵字串仍在;搭配在舞台頁直接呼叫 `new ELK().layout()` 之小探針,比推論快.要看產線實際交給 ELK 之圖,包 `window.ELK.prototype.layout` 深拷貝引數即可(測後還原).
- **改動落在 `PAGE_HTML` template literal 內時,機械變異工具產生 0 個變異**(整段是字串),須手列自訂變異;`node --check` 與 eslint 亦查不到頁面腳本之語法,靠實際渲染把關.
- **`nodes` 只有一條序列**(群組節點與葉節點共用),故「依數據序」對容器即「其群組節點之位置」;需求或回報若以成員位置想像容器之序,會與實作不符.

## 2026-11-26 CDN 路由改用 w-playwright 啟動後鉤子(排程第 651 項;只改測試端)

- **結果**:`installCdn()` 以 `wpw.onBrowserCreated((t) => cdn.routeBrowser(t))` 取代「`setBrowserTypeForTest` 替身內自包 `cdn.routeBrowser(await next())`」,回傳還原函數;`unit-cdnWiring` 12 → 18 案;全套 385 → 391 passing,標準圖 0 張改變,`src` 0 行.規則見規則帳本規則 3(R-FC-CDN-02、04).
- **鉤子語意要點(實測)**:①鉤子套在**替身回傳之後**的最終物件,替身內 `next()` 之內層結果當下**尚未**掛路由,故 `isRouted` 不能在替身內斷言,要在啟動完成後斷言(`api-wpwWiring` 真路徑案改為替身記錄 `next()` 之 browser,啟動後再斷言並加 `served.browser` 增量);②替身回傳假物件則鉤子之 `routeBrowser` 拋 `E_CDN_ARG`、啟動 reject `E_LAUNCH_HOOK`;不起 Chrome 驗鉤子時之假 browser 最小介面為 `newContext`／`newPage`／`contexts()`／`close`;③`routeBrowser` 對同一 browser 冪等,故「替身內仍自包」之殘留在行為案上看不出,只有靜態盤點抓得到(變異⑦),所以靜態盤點不可省;④`installCdn()` 之還原函數以閉包身分檢查(`restoreAll !== restore` 即不動作),避免舊還原函數於重裝後重設旗標(舊函數撤不掉新鉤子,但會使 `installed` 歸零,下次 `installCdn()` 即重複掛一份鉤子);`patchFetch` 失敗時須撤回已掛之鉤子,否則重試疊兩份.
- **靜態盤點器**:先去註解再把字串／樣板字串內容清空後掃;**本檔自身不掃**(含合成檔集與正則字面值,其引號會使清空錯配,掃自身會誤判或漏判).
- **變異／修前紅之疏漏(如實記)**:兩次讓未路由之 browser 直連真來源——①修前紅跑(舊橋接檔 + 新測試)之 `api-wpwWiring` 真路徑案,p10 頁面載入時連 jsDelivr;②變異「不掛鉤子」之 `--grep` 排除字串寫成「表外」,漏掉標題為「對照表以外之外部網址」之案,該案之頁面 `fetch` 連到真來源.教訓:變異與修前紅階段,凡會導覽頁面之案,不能只靠 `--grep` 排除,應於替身 `next({ ...o, proxy: { server: 'http://127.0.0.1:9' } })` 使外網不可達(正確接線下本地路由不受影響,真路徑案仍綠;不掛鉤子則頁面載不到庫而轉紅,不接觸真來源).
- **斷網驗收預載檔之寫法**(一次性,不入庫):`NODE_OPTIONS=--import=./tmp/<夾>/<預載>.mjs` 掛於 mocha 主行程與各 worker;預載檔內 `import wpw from 'w-playwright'` 後把 `wpw.launchChromium` 換成「加 `--host-resolver-rules=MAP * ~NOTFOUND` 再呼叫原函數」之包裝並記錄啟動次數(`wpw` 非凍結物件,可改屬性;各站點皆呼叫 `wpw.launchChromium` 故涵蓋),全域 `fetch` 對非回送位址之 http(s) 拒絕並記錄;w-playwright 仍把守門之 `--disable-features` 置於 `args` 最後,`api-wpwWiring` 之守門斷言於該配置照綠.計數應含「啟動次數 > 0」作為預載確實生效之正對照.
- **`p10.test.mjs` 之 `before` 時限**:同一 `before` 串行 `cdn.ensure()` 後啟動舞台頁,兩段最壞時間相加(`cdn.hookTimeoutMs` 2130000 + `wpw.LAUNCH_HOOK_TIMEOUT_MS` 1150000 = 3280000 毫秒,低於 mocha 上限 2147483647);只含 `cdn.ensure()` 之 `before` 不變.
- **機器忙碌**:本輪每次跑測試前 CPU 皆 ≤ 50%,未逾 70%,無須等待.

## 2026-11-25 測試不連 CDN 改用共用函式 `createCdnLocal`(排程第 632 項續;接線方式已由上段改為啟動後鉤子)

- **結果**:移除自寫原型(約 450 行取得／鎖／路由／補丁 + 29 案),改用 w-package-tools-e2e `^1.0.51` 之 `createCdnLocal`;本庫只留橋接檔 `test/tools/cdn.mjs`、`cdn.roots.mjs`、清單 `cdn.manifest.json` 與 12 案接線測試 `unit-cdnWiring.test.mjs`;全套 373 → 385 passing,標準圖 0 張改變,`src` 0 行.規則見規則帳本規則 3(R-FC-CDN-01~05).
- **遷移要點**:①清單格式相容——以共用庫 CLI 重產之清單與原型清單 126 檔 sha256／大小逐一相同,`--check` 一致,下載日誌 125 列(同內容之兩網址只取一次);②`routeBrowser` 為 async,於 `setBrowserTypeForTest` 之 `launch` 替身內 `await cdn.routeBrowser(await next())`,疊放之替身(`api-wpwWiring.test.mjs`)其 `next()` 不經下層替身,逐處自行包裝並斷言 `cdn.isRouted`;③共用庫預設放行回送位址(原型一律視為外部),本庫頁面皆 `setContent`、不連本機服務,故於橋接檔設 `allowLoopback: false` 維持「預設拒絕」,並以案例斷言回送位址之 `fetch` 亦拋 `E_CDN_EXTERNAL`;④橋接檔與 `cdn` 實例為模組層單例,mocha worker 重用於多檔時共用之,故各檔以 `violationMark()`／`assertNoViolation(mark)` 界定本檔之違規(同 worker 之 `unit-cdnWiring` 刻意製造違規不影響他檔);⑤`installed` 旗標須在兩步(接縫、`patchFetch`)皆成功後才設,否則拋錯後同 worker 之後續檔 `installCdn()` 變成空操作而靜默連真 CDN(複審指出).
- **不能憑內容比對證明「取自本地」**:版本釘死,`cdnFetchText` 取得內容之 sha256 與清單相同,不論取自本地副本或真 CDN 皆成立;以 `cdn.stats().served.fetch` 之增量(補丁供應次數)才有鑑別力.頁面端同理用 `served.browser`.
- **涵蓋盤點之強化**(複審):除「呼叫 `installCdn()`」外,另須有 `cdn.ensure()`、`this.timeout(cdn.hookTimeoutMs…)`、`cdn.violationMark()`、`cdn.assertNoViolation(`(剔除註解),且 `launchChromiumPersistent(` 亦視為啟動;使用 `setBrowserTypeForTest` 之檔每一處 `next()` 皆須為 `cdn.routeBrowser(await next())`(2026-11-26 起已由啟動後鉤子取代,守門改為「鉤子已掛、不自包」,見上段).
- **變異腳本**:鏡像根;錨點隨改碼失效時腳本報「錨點出現 0 次」(不靜默略過),更新錨點後重跑;19 項接線變異全轉紅.共用庫本身之機制(鎖、取得、路由)不在本庫重複變異,各舊案之涵蓋對照以案號逐一 Grep 核對(規則 3).
- **機器忙碌**:本機同時有他套件之 agent 跑測試,每次全套前 CPU 常逾 70%,依規定等待至 ≤70%(單輪 10~25 分);鏈腳本內建檢查與等待,不要手動插入其他測試.
- **`npm i -D` 副作用**:`package-lock.json` 頂層 `version` 同步為 `package.json` 之 1.0.63(原 1.0.62,非改版);共用庫依賴 wsemi `^1.9.75`,lock 內 wsemi 由 1.9.74 升為 1.9.75,`package.json` 之 `wsemi ^1.9.74` 不變.

## 2026-11-25 測試不連 CDN(排程第 632 項;自寫原型,已由上段取代)

- **結果**:不改 `src`(0 行),全套 373 → 402 passing(新增 `test/unit-cdnLocal.test.mjs` 29 案),標準圖 0 張改變;規則見規則帳本規則 3.
- **為何不改 src、也不用 fsEnsureBins**:w-playwright 已有 `setBrowserTypeForTest`(fake.launch 收 `(opt, next)`,回傳之 browser 可包裝),於其回傳之 browser 之 `newContext`／`newPage` 掛 `context.route('**/*')` 即可,產品零改動;Node 端 p8 之 `fetch` 於呼叫當下才取全域,測試補丁 `globalThis.fetch` 即生效.wsemi `fsEnsureBins` 只收 GitHub 資產／40 碼提交原始檔網址,jsDelivr 被拒;改用 `fsDownloadFileVerify`(sha256＋大小校驗、暫存檔、原子更名)加自有鎖資料夾.
- **陷阱(皆實際踩到或複審指出)**:①`setBrowserTypeForTest` 之替身**疊放**時,上層替身之 `next()` 直接走真啟動、不經下層替身,故 `api-wpwWiring.test.mjs` 走真路徑之案須自行 `wrapBrowserCdnLocal(await next())`,並以盤點測試逐處檢查;②`fsDownloadFileVerify` 於每次請求取全域 `fetch`,補丁後之取得下載須傳保存之原始 `fetch`(`realFetch`),否則被自己攔截;③mocha `--parallel` 之 worker 會重用於多個測試檔,ESM 模組只載入一次,故**不能**以 root hook 註冊 after 檢查,改為各檔 `before` 取 `cdnViolationMark()`、`after` 呼叫(以「自標記起之新增」界定);④Playwright 之 `route` 不對 `data:` 觸發,Worker 內與 WebSocket 之請求不一定被攔(本套件之頁面皆不用);⑤mermaid 11 為 chunk 式 ESM(`import()` 載入),對照表須含相對匯入閉包(126 個網址,另有 1 組同內容之兩網址),由產生器掃 `from`／`import()` 之相對路徑求得,否則離線時缺 chunk;⑥取得鎖之測試**不得**斷言「某行程從未取到鎖」——等候者於持鎖者釋放後取到鎖(清單已備妥、無檔可下載)為合法交錯,斷言須寫成不變式(不回收、不下載、每檔只請求 1 次);該錯誤由變異驗證時無關變異之偶發失敗露出;⑦判定殘留鎖與回收之間若直接 `rm`,後到之回收者會刪掉先到者剛建立之新鎖(複審指出,以兩個回收者之確定性交錯測試重現),改為改名搬走後核對 token,不符即改回;⑧`git grep` 預設不搜未追蹤檔,未入版控之新檔須 `--untracked`.
- **修前紅燈之做法**:HEAD 之測試不改,以 `NODE_OPTIONS=--import=<預載腳本>` 於 mocha 主行程與各 worker 預載「斷網阻擋器」(包裝 `wpw.launchChromium` 回傳之 browser 之 context 一律 `abort`、全域 `fetch` 拒絕 http(s)):`npm test` 62 passing、311 failing(15 分 44 秒,p10 等 `window.__ready` 與各產線 `waitForFunction` 逾時);阻擋器改包 `wpw.launchChromium` 屬性(而非用接縫)才能涵蓋疊放之替身.修後之斷網驗收改用強化版:全域 `fetch` 對非回送位址拒絕(須先於 `cdnLocal.mjs` 載入,使其保存之 `realFetch` 即為被封鎖者)、Chromium 加 `--host-resolver-rules=MAP * ~NOTFOUND`(使路由未接住之請求即真失敗)、`W_FC_CDN_OFFLINE=1`.
- **發布包配置**:`.npmignore` 排除 `/test/`,發布包不含測試;沙箱為 `npm pack` 解開後複製 `test/`(排除 `_cache`、`_tmp`)與 `node_modules`(274 MB、約 2.5 萬檔,以 robocopy 複製、非連結;robocopy 離開碼 1 為成功),於沙箱根以 `node node_modules/mocha/bin/mocha.js --parallel "test/*.test.mjs" --timeout 180000` 跑.
- **p6 `flat-tb` 逾時一次**:見 `sgud/state/state.md`〈已知缺口〉;不以放寬逾時或重試掩蓋.
- **派工守門**:Bash 內含 heredoc 字樣(即使只是想看檔尾)與含 `start ` 字樣之 grep 樣式會被主控守門擋下;讀檔用 Read／Grep 工具,查進度檔以 Read.

## 2026-11-13 改經 w-playwright 啟動瀏覽器(排程第 442 項;移除 playwright 直接依賴)

- **結果**:10 個啟動點收斂為 `src/common/launchBrowser.mjs`(內部 `wpw.launchChromium({ headless: true })`);`package.json` 移除 `playwright`、加入 `w-playwright ^1.0.1`;全套 349 → 373 passing(新增 24 案),標準圖 0 張改變(同 playwright-core 1.64.1、同 headless shell 1248,只多守門功能).規則見規則帳本規則 2.
- **修前紅燈不啟動任何瀏覽器**:先裝 w-playwright(保留 playwright)並寫接線測試,以 `PLAYWRIGHT_BROWSERS_PATH` 指向空資料夾跑修前程式——舊站點直接呼叫 `chromium.launch()` 於「Executable doesn't exist」處失敗(尚未起行程),測試依「替身應被呼叫」「選項含守門」轉紅(1 passing、23 failing);修後同指令之 24 案全綠.
- **接線測試寫法**:`wpw.setBrowserTypeForTest({ launch: async (o, next) => … })` 之替身記錄 `o`(w-playwright 合併後之選項)後拋錯,經公開入口 `WFlowchart(inp, { mode, output })` 驅動各產線;替身拋錯依 w-playwright 規則轉為帶 `code: 'E_LAUNCH'` 之 Error,由產線原樣往外(不被產線吞掉或改包).替身拋出含 `Executable doesn't exist at` 之訊息則轉為 `E_BROWSER_MISSING`(替身層不自動安裝).`next()` 以合併後選項走真路徑.必須斷言替身呼叫次數 > 0,否則依賴樹有兩份 w-playwright 或站點繞過時測試空過.
- **逐站點變異**:以暫存腳本(`./tmp/pm-flc/mutate.mjs`,結束即清)把第 k 個 `await launchBrowser()` 改為拋 `E_LAUNCH` 之立即函式(使判別只剩「替身被呼叫」),跑接線測試取 json 報告,還原後以 `git diff -- src | md5sum` 前後相同驗證;單站點紅 1~2 案(p6 兩站點各 1、p9 1、其餘 2),共同啟動點紅 17 案.
- **ESM／CJS 介接**:`import wpw from 'w-playwright'` 得含 7 個函式之物件(w-playwright 之 UMD 主檔 `module.exports` 即該物件);外部化後本套件 UMD 為 `require("w-playwright")`、以 `r.launchChromium(…)` 呼叫,暫存建置＋實渲染 p10 驗證可用.不要把 w-playwright 打包進 dist(須使 playwright-core 精確版本留在 w-playwright).
- **陷阱**:①`npm i` 會把 `package-lock.json` 頂層 `version` 同步為 `package.json` 之版本(本輪 1.0.44 → 1.0.45,非手改);②w-playwright 於 playwright-core 版本 ≠ 內附表即 `E_PW_VERSION`,故規則 1 之瀏覽器換版對照不能只 `npm i --no-save playwright-core@舊版`,須換整個 w-playwright(尚未實跑);③`rg` 於本機僅為殼層函式,`which rg` 查不到不代表不能用.

## 2026-11-09 playwright 升 1.64.1(渲染瀏覽器換版,Chromium 153 → 156)

- **結果**:p9 之 31 案中 20 案(含連線標籤者)比對失敗(151~3872 像素差);暫裝 1.63.0 後 31 案全綠且與標準圖逐像素 0 差(標準圖由舊版產出、渲染位元決定性)→ BROWSER-ONLY,逐張確認後重產該 20 張;其餘 303 張 0 變更;重產後全套 349 passing.處置程序已寫入規則 1.
- **成因**:p9(React Flow)連線標籤為 SVG `text`,以 `getBBox` 量測後置中;Chromium 156 量得之寬高與 153 差 ≤ 1.4 CSS px,標籤底板與字形原點隨之位移 ≤ 0.9 CSS px(整數 DPR 2 下約 1~2 裝置像素).同一行程傾印兩版 DOM 矩形可證:節點、群組、連線路徑 0 變動,只有 `edge-textwrapper`/`edge-textbg`/`edge-text` 及其外層 `edge` 群組之矩形有差;差異像素 100% 落在標籤矩形內.無連線標籤之 11 案 0~2 像素差.
- **做法**:並存兩版不必來回重裝——`npm i --no-save pw_old@npm:playwright@1.63.0` 之別名在同一暫存腳本內各 import 一次;結束後 `npm i --no-audit --no-fund` 修剪並核對 `git diff -- package.json package-lock.json` 與動工前相同.單檔測試只在失敗時回報像素計數,要全案計數與餘裕須用暫存腳本逐案算.
- **陷阱**:mocha `--grep` 傳純字串會被跳脫成字面比對,要用 `"/(a|b|c)$/"` 才是正規式;`UPDATE_BASELINE=1` 下 passing 數即為被重產張數,應與候選數相等.

## 2026-11-09 pixelmatch 升 8(比對度量改變)

- **結果**:`devDependencies.pixelmatch` `^7.2.0` → `^8.0.0`(lock 釘 8.0.0),兩處比對呼叫選項改 `{ threshold: 0.1, includeAA: false, checkerboard: true }`,容差 `MAXDIFF = 60` 不變.升版後全套 349 passing、0 failing;323 張標準圖 0 張失敗、0 張重產.
- **風險預判落空**:323 張中 66 張含半透明像素(alpha 在 0~255 之間;p4 5 張、p5 29 張、p6 32 張,另有 35 張含全透明像素),原預期度量與半透明背景處理兩項都改變會讓一部分比對失敗,實跑全數通過.不能由此推論 8 與 7 計數相同:測試只在計數超過容差時才回報細節,通過者之實際計數未被記錄,故無「餘裕」資料.日後若需知離容差多遠,須另寫暫存腳本逐案算計數,不要改測試.
- **取證不對稱**:`test/snapshot.mjs` 失敗時存 `<案>.new.png`(當次輸出)與 `.diff.png`;`test/p10.test.mjs` 只存 `.diff.png`.p10 之 PNG 失敗要做 7/8 雙算分類時,先重跑取得當次輸出,不可只拿 diff 圖當證據.
- **升度量無須安裝舊版**:全綠時不需暫裝 `pixelmatch7`(`--no-save` 別名);只在有失敗要雙算分類時才裝,用完移除並確認 `package.json`、lock 無殘留(規則 1).
- **`npm install pixelmatch@8.0.0` 副作用**:npm 會把 `package-lock.json` 頂層 `version` 同步為 `package.json` 之版號(本次 1.0.36 → 1.0.37,版號本身未動)、並在 `package.json` 檔尾補換行,diff 內出現屬正常,非改版.
