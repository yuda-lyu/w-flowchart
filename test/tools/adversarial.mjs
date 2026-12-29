// 對抗案例(標籤 × 位置、識別字 × 位置、結構)之共用定義; 每條產線一個測試檔(test/api-adv-<mode>.test.mjs)呼叫 defineAdversarial(mode)
// 判定(spec): 標籤一律照字面顯示 — 產出 SVG(p9 為頁內 DOM)取得之文字內容等於輸入之標籤(換行與空白之既有處理除外), 輸入內容不被當成程式或標記;
//   任何合法之識別字與色票鍵皆不使節點消失或重複; 各結構之節點與邊標籤皆畫出
// 一律經公開入口 WFlowchart(data, { mode, output }) 渲染; 整組渲染失敗(任一案打斷整張圖)時對半拆分重畫, 使失敗歸到個別案
import assert from 'assert'
import wpw from 'w-playwright'
import { cdn, installCdn } from './cdn.mjs'
import WFlowchart from '../../src/WFlowchart.mjs'

installCdn()

export const LABELS = ['say "hi"', 'it\'s', '`tick`', '[x]', '{x}', '(x)', 'a|b', 'a;b', 'a#b', '#35;', '&amp;', '&lt;', '<b>x</b>',
    // eslint-disable-next-line no-template-curly-in-string -- 標籤樣本本就含 ${
    '</script><img src=x onerror="window.__xss=1">', '</script><img src=x onerror=window.__xss=1>', '$x', '${x}', 'line1\nline2', 'back\\\\slash', '%% c', 'a-->b', '<x', '#lead', '[', ']', '|', '\\', '', '   ',
    '\u{E000}0\u{E001}[|]\u{E002}'] // 私用區字元(部分產線以之為佔位字)

export const IDS = ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf', 'prototype', 'end', 'click', 'style', 'label',
    'a b', '中文', 'a-b', 'a.b', 'a:b', 'a_b', 'a+b', 1, '2', 'root', 'e0', 'e0_ps', 'default', 'class', 'subgraph', 'graph', 'linkStyle', 'direction', 'length']

export const LABEL_POSITIONS = ['node', 'diamond', 'group', 'edge', 'title', 'items']
export const ID_POSITIONS = ['node', 'group', 'cls', 'clsG']

// 去空白(含 nbsp)與清單項目符號(換行與空白之既有處理除外)
const strip = (s) => String(s).replace(/[\s•]/g, '')

function buildLabels(pos, idxs) {
    const nodes = []
    const edges = []
    const chain = (p) => idxs.slice(1).forEach((i, k) => edges.push({ from: `${p}${idxs[k]}`, to: `${p}${i}` }))
    for (const i of idxs) {
        const l = LABELS[i]
        if (pos === 'node') nodes.push({ id: `k${i}`, label: l, cls: 'blue' })
        else if (pos === 'diamond') nodes.push({ id: `k${i}`, label: l, cls: 'orange' })
        else if (pos === 'group') nodes.push({ id: `g${i}`, label: l, cls: 'blueG' }, { id: `c${i}`, label: `c${i}`, cls: 'blue', group: `g${i}` })
        else if (pos === 'edge') {
            nodes.push({ id: `a${i}`, label: `a${i}`, cls: 'blue' }, { id: `b${i}`, label: `b${i}`, cls: 'blue' })
            edges.push({ from: `a${i}`, to: `b${i}`, label: l })
        }
        else if (pos === 'title') nodes.push({ id: `k${i}`, title: l, items: [`it${i}`], cls: 'blue' })
        else nodes.push({ id: `k${i}`, title: `T${i}`, items: [l], cls: 'blue' })
    }
    if (pos === 'group') chain('c')
    else if (pos !== 'edge') chain('k')
    return { dir: 'LR', nodes, edges }
}

// 第 i 個標籤於該位置應出現之文字(p10 之富節點標題與項目分列顯示, 其餘產線為「標題 (項目)」)
function expectedTexts(mode, pos, i) {
    const l = LABELS[i]
    if (pos === 'title') return mode === 'p10' ? [l, `it${i}`] : [l ? `${l} (it${i})` : `it${i}`] // 標題為空者只顯示項目
    if (pos === 'items') return mode === 'p10' ? [`T${i}`, l] : [`T${i} (${l})`]
    return [l]
}

function shows(units, e) {
    const s = strip(e)
    if (!s) return true
    if (units.includes(s)) return true
    for (let i = 0; i < units.length; i++) { // 折行: 連續單元串接等於標籤
        let t = ''
        for (let j = i; j < units.length && t.length < s.length; j++) t += units[j]
        if (t === s) return true
    }
    const lines = e.split('\n').map(strip).filter(Boolean) // 多行: 各行分列
    return lines.length > 1 && lines.every((x) => units.includes(x))
}

