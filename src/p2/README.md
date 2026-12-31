# p2 — mermaid@11 + ELK 產線

## 技術核心

- **繪圖庫**：mermaid 第 11 版系列（與 p1 之第 10 版系列版本各自獨立鎖定，見 `src/common/cdn.mjs`）+ `@mermaid-js/layout-elk`。兩者皆為 chunk 式 ESM（無 UMD 版可內聯注入），改由 jsDelivr CDN 直接以 ESM `import()` 動態載入：頁內腳本以 `await import('https://cdn.jsdelivr.net/npm/mermaid@11.16.0/dist/mermaid.esm.min.mjs')` 等 jsDelivr 網址載入（相對 chunk import 由 jsDelivr 循同 origin 自動解析）；渲染時需連網存取 CDN。
- **ELK 排版引擎**：啟動前呼叫 `mermaid.registerLayoutLoaders(elk)`，再於 frontmatter（`FM` 常數）中指定 `layout: elk`，使所有圖改由 ELK 演算法自動計算節點/邊位置，取代 mermaid 原生 Dagre。**實測事實**：舊版以 CDN `+esm`（esm.sh 轉換端點）載入 `@mermaid-js/layout-elk` 時，`registerLayoutLoaders` 會靜默失效並悄悄退回 dagre 版面（無錯誤訊息）；改為現行直接載入 jsDelivr 提供之 dist ESM 檔後，才確實套用 ELK 排版。
- **渲染方式**：透過 `mermaid.render('g'+idx, code)` 在頁內取得 SVG 字串，注入 `#box` div，再呼叫 `page.locator('#box svg').screenshot()` 對 SVG 元素精確截圖，回傳 PNG Buffer（不落地寫檔）。
- **解析度**：`browser.newPage({ deviceScaleFactor: 2 })` 讓截圖以 2× 像素密度渲染，輸出圖像像素尺寸為 SVG 邏輯尺寸的兩倍。
- **SVG 尺寸固定**：`renderFig` 內先讀 `viewBox.baseVal` 取 `w`/`h`，若取不到則 fallback 至 `svgEl.getBBox()`，再以 `setAttribute('width', Math.ceil(w))` / `setAttribute('height', Math.ceil(h))` 鎖定尺寸，防止截圖留白。
- **字型**：頁面 body 及 mermaid `themeVariables.fontFamily` 均設為微軟正黑體（`'微軟正黑體','Microsoft JhengHei',sans-serif`），截圖前等待 `document.fonts.ready` 確保字型載入完成。

## 產製原理（資料驅動）

所有邏輯集中於 `translate(data)` 函式，將標準正規化數據轉為 mermaid flowchart DSL 字串。

### 流向（dir）

- 取 `data.dir`，預設 `'TB'`（Top-to-Bottom）。
- `innerDir`（子群組內部方向）= 補方向：`dir` 為 `TB`、`BT` → `innerDir = 'LR'`；`dir` 為 `LR`、`RL` → `innerDir = 'TB'`。

### 節點形狀

- `cls === 'diamond'` → 菱形語法 `{"label"}`（決策節點）。
- 其餘所有 cls → 方形圓角語法 `["label"]`。
- 標籤（節點、菱形、subgraph 標題、邊）一律加引號，並經 `common/mermaidText.mjs` 跳脫（`"` `#` `&` `<` `>` 反引號與反斜線等以實體寫法），照字面顯示；空字串以一個空白代之。

### 群組容器（subgraph）

- 判斷依據：cls 以 `G` 或 `G2` 結尾（如 `blueG`、`greenG2`）且有成員（`common/containers.mjs` 之 `containerIds`）。
- 群組容器輸出為 `subgraph nodeId["label"]` + `direction innerDir` + 遞迴子節點 + `end`；沒有成員之群組輸出為一般節點（群組配色），空的 `subgraph` 不能當邊之端點。
- 群組成員關係由 `nd.group` 欄位指向父群組 id；無 `group` 屬性的節點為頂層節點，遞迴入口為 `topNodes`。
- 嵌套群組：有成員之子群組繼續遞迴展開為內層 `subgraph`（沒有成員者同上，輸出為一般節點），縮排隨遞迴深度加倍（每層 2 個空格）。

### 邊與虛線

- `ed.kind === 'dashed'` → 虛線箭頭 `-.->` ；否則實線箭頭 `-->`。
- 有 `ed.label` → 插入 `|"label"|` 於箭頭中。
- 跨容器邊（from/to 分屬不同 subgraph）直接在 edges 區輸出，mermaid + ELK 自行處理跨界路由，不需額外標記。

### 顏色（classDef）

