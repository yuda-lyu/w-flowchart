# p5 — D2 (Node 端 + sharp) 產線

## 技術核心

- **繪圖庫**：`@d2lang/d2`（JS 包裝 + 內建 WASM 引擎），於 Node 端直接呼叫 `new D2()`，不啟動瀏覽器。
- **載入方式**：純 Node 端套件匯入（`import { D2 } from '@d2lang/d2'`），無 Playwright、無 CDN。
- **D2 instance 生命週期**：`new D2()` 即啟動常駐之工作執行緒（`worker_threads`），未結束者使呼叫端行程無法自然結束，記憶體亦不釋放。故每張圖各建一個，並在 `finally` 以公開之 `dispose()` 結束；`d2` 與 `sharp` 皆於出圖時才載入，匯入本套件不受影響。
- **時限**：一張圖（自建立 D2 至取得 SVG）以 10 分鐘（`DRAW_LIMIT`，同其餘產線）為限，逾時拋 `p5 render failed: Timeout 600000ms exceeded.` 並結束工作執行緒。`dispose()` 會先等引擎載入完成，逾時者可能永遠等不到，故改為直接 `worker.terminate()`。引擎自己之錯誤照原樣拋出。
- **渲染流程**（`d2Svg`）：
  1. `boxWidths(data.nodes)` — 量半形字多之節點之字寬，供指定框寬（見「框寬」）。
  2. `d2.compile({ fs: { index: d2src }, options: baseOpt })` — 把 D2 DSL 字串交給 WASM 版面引擎（dagre），取得 `diagram` 與 `renderOptions`。
  3. `d2.render(res.diagram, res.renderOptions)` — 產生 SVG 字串。
  4. `injectEdgeLabelHalo(svg)` — 使線完整穿過邊標籤，並為標籤文字加白色光暈（見「邊標籤光暈」）。
  5. `snapEdgeLabels(svg)` — 把邊標籤移到所屬之曲線上（見「邊標籤位置」）。
  6. `injectFont(svg)` — 在 SVG 內注入 `<style>` 覆寫 `font-family`（見「字型」）。
  7. `sharp(Buffer.from(svg), { density }).png().toBuffer()` — 由 sharp（底層 librsvg）依系統字型描繪文字、轉成 PNG Buffer。
- **解析度處理**：不使用固定 `deviceScaleFactor`，改為通用公式依 SVG `viewBox` 寬動態推算 `density`（見自動化機制節），讓輸出像素寬落在 1600–2200 px 區間。
- **字型**：不傳自訂字型給 D2，改在 SVG 插入 `<style>` 把全部文字之 `font-family` 覆寫為 `"Microsoft JhengHei","Microsoft YaHei",sans-serif`，由檢視端或 librsvg 以系統安裝之字型描繪。D2 以粗體字型檔表示粗體，換字型後字重不變粗，故另對 `.text-bold` 指定 `font-weight:bold`。
- **框寬**：D2 以內建字型之字寬定框。全形字每字多計約 4 px，中文標籤不溢出；半形字則比描繪字型窄（一般英文約一成，大寫字母約三成），字多時會溢出框外。故一行之半形字比全形字多 `NARROW_MIN`（8）個以上之矩形節點（含沒有成員之群組），由 `boxWidths()` 以 sharp 量描繪字型之實際字寬，以 `width: 字寬 + BOX_PAD`（32）指定框寬；量不到者（全空白、逾數千字）與其餘節點用 D2 之框寬。
- **邊標籤光暈**：D2 以三件東西使標籤處看不到線：全圖共用之遮罩（`<mask id="d2-N">`，線於標籤處中斷）、標籤下之白底矩形（`class="edge-label-wash"`）、標籤文字本身（`class="text"`）。本套件之邊標籤一律為透明底加白色光暈，故 `injectEdgeLabelHalo(svg)` 移除遮罩（連同各邊之引用）與白底矩形，並以 CSS 為 `.text` 加 `paint-order:stroke` 與白色描邊。遮罩須整個移除，不可只清其內容：畫面相同，但 librsvg 逐邊重算整張圖，大圖轉 PNG 要數十秒。線交叉處留小缺口之遮罩（`id` 為 `d2-N-cgM`）為引擎之畫法，保留。
- **邊標籤位置**：D2 以曲線各控制點連成之折線定標籤位置，彎度大者標籤落在線旁數十 px。`snapEdgeLabels(svg)` 把標籤中心移到所屬曲線（`class="connection"` 之路徑，取樣每段 200 點）上離原位置最近之點，以 `transform="translate(…)"` 表示，原座標不變。
- **介面**：`genPng(data, opt)` 為單張渲染函式，回傳值為 PNG Buffer（不寫檔），由 `src/WFlowchart.mjs` 統一調用；`data` 為正規化繪圖數據 `{ dir, nodes, edges }`（caller 已完成 label 衍生）；同結構之 `genSvg(data, opt)` 回傳上列第 6 步之 SVG 字串。
- **升級引擎時**：上列後處理依 D2 輸出之類別名與結構比對，沒有比對到時不報錯而畫面變樣。`test/unit-engineData.test.mjs`、`test/api-edgeLabel.test.mjs`、`test/api-p5Engine.test.mjs`、`test/api-drawn.test.mjs` 各有以真引擎輸出驗證之案，升級後先跑這四檔。

