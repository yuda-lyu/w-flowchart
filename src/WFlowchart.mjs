// WFlowchart — 統一產圖入口: 輸入正規化繪圖數據 inp, 產出 PNG 圖
//   inp: 正規化繪圖數據 { dir, nodes, edges }(與繪圖庫無關, 結構同 test/data/*.json; cls 見 common/palette.mjs)
//   opt.mode: 'p1'~'p10', 各對應一套產線(繪圖引擎與佈局各異, 見各 pN/gen.mjs 檔頭說明), 預設 'p10'
//     p1: mermaid(dagre)   p2: mermaid(ELK)     p3: nomnoml         p4: cytoscape(dagre)
//     p5: D2               p6: G6(antv-dagre)   p7: JointJS(dagre)  p8: LogicFlow(dagre)
//     p9: dagre 自寫渲染    p10: ELK 自寫渲染
//   回傳: Promise<Buffer>(PNG)
import getOptReader from 'wsemi/src/getOptReader.mjs'
import { normalizeInput } from './common/normalize.mjs'

// 引擎延遲載入: 各產線依 opt.mode 動態 import(), 使用者只為所選產線付出依賴成本
//   (各 pN 模組層即讀取其繪圖庫 bundle 檔; p5 另載入 @terrastruct/d2 與 sharp, 其上游缺陷不影響其他產線)
const LOADERS = {
    p1: () => import('./p1/gen.mjs'),
    p2: () => import('./p2/gen.mjs'),
    p3: () => import('./p3/gen.mjs'),
    p4: () => import('./p4/gen.mjs'),
    p5: () => import('./p5/gen.mjs'),
    p6: () => import('./p6/gen.mjs'),
    p7: () => import('./p7/gen.mjs'),
    p8: () => import('./p8/gen.mjs'),
    p9: () => import('./p9/gen.mjs'),
    p10: () => import('./p10/gen.mjs'),
}

// svg 輸出: p1/p2/p3/p5/p10 引擎原生輸出 SVG 字串; p7/p8 為 SVG DOM 序列化(樣式已內嵌);
//   p4 經 cytoscape-svg 外掛、p6 經 @antv/g-svg renderer 重繪為 SVG(皆經像素級忠實度驗證);
//   p9 節點為 React Flow 之 HTML DOM, 無忠實 SVG 可產 → 不支援
const SVG_MODES = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p10']

