// p5 — D2(Node 端) 產線 adapter(資料驅動)
//   genPng(data): 正規化繪圖數據 → 轉 D2 DSL → @d2lang/d2 算 SVG → sharp 轉 PNG Buffer
//   版面通用化: dir 取自數據; density 依 SVG viewBox 寬自動推算, 無逐圖魔術數字。
//
//   字型: 不傳自訂字型給 D2, 框寬用其內建之字寬(中日韓文字以全形計); 描繪則於 SVG 注入 font-family 覆寫,
//   以系統「Microsoft JhengHei」畫出(PNG 由 librsvg 即 sharp 轉出)。半形字多之節點另指定框寬(見 boxWidths)。
// @d2lang/d2 與 sharp 為本產線專屬重依賴, 於函式內動態載入(延遲載入):
//   模組層載入會令「僅用其他產線」的使用者也付出載入成本, 且 d2 上游缺陷會連帶影響其他產線
import pm2resolve from 'wsemi/src/pm2resolve.mjs'
import { colorOf, isGroupCls } from '../common/palette.mjs'
import { containerIds } from '../common/containers.mjs'
import { createQid } from '../common/qid.mjs'

// ── 字型注入 ────────────────────────────────────────────────────────────────
const FONT_FAMILY = `"Microsoft JhengHei","Microsoft YaHei",sans-serif`
const FONT_OVERRIDE = `<style>text,.text-bold,.text-italic,.text-underline,tspan{font-family:${FONT_FAMILY} !important;}.text-bold{font-weight:bold !important;}</style>`
function injectFont(svg) {
    // 全圖中文字型統一: 將 SVG 內所有 font-family 宣告(CSS rule 與屬性值)一律改成 Microsoft JhengHei。
    //   僅靠 text{} CSS 蓋不過 D2 對粗體/容器標題等所用 class(如 .text-bold)之字型(class 特異度較高),
    //   故直接覆寫所有 font-family 值, 再加 !important 覆寫保險。
    //   只改標記與 <style> 區塊, 不改文字節點(標籤文字含 "font-family:" 者照原樣)
    svg = svg.replace(/<style\b[\s\S]*?<\/style>|<[^>]*>/g, (m) => m
        .replace(/font-family\s*:\s*[^;}<]+/gi, `font-family:${FONT_FAMILY}`)
        .replace(/font-family\s*=\s*"[^"]*"/gi, `font-family="${FONT_FAMILY}"`))
    const idx = svg.indexOf('<style')
    if (idx >= 0) return svg.slice(0, idx) + FONT_OVERRIDE + svg.slice(idx)
    const p = svg.indexOf('>')
    return svg.slice(0, p + 1) + FONT_OVERRIDE + svg.slice(p + 1)
}