function buildIds(pos, idxs) {
    const nodes = []
    const edges = []
    for (const i of idxs) {
        const id = IDS[i]
        if (pos === 'node') nodes.push({ id, label: `L${i}`, cls: 'blue' })
        else if (pos === 'group') nodes.push({ id, label: `G${i}`, cls: 'blueG' }, { id: `c${i}`, label: `L${i}`, cls: 'blue', group: id })
        else if (pos === 'cls') nodes.push({ id: `n${i}`, label: `L${i}`, cls: String(id) })
        else nodes.push({ id: `g${i}`, label: `G${i}`, cls: `${id}G` }, { id: `c${i}`, label: `L${i}`, cls: 'blue', group: `g${i}` })
    }
    const end = (i) => pos === 'node' ? IDS[i] : (pos === 'cls' ? `n${i}` : `c${i}`)
    idxs.slice(1).forEach((i, k) => edges.push({ from: end(idxs[k]), to: end(i), ...(pos === 'node' ? { label: `E${i}` } : {}) }))
    return { dir: 'LR', nodes, edges }
}

const N = (id, o = {}) => ({ id, label: `L-${id}`, cls: 'blue', ...o })
const G = (id, o = {}) => ({ id, label: `L-${id}`, cls: 'blueG', ...o })
export const STRUCTS = {
    '空群組': { nodes: [G('g'), N('a'), N('b')], edges: [{ from: 'a', to: 'b', label: 'E1' }] },
    '三層巢狀群組': { nodes: [G('g1'), G('g2', { group: 'g1' }), G('g3', { group: 'g2' }), N('a', { group: 'g3' }), N('b')], edges: [{ from: 'a', to: 'b', label: 'E1' }] },
    '孤立節點': { nodes: [N('a'), N('b'), N('c')], edges: [{ from: 'a', to: 'b', label: 'E1' }] },
    '自我迴圈之邊': { nodes: [N('a'), N('b')], edges: [{ from: 'a', to: 'a', label: 'E1' }, { from: 'a', to: 'b', label: 'E2' }] },
    '重複之邊(標籤不同)': { nodes: [N('a'), N('b')], edges: [{ from: 'a', to: 'b', label: 'E1' }, { from: 'a', to: 'b', label: 'E2' }] },
    '只有一個節點': { nodes: [N('a')], edges: [] },
    'edges 為空陣列': { nodes: [N('a'), N('b'), G('g'), N('c', { group: 'g' })], edges: [] },
    '邊之端點為群組': { nodes: [G('g'), N('a', { group: 'g' }), N('b')], edges: [{ from: 'g', to: 'b', label: 'E1' }] },
    '邊之端點為空群組': { nodes: [N('a'), G('g'), N('b')], edges: [{ from: 'a', to: 'g', label: 'E1' }, { from: 'g', to: 'b', label: 'E2' }] },
    '群組內只有空群組且皆為邊之端點': { nodes: [N('a'), G('p'), G('q', { group: 'p' }), G('r', { group: 'q' }), N('b')], edges: [{ from: 'a', to: 'p', label: 'E1' }, { from: 'r', to: 'b', label: 'E2' }] },
    '空群組之自我迴圈': { nodes: [G('g'), N('a')], edges: [{ from: 'g', to: 'g', label: 'E1' }, { from: 'a', to: 'g', label: 'E2' }] },
    '群組之自我迴圈': { nodes: [G('g'), N('a', { group: 'g' })], edges: [{ from: 'g', to: 'g', label: 'E1' }] },
    '只有一個群組': { nodes: [G('g')], edges: [] },
    '空白標籤之節點': { nodes: [N('a'), N('b'), N('c', { label: '' }), N('d', { label: '' }), N('e', { label: ' ' })], edges: [{ from: 'a', to: 'c', label: 'E1' }, { from: 'b', to: 'd', label: 'E2' }, { from: 'b', to: 'e', label: 'E3' }] },
    '數字與數字字串混用': { nodes: [N(1), N('2'), N(3, { cls: 'blueG' }), N(4, { group: '3' })], edges: [{ from: '1', to: 2, label: 'E1' }, { from: 2, to: '4', label: 'E2' }] },
}

// 引擎本身不支援之結構(改前程式同樣失敗; 報告列〈需主控裁示〉)
const KNOWN = { p1: { '群組之自我迴圈': 'mermaid 10.9.6 之 dagre 佈局無法畫 subgraph 之自我迴圈' } }