- 遍歷所有節點的 `cls`，從 `common/palette.mjs` 的 `PALETTE` 取 `fill`、`stroke`、`text`；查無對應 cls 則 fallback 至 `PALETTE.blue`。
- 輸出 `classDef <cls> fill:...,stroke:...,stroke-width:1.5px,color:...;`，再輸出 `class <id1,id2,...> <cls>;` 將同 cls 節點合併至同一 class 行。
- 群組容器的 `stroke-width` 與一般節點同為 `1.5px`（程式碼中 `isGroupCls` 分支現值相同）。

### 視覺後處理（setup 頁內腳本）

渲染後對 DOM 套用強制覆寫：
- 所有 `.edgePaths path`、`path.flowchart-link` 等邊線：`stroke: #333333; stroke-width: 3px`（`!important`）。
- 所有 `marker path`（箭頭）：`fill: #333333; stroke: #333333`。
- 節點 rect/polygon/circle/path：`stroke-width: 2px`。
- cluster（subgraph 框）rect/polygon/path：`stroke: #777; stroke-width: 1.5px`。

### 對外介面

- 產線對外介面為 `genPng(data, opt)` 與 `genSvg(data, opt)`，`data` 為正規化繪圖數據 `{ dir, nodes, edges }`；`genPng` 回傳 `Promise<Buffer>`（PNG），`genSvg` 回傳 standalone SVG 字串（引擎原生輸出，另將頁面 `<style>` 之視覺修正 CSS 內嵌進 SVG 根元素使其脫離頁面仍忠實、`&nbsp;` 正規化為 `&#160;`）；兩者皆自帶瀏覽器生命週期（`launchBrowser()` → 渲染 → `browser.close()`；`launchBrowser()` 見 `src/common/launchBrowser.mjs`，經 w-playwright 啟動），呼叫端不需自行管理 Playwright。
- 統一由 `src/WFlowchart.mjs` 依 `mode === 'p2'` 呼叫，不提供批次流程或落地寫檔行為，是否寫檔、寫至何處由呼叫端決定。

## 自動化機制

### 零魔術數字

p2 產線完全依賴 ELK 演算法自動排版，不手動指定任何節點座標、層距、畫布尺寸。版面計算由 ELK 根據圖結構（節點數、邊數、巢狀群組深度、`dir`/`innerDir`）自行決定。

### 畫布自適應

`renderFig` 在渲染後讀取實際 SVG 尺寸（`viewBox` → `getBBox` fallback），以 `Math.ceil` 取整後寫回 `width`/`height` attribute，使截圖框恰好貼合圖形，不留多餘白邊。

### 單張渲染

`genPng` 每次呼叫各自以 `launchBrowser()`（經 w-playwright）啟動一個新瀏覽器、開一個新 `page`，呼叫 `window.renderFig(code, 0)` 完成單張渲染後，等待 250 ms（`page.waitForTimeout(250)`）確保 SVG 穩定再截圖，最後關閉瀏覽器；多張圖需由呼叫端（如 `WFlowchart.mjs`）逐張呼叫 `genPng`。

### 方向自動取補

`innerDir` 由 `dir` 自動取補（無需逐圖手調），確保子群組在視覺上與父層流向正交，整體排列更清晰。

### 色票統一

classDef 由 `PALETTE` 查表生成，所有產線（pN）共用同一套色票，保證跨產線視覺一致；新增 cls 只需在 palette.mjs 新增一項，產線無需改動。

## 已知限制 / 回退

- **線性鏈可能被橫向拉長**：ELK 對純線性長鏈（無分支、無群組）在 `TB` 方向有時會將節點散佈過寬，標籤換行不受控。
- **subgraph 邊框樣式有限**：mermaid subgraph 邊框不支援 dashed，群組容器視覺區分度依賴填色深淺，複雜巢狀時邊框層次較難辨別。
- **同標籤平行邊重疊**：mermaid + ELK 對同一 from→to 存在多條邊（不同 label）時，邊路徑可能重疊，label 互相遮蔽。
- **跨容器邊路由**：ELK 對穿越多層 subgraph 的邊，有時路由繞行路徑較長，視覺上不夠直觀。
- **無碰撞偵測迴圈**：p2 不含自訂碰撞偵測或間距迭代，全部交給 ELK；若 ELK 版本升級改變排版策略，輸出版面可能有差異。
- **setup 失敗處理**：mermaid/ELK 模組載入或初始化若拋錯，setup 頁內腳本以 `try/catch` 設 `window.__setupErr`，共用之 `drawPage()`（`src/common/drawPage.mjs`）讀到後中止該次渲染，訊息含原因與載入失敗之網址。
- **模組載入之等候上限**：頁內模組以頂層 `await import()` 載入 mermaid/ELK，頁面之 `load` 事件不等它完成，故 `setContent()` 返回時繪圖庫尚未就緒，須另等 `window.__ready` 或 `window.__setupErr`（上限 90 秒）；mermaid 於繪圖中才匯入之 chunk 亦以同一上限為準，逾時即失敗並寫明網址。