// ── 邊標籤光暈注入(全域修正 A) ────────────────────────────────────────────────
// D2 對有標籤之邊, 以三件東西使標籤處看不到線:
//   (1) 全圖共用之遮罩 <mask id="d2-N">, 線於標籤處中斷  (2) 標籤下之白底矩形 class="edge-label-wash"  (3) 標籤文字 class="text"
// 各產線之邊標籤一律為透明底加白色光暈(common/palette.mjs 之 EDGE), 故移除 (1)(2) 使線完整穿過, 並為 (3) 加光暈。
//   遮罩連同各邊之引用整個移除: 只清其內容者畫面相同, 但轉 PNG 時逐邊重算整張圖, 大圖要數十秒
//   交叉處留缺口之遮罩(id 為 d2-N-cgM)不動
// 節點與群組之標題為 class="text-bold", 不受影響。
const EDGE_HALO_STYLE = `<style>.text{paint-order:stroke;stroke:#ffffff;stroke-width:3.5px;}</style>`
function injectEdgeLabelHalo(svg) {
    svg = svg
        .replace(/<mask id="d2-\d+"[\s\S]*?<\/mask>/g, '')
        .replace(/ mask="url\(#d2-\d+\)"/g, '')
        .replace(/<rect\b[^>]*\bclass="edge-label-wash\b[^>]*>/g, '')
    // 在第一個 <style 之前注入光暈 CSS
    const idx = svg.indexOf('<style')
    if (idx >= 0) return svg.slice(0, idx) + EDGE_HALO_STYLE + svg.slice(idx)
    const p = svg.indexOf('>')
    return svg.slice(0, p + 1) + EDGE_HALO_STYLE + svg.slice(p + 1)
}

// ── 邊標籤移到線上 ───────────────────────────────────────────────────────────
// D2 以曲線各控制點連成之折線定標籤位置, 彎度大者標籤落在線旁數十 px; 移到曲線上離原位置最近之點。
// 有標籤之邊為 <path d="M x y C …" … class="connection …"/>(交叉處留缺口者外包一層 <g mask>)後接 <text x y … font-size:Npx>。
const EDGE_LABEL = /(<path d="(M [^"]*)"[^>]*\bclass="connection\b[^>]*>(?:<\/g>)?)<text x="(-?[\d.]+)" y="(-?[\d.]+)"([^>]*\bfont-size:([\d.]+)px[^>]*>[\s\S]*?<\/text>)/g
const CURVE_STEPS = 200
// 路徑(M 後接 C 或 L)上離 (x, y) 最近之取樣點
function nearestOnPath(d, x, y) {
    let best = [x, y]
    let dist = Infinity
    let p = null
    for (const [, cmd, args] of d.matchAll(/([A-Z])([^A-Z]*)/g)) {
        const v = args.trim().split(/[\s,]+/).map(Number)
        const c = [...(p || v.slice(0, 2)), ...v]
        for (let i = 0; i <= CURVE_STEPS; i++) {
            const t = i / CURVE_STEPS
            // 各控制點之權重: 曲線(C)為三次貝茲, 其餘為直線
            const w = cmd === 'C' ? [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3] : [1 - t, t]
            const q = [0, 1].map((k) => w.reduce((a, r, j) => a + r * c[j * 2 + k], 0))
            const r = Math.hypot(q[0] - x, q[1] - y)
            if (r < dist) [best, dist] = [q, r]
        }
        p = v.slice(-2)
    }
    return best
}
function snapEdgeLabels(svg) {
    return svg.replace(EDGE_LABEL, (m, path, d, x, y, rest, size) => {
        // 文字中心: 首行基線往上約 0.35 字高, 多行(tspan 之 dy 為行距)再往下移一半
        const rows = [...rest.matchAll(/\bdy="([\d.]+)"/g)].reduce((a, v) => a + Number(v[1]), 0)
        const center = [Number(x), Number(y) - 0.35 * Number(size) + rows / 2]
        const move = nearestOnPath(d, ...center).map((v, i) => Math.round((v - center[i]) * 10) / 10)
        return `${path}<text transform="translate(${move.join(' ')})" x="${x}" y="${y}"${rest}`
    })
}

// ── D2 escape(雙引號字串): \ 與 " 先跳脫; $ 避免 D2 變數展開; 字面換行轉 \n 逸出序列(D2 雙引號字串不允許字面換行) ──
const esc = (s) => s.replace(/[\\"$]/g, '\\$&').replace(/\n/g, '\\n')

// ── D2 方向映射：標準數據 dir → D2 direction 關鍵字 ─────────────────────────
const DIR_MAP = { TB: 'down', LR: 'right', BT: 'up', RL: 'left' }

// ── 半形字多之節點之框寬 ─────────────────────────────────────────────────────
// D2 以內建字型之字寬定框, 描繪字型之半形字較寬(一般英文多約一成, 大寫字母多約三成), 字多時差額超過內距而溢出框外;
// 全形字則相反(D2 每字多計約 4px), 兩者相抵。故一行之半形字比全形字多 NARROW_MIN 個以上之矩形節點(含沒有成員之群組),
// 以描繪字型(粗體 16px)實量字寬, 框寬指定為字寬加左右內距; 其餘用 D2 之框寬。
const NARROW_MIN = 8
const BOX_PAD = 32
const WIDE_CHAR = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/g // 全形字(中日韓)
const TEXT_FONT = 'Microsoft JhengHei, Microsoft YaHei, sans-serif Bold 16'
async function boxWidths(nodes) {
    const widths = new Map()
    const isNarrow = (label) => label.split('\n').some((line) => {
        const n = line.replace(WIDE_CHAR, '').length
        return n - (line.length - n) >= NARROW_MIN
    })
    const containers = containerIds(nodes) // 有成員之群組依成員定框, 不能指定; 沒有成員者同一般節點
    const targets = nodes.filter((nd) => !containers.has(nd.id) && colorOf(nd.cls).shape !== 'diamond' && isNarrow(nd.label))
    if (!targets.length) return widths
    const { default: sharp } = await import('sharp')
    for (const nd of targets) {
        const text = nd.label.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]) // 引擎以標記語法解讀
        // 全空白或逾數千字者量不到, 用 D2 之框寬
        const r = await pm2resolve(() => sharp({ text: { text, font: TEXT_FONT, dpi: 72 } }).metadata())()
        if (r.state === 'success') widths.set(nd.id, r.msg.width + BOX_PAD)
    }
    return widths
}