export const CYCLES = {
    '群組互相包含': [G('a', { group: 'b' }), G('b', { group: 'a' })],
    '群組包含自己': [G('a', { group: 'a' })],
}

export function defineAdversarial(mode) {
    let parser = null
    let mark = 0
    let captured = []

    // 引擎頁於關閉前取頁內旗標、img 數與(p9)DOM 文字
    async function render(data) {
        captured = []
        const restore = wpw.setBrowserTypeForTest({
            launch: async (o, next) => {
                const b = await next()
                const close = b.close.bind(b)
                b.close = async (...a) => {
                    for (const p of b.contexts().flatMap((c) => c.pages())) {
                        captured.push(await p.evaluate(() => ({
                            xss: !!window.__xss,
                            imgs: document.querySelectorAll('img').length,
                            dom: Array.from(document.querySelectorAll('.react-flow__node, .react-flow__edge-text'), (e) => e.textContent),
                        })))
                    }
                    return close(...a)
                }
                return b
            },
        })
        let res
        try {
            res = await WFlowchart(data, { mode, output: mode === 'p9' ? 'png' : 'svg' })
        }
        catch (err) {
            const bad = captured.some((c) => c.xss) ? ['引擎頁執行了標籤內之程式'] : [] // 渲染失敗時之頁面亦可能已執行
            return { err: String(err.message).replace(/\s+/g, ' ').slice(0, 300), units: [], bad }
        }
        finally {
            restore()
        }
        const bad = []
        if (captured.some((c) => c.xss)) bad.push('引擎頁執行了標籤內之程式')
        if (captured.some((c) => c.imgs > 0)) bad.push('引擎頁把標籤當標記解析(出現 img)')
        if (mode === 'p9') return { units: captured.flatMap((c) => c.dom).map(strip).filter(Boolean), bad }
        const r = await parser.page.evaluate(async (svg) => {
            window.__xss = undefined
            const xmlErr = new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror')
            const host = document.getElementById('r')
            host.innerHTML = svg
            const els = host.querySelectorAll('img, script').length
            await new Promise((resolve) => setTimeout(resolve, 30))
            const units = []
            for (const el of host.querySelectorAll('text, foreignObject')) {
                if (el.closest('defs, desc, style')) continue
                if (el.tagName === 'text' && el.closest('foreignObject')) continue
                const c = el.cloneNode(true)
                c.querySelectorAll('[fill-opacity="0"], .v-empty-line').forEach((h) => h.remove()) // 引擎對空白行之隱形佔位字
                units.push(c.textContent)
            }
            host.innerHTML = ''
            return { units, els, xss: !!window.__xss, xmlErr: xmlErr ? xmlErr.textContent.slice(0, 200) : '' }
        }, res)
        if (r.xss) bad.push('SVG 內含可執行之內容')
        if (r.els > 0) bad.push('SVG 內含 img 或 script 元素')
        if (r.xmlErr) bad.push('SVG 非合法 XML: ' + r.xmlErr)
        return { units: r.units.map(strip).filter(Boolean), bad, svg: res }
    }

    // 整組失敗時對半拆分, 使失敗歸到個別案; 回 Map(案索引 → 該案之渲染結果)
    async function attribute(build, idxs, out) {
        const r = await render(build(idxs))
        if (r.err && idxs.length > 1) {
            const h = Math.ceil(idxs.length / 2)
            await attribute(build, idxs.slice(0, h), out)
            await attribute(build, idxs.slice(h), out)
            return out
        }
        for (const i of idxs) out.set(i, { ...r, idxs })
        return out
    }

    describe(`[${mode}] 對抗案例`, function() {

        before(async function() {
            this.timeout(cdn.hookTimeoutMs)
            await cdn.ensure()
            mark = cdn.violationMark()
            const browser = await wpw.launchChromium({ headless: true })
            const page = await browser.newPage()
            await page.setContent('<div id="r"></div>')
            parser = { browser, page }
        })

        after(async function() {
            if (parser) await parser.browser.close()
            cdn.assertNoViolation(mark)
        })

        describe(`[${mode}] 標籤一律照字面顯示`, function() {
            const got = new Map() // 位置 → Map(標籤索引 → 結果)

            before(async function() {
                this.timeout(900000)
                for (const pos of LABEL_POSITIONS) got.set(pos, await attribute((idxs) => buildLabels(pos, idxs), LABELS.map((l, i) => i), new Map()))
            })

            LABELS.forEach((l, i) => {
                it(`[${mode}] 標籤 ${JSON.stringify(l)} 於節點、菱形、群組、邊、title、items 之文字等於輸入`, function() {
                    const fails = []
                    for (const pos of LABEL_POSITIONS) {
                        const r = got.get(pos).get(i)
                        if (r.err) {
                            fails.push(`${pos}: 渲染失敗 ${r.err}`)
                            continue
                        }
                        for (const e of expectedTexts(mode, pos, i)) if (!shows(r.units, e)) fails.push(`${pos}: 畫面無 ${JSON.stringify(e)}`)
                    }
                    assert.deepStrictEqual(fails, [])
                })
            })

            it(`[${mode}] 標籤之各位置: 不執行、不解析為標記、SVG 為合法 XML、無多出之文字`, function() {
                const fails = []
                for (const pos of LABEL_POSITIONS) {
                    const rs = [...new Set(got.get(pos).values())]
                    for (const r of rs) {
                        for (const b of r.bad) fails.push(`${pos}: ${b}`)
                        if (r.err) continue // 渲染失敗本身由各標籤案回報
                        const exp = r.idxs.flatMap((i) => expectedTexts(mode, pos, i)).map(strip)
                        const helper = /^(a|b|c|T|it)\d+$/
                        const extra = r.units.filter((u) => !helper.test(u) && !exp.some((e) => e.includes(u)) && !r.idxs.some((i) => LABELS[i].split('\n').map(strip).includes(u)))
                        if (extra.length) fails.push(`${pos}: 多出之文字 ${JSON.stringify([...new Set(extra)].slice(0, 8))}`)
                    }
                }
                assert.deepStrictEqual(fails, [])
            })

        })

        describe(`[${mode}] 識別字不使節點消失或重複`, function() {
            const got = new Map()

            before(async function() {
                this.timeout(900000)
                for (const pos of ID_POSITIONS) got.set(pos, await attribute((idxs) => buildIds(pos, idxs), IDS.map((l, i) => i), new Map()))
            })

            IDS.forEach((id, i) => {
                it(`[${mode}] 識別字 ${JSON.stringify(id)} 作節點 id、邊端點、群組 id、cls 皆恰畫一次`, function() {
                    const fails = []
                    for (const pos of ID_POSITIONS) {
                        const r = got.get(pos).get(i)
                        if (r.err) {
                            fails.push(`${pos}: 渲染失敗 ${r.err}`)
                            continue
                        }
                        const want = [`L${i}`]
                        if (pos === 'group' || pos === 'clsG') want.push(`G${i}`)
                        for (const w of want) {
                            const n = r.units.filter((u) => u === w).length
                            if (n !== 1) fails.push(`${pos}: ${w} 出現 ${n} 次`)
                        }
                        if (pos === 'node' && r.idxs.indexOf(i) > 0 && !r.units.includes(`E${i}`)) fails.push(`${pos}: 邊 E${i} 未畫出`)
                        for (const b of r.bad) fails.push(`${pos}: ${b}`)
                    }
                    assert.deepStrictEqual(fails, [])
                })
            })

        })

        describe(`[${mode}] 結構`, function() {

            for (const [name, c] of Object.entries(STRUCTS)) {
                const known = KNOWN[mode]?.[name] // 引擎之已知限制: 列 pending, 不放行壞結果
                it(`[${mode}] ${name}: 節點標籤各恰畫一次, 邊標籤皆畫出${known ? `(已知限制: ${known})` : ''}`, async function() {
                    if (known) this.skip()
                    this.timeout(120000)
                    const r = await render({ dir: 'TB', ...c })
                    assert.strictEqual(r.err, undefined)
                    assert.deepStrictEqual(r.bad, [])
                    const nodes = c.nodes.map((n) => strip(n.label)).filter(Boolean)
                    const edges = c.edges.map((e) => strip(e.label)).filter(Boolean)
                    assert.deepStrictEqual(nodes.map((w) => [w, r.units.filter((u) => u === w).length]), nodes.map((w) => [w, 1]))
                    assert.deepStrictEqual(edges.filter((w) => !r.units.includes(w)), []) // p4 之文字外框另畫一份, 邊標籤以出現為準
                    assert.deepStrictEqual(r.units.filter((u) => !nodes.includes(u) && !edges.includes(u)), [])
                })
            }

            for (const [name, nodes] of Object.entries(CYCLES)) {
                it(`[${mode}] ${name}: 以固定訊息拒收`, async function() {
                    this.timeout(60000)
                    await assert.rejects(() => WFlowchart({ dir: 'TB', nodes, edges: [] }, { mode, output: mode === 'p9' ? 'png' : 'svg' }),
                        { message: 'invalid inp.nodes[0].group: must not form a containment cycle' })
                })
            }

        })

    })
}