## 產製原理（資料驅動）

### translate(data) 的轉換邏輯

`translate(data, widths)` 將 caller 傳入的正規化繪圖數據（`{ dir, nodes, edges }`）轉成 D2 DSL 字串，`widths` 為 `boxWidths()` 之結果（節點 id → 框寬）：

#### 全域方向

```
direction: <DIR_MAP[data.dir]>
```

`data.dir` 為 `TB / LR / BT / RL`，透過 `DIR_MAP` 對應至 D2 關鍵字 `down / right / up / left`。

#### 節點與群組容器

- **父子關係建立**：掃描 `nodes`，凡有 `nd.group` 欄位者記入 `parentMap`（`nodeId → parentId`）與 `childrenMap`（`parentId → [node]`）。無 `group` 的節點為頂層節點。
- **群組容器**（`isGroupCls(nd.cls)` 為真，即 cls 結尾為 `G` 或 `G2`）：
  - 產生 D2 block（`id: "label" { ... }`），在 block 內設定 `direction`（延用圖的頂層方向）與樣式。
  - 遞迴呼叫 `renderNode` 展開子節點，縮排 +2 空格。
  - `style.bold: true`（群組標題加粗）、`style.font-color` 取自 palette `text` 欄。
- **一般節點**（含 diamond）：同樣產生 block，由 `styLines` 填入 `style.fill`、`style.stroke`；若 `c.shape === 'diamond'` 則補 `shape: diamond`；`widths` 內有者補 `width`。
- **cls 上色**：呼叫 `colorOf(cls)`（查無則回退 `blue`），對應 `common/palette.mjs` 的 `PALETTE` 色票，取 `fill / stroke / text / shape`。

#### 邊

所有邊一律在 DSL 頂層宣告，次序與 `edges` 相反：引擎把先宣告之邊之終點排在同層之後方，倒序後同一起點之各終點即依 `edges` 之次序由左而右（`LR`、`RL` 為由上而下）排列。如此排出之圖有線交叉時，另以 `edges` 之原次序排一次，取交叉較少者（`drawOrdered`；相同者用倒序）；交叉數以引擎於交叉處所留之缺口計。引擎為減少交叉仍可能改變次序。跨群組容器的邊使用 `qualifiedId(nodeId, parentMap)` 遞迴向上追溯，組成 `"父.子"` 完整路徑，讓 D2 正確解析巢狀容器內的子節點引用。

- `ed.kind === 'dashed'`：補 `{ style.stroke-dash: 4 }`。
- `ed.label` 存在時補 `: "label"`。
- 標籤（節點、群組、邊）經 `esc()` 跳脫 `\`、`"`、`$`（避免字串提前結束與 D2 變數展開），換行轉 `\n`。

## 自動化機制

### 版面全通用，無逐圖魔術數字

所有 9 張圖共用同一組通用常數：

| 常數/公式 | 值 / 說明 |
|---|---|
| `layout` | `'dagre'`（所有圖一致） |
| `pad` | `40`（D2 四邊留白，單位 px，SVG 空間） |
| `themeID` | `0`（D2 預設主題，所有圖一致） |
| `density` 公式 | `96 × clamp(1.4, 2.4, 1700 / viewBoxWidth)` |

### density 動態推算

渲染完 SVG 後，以正規表達式取出 `viewBox="0 0 W H"` 的寬度 `W`，代入：

```
density = 96 * Math.min(2.4, Math.max(1.4, 1700 / W))
```

- `W` 越小（節點少、圖緊湊）→ density 趨近 2.4（放大），確保輸出不糊。
- `W` 越大（節點多、圖寬）→ density 趨近 1.4（縮小），避免輸出過大。
- `W` 無法取得時回退 `1000`。
- 輸出像素寬大致落在 **1600–2200 px**。

此公式取代舊版逐圖手調 scale 或固定 `deviceScaleFactor`，對全部 9 張圖自動適應。

### 字型注入（自動覆寫，非逐圖設定）

`injectFont(svg)` 自動在 SVG 頂層插入 style 區塊，注入點邏輯：若 SVG 已含 `<style`，則插在首個 `<style` 之前；否則插在根元素開頭 `>` 之後。無需對各圖個別處理。

## 已知限制 / 回退

- **無碰撞偵測與自動間距迴圈**：版面全部由 dagre 排定，不另行疊代調整間距，節點密集時可能重疊或擠壓。
- **線性鏈被拉長**：dagre 對純線性鏈（無分支）傾向垂直拉伸，圖面縱橫比可能不理想。
- **平行邊重疊**：同一對節點若有兩條方向相同的邊（含同標籤平行邊），D2/dagre 可能使其重疊，難以區分。
- **字型倚賴系統安裝的 Microsoft JhengHei**：移至無此字型的環境時中文渲染可能退化為 sans-serif 備援。
- **線可能劃過群組之標題**：有成員之群組，標題畫在框之上方中央，dagre 排邊時不避開它；終點在標題正下方之直線，其箭頭可能停在標題上緣。
- **有成員之群組依成員定框**：標題比成員寬者，向框之左右突出。
- **無自動裁切貼邊**：`pad: 40` 為固定四邊留白，不會依內容動態裁切。
- **群組容器巢狀深度**：D2 DSL 支援巢狀 block，但 dagre 版面引擎對三層以上深度巢狀的排版品質未有保證。