// ── 樣式區塊：依 cls 從 palette 取色，群組加 bold ─────────────────────────────
function styLines(cls, isGroup) {
    const c = colorOf(cls)
    const lines = []
    lines.push(`  style.fill: "${c.fill}"`)
    lines.push(`  style.stroke: "${c.stroke}"`)
    if (c.text && (isGroup || cls === 'done')) lines.push(`  style.font-color: "${c.text}"`)
    if (isGroup) lines.push(`  style.bold: true`)
    if (c.shape === 'diamond') lines.push(`  shape: diamond`)
    return lines
}

// ── 取節點在 D2 中的完整路徑(用於邊的 from/to 引用) ────────────────────────
// D2 巢狀容器中子節點須以 "父.子" 表示；遞迴向上追溯直到頂層。
function qualifiedId(nodeId, parentMap, qid) {
    const parts = []
    let cur = nodeId
    while (cur) {
        parts.unshift(cur)
        cur = parentMap.get(cur)
    }
    return parts.map(qid).join('.')
}

// ── 遞迴產生 D2 區塊：容器（群組）巢狀展開 ────────────────────────────────────
// childrenMap: Map parentId → [node, ...]
// parentMap: Map nodeId → parentId
function renderNode(nd, childrenMap, parentMap, dataDir, indent, qid, widths) {
    const pad = ' '.repeat(indent)
    const isGroup = isGroupCls(nd.cls)
    const lines = []

    if (isGroup) {
        // 群組容器：開 block，在內部設 direction + style，再遞迴展開子節點
        lines.push(`${pad}${qid(nd.id)}: "${esc(nd.label)}" {`)
        // 若群組本身有子節點，為其設定方向（延用圖的頂層方向）
        const kids = childrenMap.get(nd.id) || []
        if (kids.length > 0) {
            lines.push(`${pad}  direction: ${DIR_MAP[dataDir]}`)
        }
        for (const sl of styLines(nd.cls, true)) {
            lines.push(`${pad}${sl}`)
        }
        if (widths.has(nd.id)) lines.push(`${pad}  width: ${widths.get(nd.id)}`)
        for (const kid of kids) {
            lines.push(renderNode(kid, childrenMap, parentMap, dataDir, indent + 2, qid, widths))
        }
        lines.push(`${pad}}`)
    } else {
        // 一般節點（含 diamond）
        lines.push(`${pad}${qid(nd.id)}: "${esc(nd.label)}" {`)
        for (const sl of styLines(nd.cls, false)) {
            lines.push(`${pad}${sl}`)
        }
        if (widths.has(nd.id)) lines.push(`${pad}  width: ${widths.get(nd.id)}`)
        lines.push(`${pad}}`)
    }

    return lines.join('\n')
}

// ── translate：標準數據 → D2 DSL 字串 ─────────────────────────────────────────
// 邊一律在頂層宣告，跨群組時用完整路徑（parent.child）讓 D2 正確解析。widths: 指定框寬之節點(見 boxWidths)。
function translate(data, widths) {
    const qid = createQid() // D2 保留字(top/left/style/label/shape 等)不可作識別子 → 一律加前綴消歧

    // 建立 parentMap（nodeId → parentId） 與 childrenMap（parentId → [node]）
    const parentMap = new Map()
    const childrenMap = new Map()
    for (const nd of data.nodes) {
        if (nd.group) {
            parentMap.set(nd.id, nd.group)
            if (!childrenMap.has(nd.group)) childrenMap.set(nd.group, [])
            childrenMap.get(nd.group).push(nd)
        }
    }

    // 找出頂層節點（無 group 的節點）
    const topNodes = data.nodes.filter(nd => !nd.group)

    const blocks = []

    // 全域方向
    blocks.push(`direction: ${DIR_MAP[data.dir]}`)

    // 頂層節點（含群組容器）
    for (const nd of topNodes) {
        blocks.push(renderNode(nd, childrenMap, parentMap, data.dir, 0, qid, widths))
    }

    // 邊：全部在頂層，跨層路徑用 qualifiedId 展開
    for (const ed of data.edges) {
        const src = qualifiedId(ed.from, parentMap, qid)
        const dst = qualifiedId(ed.to, parentMap, qid)
        let s = `${src} -> ${dst}`
        if (ed.label) s += `: "${esc(ed.label)}"`
        if (ed.kind === 'dashed') s += ` { style.stroke-dash: 4 }`
        blocks.push(s)
    }

    return blocks.join('\n\n')
}

