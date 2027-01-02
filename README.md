# w-flowchart
A package for flowchart.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![npm version](http://img.shields.io/npm/v/w-flowchart.svg?style=flat)](https://npmjs.org/package/w-flowchart) 
[![license](https://img.shields.io/npm/l/w-flowchart.svg?style=flat)](https://npmjs.org/package/w-flowchart) 
[![npm download](https://img.shields.io/npm/dt/w-flowchart.svg)](https://npmjs.org/package/w-flowchart) 
[![npm download](https://img.shields.io/npm/dm/w-flowchart.svg)](https://npmjs.org/package/w-flowchart) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-flowchart.svg)](https://www.jsdelivr.com/package/npm/w-flowchart)

## 定位
由節點與連線資料自動佈局產製流程圖PNG與SVG

## 何時用 / 不適用
- 適用:由程式內之節點、連線與群組資料自動佈局,產製放入文件或報告之流程圖
- 適用:批次產圖,輸出 PNG 或 SVG(`opt.output`;`p9` 不支援 SVG)
- 適用:需要比較不同繪圖引擎之版面(`opt.mode` 之 `p1`～`p10`)
- 不適用:讓使用者在畫面上拖拉編輯流程圖請用 `w-flow-vue`
- 不適用:甘特圖請用 `w-ganttchart`,圓形、六邊形與層級樹資訊圖請用 `w-infographic`
- 不適用:無法連外之環境(除 `p5` 外,各產線渲染時由 CDN 載入繪圖庫;預設之 `p10` 亦同)

## API 一覽
<!-- wpt:api:start -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WFlowchart | inp, [inp.dir], inp.nodes, inp.edges, [opt], [opt.mode], [opt.output], [opt.debug], [opt.funLog] | 產製流程圖 PNG |

<!-- wpt:api:end -->

## Installation

### Using npm(ES6 module):
```alias
npm i w-flowchart
```

### 渲染瀏覽器(經 w-playwright 啟動)
本套件以無頭瀏覽器(Playwright 之 Chromium headless shell)渲染,**一律經自有套件 `w-playwright` 啟動**,不直接依賴 `playwright`／`playwright-core`;渲染所用之繪圖庫由 jsDelivr CDN 於頁面內載入,渲染時需連網。

1. **安裝即帶入 playwright-core**(經 w-playwright 之 `dependencies`,精確版本;實裝版號見 `node_modules/playwright-core/package.json` 之 `version`)。不需、也不應另裝 `playwright` 或 `playwright-core`。
2. **受管瀏覽器之取得**:本套件**不自動下載瀏覽器**。首次使用(或離線部署前)以 w-playwright 取得,**不要用 `npx playwright install`**(依賴樹中他版被提升時會下載到不同版本之瀏覽器):
   ```js
   import wpw from 'w-playwright'

   await wpw.ensureChromium() //取得 headless shell(本套件渲染所用)
   ```
   未安裝而渲染時,`WFlowchart()` reject 之 Error 帶 `code: 'E_BROWSER_MISSING'`(訊息附 `ensureChromium` 用法)。
3. **離線**:於可連網之機器以同版 w-playwright 執行 `ensureChromium()`,把 Playwright 之瀏覽器資料夾(Windows 預設 `%LOCALAPPDATA%\ms-playwright` 內之 `chromium_headless_shell-<修訂號>`;修訂號為 `node_modules/playwright-core/browsers.json` 內 `chromium-headless-shell` 之 `revision`)複製至目標機,並以環境變數 `PLAYWRIGHT_BROWSERS_PATH` 指向該資料夾;**此變數須在載入本套件前設定**(Playwright 於模組載入時決定瀏覽器目錄)。此項只涵蓋瀏覽器;繪圖庫仍由 jsDelivr CDN 載入(本套件目前無改用本機來源之選項),渲染時仍需連網。
4. **本套件只用受管之 headless shell,不使用系統之 Google Chrome／Microsoft Edge**,故不需安裝它們。
5. **一律加入之守門參數**:w-playwright 於每次啟動之命令列恰給一個 `--disable-features`(Playwright 預設清單＋`AutofillAiWalletPrivatePasses`＋呼叫端自給者,置於呼叫端 args 之末),並以 `ignoreDefaultArgs` 去掉 Playwright 預設之那一串。原因:Windows 上 Chromium 153 起,每啟動一個新的瀏覽器根行程,即以無效密碼替目前之 Windows 使用者呼叫一次 `LogonUser`(安全性紀錄 4625、錯誤密碼次數 +1,本機原則 10 分鐘內 10 次即鎖定帳號);停用功能 `AutofillAiWalletPrivatePasses` 即不再發生。本套件之使用者不能停用此守門。
6. **不支援之環境**:`PWDEBUG` 為 inspector 模式之值、`SELENIUM_REMOTE_URL` 有值時(會使守門失效),啟動 reject `E_ENV`。
7. **行為變更**(自改經 w-playwright 啟動起):①啟動失敗時 `WFlowchart()` reject 之 Error 帶 w-playwright 之 `code`(`E_BROWSER_MISSING`、`E_LAUNCH`、`E_LAUNCH_TIMEOUT`、`E_ENV`、`E_PW_VERSION`),訊息為固定詞彙,不再是 Playwright 之原訊息(如 `Executable doesn't exist`);②環境變數 `W_PLAYWRIGHT_LOGON_GUARD` 開啟(預設關)時,w-playwright 於啟動非 headless shell 之瀏覽器前檢查錯誤密碼次數;本套件只啟動 headless shell,不受此守門限制;③輸出之 PNG／SVG 不變(改用當時為同版 Playwright、同參數,只多守門功能)。

## 用法
改寫自 `src/WFlowchart.mjs` 之說明範例(換用較少之節點)。
```alias
import fs from 'fs'
import WFlowchart from 'w-flowchart'

//前置條件: 已以w-playwright之ensureChromium()取得受管無頭瀏覽器; 繪圖庫由CDN載入, 執行時須可連網
let inp = {
    dir: 'LR',
    nodes: [
        { id: 'A', label: '收件', cls: 'blue' },
        { id: 'B', label: '審查', cls: 'green' },
        { id: 'C', label: '結案', cls: 'orange' },
    ],
    edges: [
        { from: 'A', to: 'B' },
        { from: 'B', to: 'C', label: '通過' },
    ],
}

let buf = await WFlowchart(inp) //回傳PNG之Buffer; 要SVG字串可給{ output: 'svg' }
fs.writeFileSync('./flowchart.png', buf)
console.log(buf.subarray(1, 4).toString())
// => PNG
```

## Example

```js
import fs from 'fs'
import WFlowchart from 'w-flowchart'

let inp = {
    dir: 'TB',
    nodes: [
        { id: 'A', label: '開始', cls: 'blue' },
        { id: 'G', label: '處理群組', cls: 'greenG' },
        { id: 'B', label: '步驟一', cls: 'green', group: 'G' },
        { id: 'C', title: '服務', items: ['項目一', '項目二'], cls: 'green', group: 'G' },
        { id: 'D', label: '判斷?', cls: 'diamond' },
        { id: 'E', label: '結束', cls: 'orange' },
    ],
    edges: [
        { from: 'A', to: 'B' },
        { from: 'B', to: 'C', label: '呼叫' },
        { from: 'C', to: 'D' },
        { from: 'D', to: 'E', label: '通過' },
        { from: 'D', to: 'B', kind: 'dashed', label: '退回' },
    ],
}

let buf = await WFlowchart(inp) //預設 opt.mode 為 'p10'; 可用 WFlowchart(inp, { mode: 'p3' }) 指定產線('p1'~'p10' 各對應一套繪圖引擎)
fs.writeFileSync('flowchart.png', buf)
// => 產出 flowchart.png

let svg = await WFlowchart(inp, { output: 'svg' }) //輸出 standalone SVG 字串(p1~p8 與 p10 支援; p9 不支援)
fs.writeFileSync('flowchart.svg', svg)
// => 產出 flowchart.svg
```

label 換行行為(p10):label 過寬時會依最大寬度自動斷行(中文於字間、英數於空白/標點,不會攔腰斷字);label 內可用 `\n` 強制換行(節點、群組標題、菱形與邊標籤皆支援),其餘空白照常摺疊。其他產線(p1~p9)之換行行為依各引擎而定。

節點順序與回邊(p10):圖含循環時,以 `nodes` 之順序判定回邊——根層上序在後者指向序在前者之邊(不論是否在環上)視為回邊,其餘沿流向排列;群組以其群組節點在 `nodes` 中之位置參與排序,故群組節點應宣告於它在流程中應出現之處(其上游節點之後)。巢狀群組內部之循環仍由排版引擎自行決定回邊。**行為變更**:含循環且根層有葉節點宣告在某群組節點之前之圖,版面可能與舊版不同(舊版一律把群組排在葉節點之前判定,該葉節點指向群組成員之邊會被畫成反向);不含循環之圖輸出不變。

## Input data

`WFlowchart(inp, opt)` checks `inp` and `opt` once, before any engine is loaded, and never modifies the caller's objects. A rejection is an `Error` with a fixed message that does not contain the given values (it may contain the array index, e.g. `invalid inp.nodes[3].group: must be the id of a group node`).

| Field | Accepted | Otherwise the message is `invalid <field>: …` |
| --- | --- | --- |
| `inp` | plain object with `nodes` and `edges` | `must be an object with nodes and edges` |
| `inp.nodes` | non-empty array | `must be a non-empty array` |
| `inp.edges` | array, may be empty | `must be an array` |
| `inp.nodes[i]`, `inp.edges[i]` | plain object (an instance of a class is not one) | `must be a plain object` |
| `inp.nodes[i].id` | non-empty string or finite number, converted to string (`1` and `'1'` are the same id) | `must be a non-empty string or a finite number`; `must be unique` |
| `inp.nodes[i].group` | absent, or the id of a group node (`cls` ending in `G` or `G2`); groups may nest but not form a cycle | `must be a non-empty string or a finite number`; `must be the id of a group node`; `must not form a containment cycle` |
| `inp.nodes[i].label`, `.title`, `.items[j]` | string or finite number, or absent. `label` is shown when it is given, also next to `title` and `items`. Without `label`, a node shows `title (item1/item2)`, only `title` when there are no `items`, or only `item1/item2` when there is no `title`; without all three it shows nothing | `must be a string or a finite number` |
| `inp.nodes[i].items` | array; any other value counts as absent | — |
| `inp.nodes[i].cls` | palette key of `src/common/palette.mjs`; anything else gets the default look (still a group when it ends in `G` or `G2`) | — |
| `inp.nodes[i].align` | only used by `p10`, on a group node with members: `'top'`, `'center'` or `'bottom'`, the vertical alignment of the members that share a row. With `dir: 'LR'` only `'center'` changes the drawing: it centres the members that share a column. Anything else is `'top'` | — |
| `inp.edges[i].from`, `.to` | the id of a node | `must be a non-empty string or a finite number`; `must be the id of a node` |
| `inp.edges[i].label` | string or finite number, or absent | `must be a string or a finite number` |
| `inp.edges[i].fromSide`, `.toSide` | only used by `p10`: `'L'`, `'R'`, `'T'` or `'B'`, the side on which the edge leaves `from` (`fromSide`) or enters `to` (`toSide`). With anything else, and at a group node with members, the layout chooses the side | — |
| `inp.dir` | `TB` and `LR` in every mode, `BT` and `RL` in every mode except `p3` and `p10`; anything else is `TB` | — |

| Option | Accepted | Default |
| --- | --- | --- |
| `opt.mode` | `'p1'` to `'p10'`, exactly as written | `'p10'` |
| `opt.output` | `'png'` or `'svg'`, exactly as written; `'svg'` together with mode `p9` is rejected with `invalid opt.output: mode p9 supports 'png' only` | `'png'` |
| `opt.debug` | `true` prints a warning when a given option is not accepted and the default is used | `false` |
| `opt.funLog` | function `(msg, { fn, reason, key }) => {}` that receives the warning instead of `console.warn` | `null` |

An option with any other value does not reject the call: the default is used. The warning for an option is given once per process: later calls with the same option do not repeat it.

**A group node without members** (`cls` ending in `G` or `G2`, and no node names it as its `group`) is drawn in every mode as one box in its group colour with its title inside. Edges may start and end at it, and it may itself be a member of another group.

**Labels are always displayed literally.** Node, diamond, group, edge, `title` and `items` texts appear exactly as given in every mode: HTML tags, entities, Markdown and the syntax of the drawing engines are not interpreted and nothing in a label is executed. `\n` still forces a line break where the engine supports it.

Known limit of a single engine:
- `p1` (mermaid 10) cannot draw an edge from a group to itself; the call rejects.

## Render failures

When a drawing cannot be produced, the call rejects with an `Error`. In every mode except `p5` its message is a single line:

`<mode> render failed: <reason> | CDN load failed: <url> (<cause>) | <page error>`

- `<reason>` is the first line of the error that ended the rendering. It comes from the drawing engine, the page or Playwright, so its wording is not fixed.
- `CDN load failed` appears for each drawing library that did not arrive (at most three; the ones that timed out come first). `<cause>` is `timed out`, the network error code, the HTTP status, or `content type text/html` when a web page, such as the login page of a proxy, came back instead of the library.
- `<page error>` is an uncaught error or a `console.error` of the page (at most three). It is left out when there is none.
- Every part is one line of limited length, without stack traces.
- `p5` draws without a browser and loads nothing from the CDN; its call rejects with the original error of the engine, or with the time limit below.

Rendering waits for the drawing libraries for at most 30 seconds (the page load of every mode, and the readiness of `p8`), 90 seconds (`p2`) or 60 seconds (the other modes). The whole drawing, from opening the page to the captured picture (in `p5`, until the engine has returned the drawing), may take at most 10 minutes; after that the call rejects with `<mode> render failed: Timeout 600000ms exceeded.` and the browser or the engine is closed. A failed request that does not stop the drawing, such as an optional style sheet, is not reported. Errors of launching the browser keep the `code` described above.

Closing the browser does not change the result: when it fails, the call still resolves with the finished picture or rejects with the error of the drawing. A browser that does not close within 10 seconds is ended by its process id.

## Breaking changes

### After 1.0.114

| Before | Now | What to do |
| --- | --- | --- |
| `p5` drew with the former npm package of the D2 engine (0.1) | It draws with the package `@d2lang/d2` (0.5), which is installed as a dependency. Boxes have rounded corners, thinner borders and less padding, and edge labels are smaller, so every picture has another size. The targets of a node follow the order of `edges`, from left to right or from top to bottom, unless another order has fewer crossing lines. Drawing takes a fraction of the former time and memory | Compare pictures kept from an earlier version again |
| `p5` could place the label of a curved edge beside its line | The label is on the line | — |
| A drawing of `p5` that never finished kept the call open without limit | The call rejects after 10 minutes, as in the other modes | — |
| `p8` placed the label of an edge that enters, leaves or stays within a group by the position of the nodes: it could be in an empty place, outside the picture, or hidden under a node or another line | The label of every edge is on its own line, above all lines, and moves along it when it would cover a node, an arrowhead or another label | — |
| When closing the browser failed, a finished picture was lost and the error of a failed drawing was replaced; when closing never ended, neither did the call | The call keeps its result, and closing takes a limited time | — |

### After 1.0.113

| Before | Now | What to do |
| --- | --- | --- |
| `p10` showed `title`, or no heading without `title`, when the given `label` was the same text as `title (item1/item2)` or `item1/item2` | The given `label` is shown | Leave out `label` to show `title` and `items` |
| `p8` ignored an edge of a group whose members are all groups when it arranged the drawing | The two ends of the edge are placed one after the other along `dir`, as in the other modes | — |
| An instance of a class was accepted as `inp`, as a node or as an edge | The call rejects with `invalid inp: must be an object with nodes and edges` or, for example, `invalid inp.nodes[0]: must be a plain object` | Give plain objects, e.g. `{ ...item }` |

### After 1.0.112

| Before | Now | What to do |
| --- | --- | --- |
| A group node without members: `p2` and `p6` failed when an edge or another group used it, `p9` failed for nested ones and otherwise drew a dot without its edges, `p7` broke its title after every character, `p2` and `p10` drew the title without a box | Every mode draws one box in the group colour, with the title inside and the edges attached | — |
| `p10` showed `title` instead of `label` when a node with `items` had both | `label` is shown in every mode | Leave out `label` to show `title` and `items` |
| A node with only `items` was blank in every mode except `p10` | It shows `item1/item2` | — |
| `p3` drew a `cls` outside the palette in the colours of its engine | It has the default look, as in the other modes | Use a palette key to get a colour |
| `p2` with `dir: 'BT'` laid out the members of a group in the same direction as the chart | They run across the chart, as with `TB`, `LR` and `RL` | — |
| `p8` with `dir: 'RL'` placed the label of an edge that enters or leaves a group away from that edge, and used the spacing of `TB` | The label is on the edge and the spacing is that of `LR` | — |
| `p7` and `p8` could break a line inside an emoji sequence or a flag | A character made of several code points stays together | — |
| `p6` with `output: 'svg'` turned the private-use character U+E002 of a label into <code>&#124;</code> | The character is kept | — |
| Opened on its own, an SVG of `p7` or `p8` lacked the group titles (`p8` also the node labels), and an SVG of `p3` (edge labels) or `p10` used the default font of the viewer | The texts are shown, in the same font as in the PNG | — |
| A drawing that never finished kept the call and the browser open without limit | The call rejects after 10 minutes in every mode except `p5` | — |
| `p8` with `output: 'svg'` put a web page returned instead of its style sheet, such as the login page of a proxy, into the SVG | The call rejects with `content type text/html` (see above) | — |
| `nodes: [{}]`, `[null]` or `['']` was reported as `invalid inp.nodes: must be a non-empty array` | The message names the item, e.g. `invalid inp.nodes[0].id: must be a non-empty string or a finite number` | Update code that compares messages |

### After 1.0.109

| Before | Now | What to do |
| --- | --- | --- |
| A failed rendering rejected with a different message in each mode; when a drawing library could not be loaded or `p1` failed to draw, the message gave no reason or was only `… is not a function` | In every mode except `p5` the message is `<mode> render failed: <reason>`, followed by the CDN url that failed or timed out (see above) | Update code that compares messages |
| `p2` waited without limit when a part of the engine loaded during the drawing never arrived; `p8` with `output: 'svg'` did so for its style sheet | The call rejects after 90 seconds (`p2`) or 30 seconds (`p8`) | — |

### After 1.0.108

| Before | Now | What to do |
| --- | --- | --- |
| Invalid input gave a different result in each mode: a node whose `group` was unknown or not a group vanished silently, `p5` drew an extra node for an unknown edge endpoint, `p5` kept only the last of two nodes with the same id | The call rejects with a fixed message before any engine is loaded (see the table above) | Give unique ids, let `from` and `to` name existing nodes, let `group` name a group node, remove containment cycles |
| Messages were in Chinese and contained the given value, e.g. `mode[p9] 不支援 svg 輸出, …` | Fixed English messages without the given values | Update code that compares messages |
| An unknown `opt.mode` or `opt.output` string rejected the call; valid ones were trimmed and case-insensitive (`' P3 '`) | An option that is not exactly one of the accepted values means the default (`'p10'`, `'png'`) | Give `opt.mode` and `opt.output` exactly as listed; set `opt.debug` to `true` to see a warning |
| A node without `label` and `title` showed the text `undefined`; other non-string values were passed to the engine | It shows nothing; values that are not strings or finite numbers are rejected | Convert such values to strings before the call |
| Parts of labels were read as markup or engine syntax: for example HTML and entities in `p1` and `p2`, `[ ] \| ; \` in `p3`, `"` or `\` breaking `p5`; in `p1` a label containing `</script>` could run script in the rendering page | Labels are displayed literally | Remove markup from labels; use `\n` for a line break |
| An unknown `cls` reached the engine | It only selects the default look | Use a palette key to get a colour |
| `p4` did not show a node with a blank label, nor its edges | They are drawn | — |
| `p3` drew nodes with the same label (or the same first line) as one box | Every node has its own box | — |

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-flowchart/w-flowchart.html).