/**
 * 產製流程圖 PNG
 *
 * @param {Object} inp 輸入繪圖數據物件,格式 { dir, nodes, edges },與繪圖引擎無關;不改動呼叫端物件;於載入引擎前檢查一次,不合格者 reject 固定訊息(如 'invalid inp.nodes[3].group: must be the id of a group node');inp、各節點與各邊須為一般物件,類別之實例不收
 * @param {String} [inp.dir='TB'] 輸入佈局方向字串,'TB'(上而下)與 'LR'(左而右)各產線皆支援;'BT'(下而上)與 'RL'(右而左)除 p3、p10 外皆支援,p3、p10 視為 'TB';未給或其他值一律 'TB'
 * @param {Array} inp.nodes 輸入節點陣列(非空),每項為一般節點 { id, label, cls, group? } 或富節點 { id, title, items, cls, group? };id 為非空字串或有限數(一律轉字串,1 與 '1' 為同一 id)且不得重複;cls 為色票鍵(見 src/common/palette.mjs),結尾 G/G2 者為群組容器(沒有成員者畫成一個群組配色之框,可作邊之端點),不在色票者用預設色(藍);group 為所屬群組節點之 id(容器可巢狀,不得成環);label、title 與 items 之元素須為字串或有限數;label 給了即以其為準(含並給 title、items 時),未給時取 '標題 (項1/項2)'、只有 title 者取標題、只有 items 者取 '項1/項2',三者皆未給為空字串;label 過寬會自動斷行,亦可用 '\n' 強制換行(p10 支援,含群組/菱形標籤;其他產線依引擎行為);有成員之群組節點另可給 align,只有 p10 讀取,為同列成員之垂直對齊,可選 'top'、'center'、'bottom',未給或其他值為 'top'(dir 為 'LR' 時只有 'center' 有作用,使同欄成員水平置中)
 * @param {Array} inp.edges 輸入邊陣列(可為空),每項為 { from, to, label?, kind? },from 與 to 須為既有節點之 id,kind 給 'dashed' 為虛線;label 同樣支援 '\n' 強制換行(p10);另可給 fromSide 與 toSide,只有 p10 讀取,為該邊自 from 離開與進入 to 之側,可選 'L'、'R'、'T'、'B',未給或其他值以及端點為有成員之群組時由佈局決定。所有標籤一律照字面顯示,不解讀其中之 HTML、Markdown 或各引擎語法
 * @param {Object} [opt={}] 輸入設定物件,原樣傳遞給產線,預設 {}
 * @param {String} [opt.mode='p10'] 輸入產線模式字串,可選 'p1'~'p10',各對應一套繪圖引擎產線(技術概念見各 src/pN/README.md);未給或不在其內者取預設 'p10',不拋錯(大小寫與空白須相符)
 * @param {String} [opt.output='png'] 輸入輸出格式字串,可選 'png'(回傳 PNG Buffer)或 'svg'(回傳 standalone SVG 字串);未給或不在其內者取預設 'png',不拋錯(大小寫與空白須相符);svg 支援 p1~p8 與 p10,p9(React Flow 之 HTML DOM 渲染)不支援,p9 給 svg 時 reject 'invalid opt.output: mode p9 supports 'png' only'
 * @param {Boolean} [opt.debug=false] 輸入是否輸出警告布林值,須恰為 true 才生效;opt.mode、opt.output 給了而無效因而改用預設時輸出警告(固定詞彙,不含輸入值)
 * @param {Function} [opt.funLog=null] 輸入警告輸出函數,格式為 (msg, { fn, reason, key }) => {},未給或非函數則用 console.warn
 * @returns {Promise} 回傳 Promise,resolve 依 opt.output 回傳 PNG 圖之 Buffer 或 SVG 字串,reject 回傳錯誤訊息;產圖失敗時訊息為 '<產線> render failed: <原因>'(p5 不用瀏覽器,為引擎之原錯誤),繪圖庫載入失敗或逾時者附其 CDN 網址,整張圖以 10 分鐘為限(p5 除外)(見 README〈Render failures〉);渲染用瀏覽器經 w-playwright 啟動(headless shell,不自動安裝,首次使用請先 `await wpw.ensureChromium()`,見 README),啟動失敗時 reject 之 Error 帶 w-playwright 之 code(如受管瀏覽器缺檔為 'E_BROWSER_MISSING')
 * @example
 *
 * import fs from 'fs'
 * import WFlowchart from 'w-flowchart'
 *
 * let inp = {
 *     dir: 'TB',
 *     nodes: [
 *         { id: 'A', label: '開始', cls: 'blue' },
 *         { id: 'G', label: '處理群組', cls: 'greenG' },
 *         { id: 'B', label: '步驟一', cls: 'green', group: 'G' },
 *         { id: 'C', title: '服務', items: ['項目一', '項目二'], cls: 'green', group: 'G' },
 *         { id: 'D', label: '判斷?', cls: 'diamond' },
 *         { id: 'E', label: '結束', cls: 'orange' },
 *     ],
 *     edges: [
 *         { from: 'A', to: 'B' },
 *         { from: 'B', to: 'C', label: '呼叫' },
 *         { from: 'C', to: 'D' },
 *         { from: 'D', to: 'E', label: '通過' },
 *         { from: 'D', to: 'B', kind: 'dashed', label: '退回' },
 *     ],
 * }
 *
 * let buf = await WFlowchart(inp) //預設 mode 'p10'; 可用 WFlowchart(inp, { mode: 'p3' }) 指定產線
 * fs.writeFileSync('flowchart.png', buf)
 * // => 產出 flowchart.png
 *
 * let svg = await WFlowchart(inp, { output: 'svg' }) //輸出 standalone SVG 字串(p9 不支援)
 * fs.writeFileSync('flowchart.svg', svg)
 * // => 產出 flowchart.svg
 */
async function WFlowchart(inp, opt = {}) {
    const rd = getOptReader('w-flowchart', opt)
    const mode = rd.enum('mode', 'p10', Object.keys(LOADERS))
    const output = rd.enum('output', 'png', ['png', 'svg'])
    if (output === 'svg' && !SVG_MODES.includes(mode)) throw new Error(`invalid opt.output: mode ${mode} supports 'png' only`)
    const data = normalizeInput(inp, mode) //唯一之輸入檢查與正規化處(回傳新物件, 不改動呼叫端物件)
    const gen = await LOADERS[mode]() //檢核全過才載入所選產線引擎(延遲載入)
    return await (output === 'svg' ? gen.genSvg : gen.genPng)(data, opt)
}

export default WFlowchart