// ── 渲染 ───────────────────────────────────────────────────────────────────
// pad=40 與 themeID=0 為通用常數，對所有 9 張圖一致；無逐圖數值。
const baseOpt = { layout: 'dagre', pad: 40, themeID: 0 }

// 單張圖之上限(毫秒; 值與理由同 common/drawPage.mjs): 引擎卡住時結束其工作執行緒並拋錯
const DRAW_LIMIT = 600000

// ── 邊之次序 ─────────────────────────────────────────────────────────────────
// 引擎把先宣告之邊之終點排在同層之後方, 故以倒序交給引擎, 同一起點之各終點即依 edges 之次序由左而右(LR、RL 為由上而下)。
// 次序會影響線之交叉: 倒序者有交叉時另以原次序排一次, 取交叉較少者(相同者用倒序)。引擎於每處交叉留一缺口(遮罩 d2-N-cgM), 以其數計。
const CROSSING = /<mask id="d2-\d+-cg\d+"/g
const crossings = (svg) => (svg.match(CROSSING) || []).length
async function drawOrdered(data, draw) {
    const svg = await draw({ ...data, edges: [...data.edges].reverse() })
    const n = crossings(svg)
    if (!n) return svg
    const given = await draw(data)
    return crossings(given) < n ? given : svg
}

// ── 單張渲染核心：正規化繪圖數據 → 後處理完成之 SVG 字串 ──────────────────────
// data 為入口 normalize.mjs 之輸出（{ dir, nodes, edges }）。limit: 自載入引擎至取得 SVG 之上限(毫秒; 產線用預設值)
// D2 建構時即起常駐之工作執行緒, 未結束則 caller 程序無法自然結束, 且其記憶體不釋放；故逐次建立並於 finally 結束。
export async function d2Svg(data, limit = DRAW_LIMIT) {
    const { D2 } = await import('@d2lang/d2')
    const widths = await boxWidths(data.nodes)
    const d2 = new D2()
    let timer
    let isLate = false
    const late = new Promise((resolve, reject) => {
        timer = setTimeout(() => {
            isLate = true
            reject(new Error(`p5 render failed: Timeout ${limit}ms exceeded.`))
        }, limit)
    })
    const draw = async (v) => {
        const res = await d2.compile({ fs: { index: translate(v, widths) }, options: baseOpt })
        return await d2.render(res.diagram, res.renderOptions)
    }
    try {
        return injectFont(snapEdgeLabels(injectEdgeLabelHalo(await Promise.race([drawOrdered(data, draw), late])))) // 較晚之拒絕由 race 接住, 不成為未處理之拒絕
    }
    finally {
        clearTimeout(timer)
        // dispose() 會先等引擎載入完成: 逾時者可能永遠等不到, 已建立工作執行緒時直接結束它
        if (isLate && d2.worker) await d2.worker.terminate()
        else await d2.dispose()
    }
}

// ── 單張渲染 → PNG Buffer ────────────────────────────────────────────────────
export async function genPng(data, opt = {}) {
    const { default: sharp } = await import('sharp')
    const svg = await d2Svg(data)
    // density 通用公式：依 SVG viewBox 寬推算，讓輸出寬約落在 1600–2200px
    const m = svg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/)
    const w = m ? parseFloat(m[1]) : 1000
    const density = 96 * Math.min(2.4, Math.max(1.4, 1700 / w))
    return await sharp(Buffer.from(svg), { density }).png().toBuffer()
}

// ── 單張渲染 → SVG 字串（D2 引擎原生輸出 + 光暈/字型後處理） ───────────────────
export async function genSvg(data, opt = {}) {
    return await d2Svg(data)
}
