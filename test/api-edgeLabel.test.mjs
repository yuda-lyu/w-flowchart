// 邊標籤之位置(p5、p8; 規則帳本 R-FC-DRAW-03): 經公開入口出 SVG, 於瀏覽器單獨開啟, 以實際畫出之元素量
//   一、標籤中心落在所屬之線上(距離有上限), 四方向、外部與群組內、群組間、群組內、巢狀、以群組為端點皆然
//   二、標籤不互相重疊、不壓節點、不超出畫布; p8 另不壓群組標題與箭頭, 有空處時不壓其他之線
//   三、線完整穿過標籤、文字帶白色光暈, 且不被其他邊劃過(p8)
import assert from 'assert/strict'
import WFlowchart from '../src/WFlowchart.mjs'
import launchBrowser from '../src/common/launchBrowser.mjs'
import { isGroupCls } from '../src/common/palette.mjs'
import { FIGURES } from './figures.mjs'
import { cdn, installCdn } from './tools/cdn.mjs'

installCdn()

const MAX_DIST = 3 // 標籤中心至其線之上限(圖之單位; 線寬 1.5~2, 文字高約 13)
const TOL = 2 // 重疊之容許量: 文字之外框含上下留白

const G = (id, cls, group) => ({ id, label: `群組${id}`, cls, group })
const N = (id, group) => ({ id, label: `節點${id}`, group })
const E = (from, to, label, kind) => ({ from, to, label, kind })
const SHAPES = {
    外部與群組內: {
        nodes: [N('a'), G('g', 'blueG'), N('m', 'g'), N('n', 'g'), N('k', 'g'), N('b')],
        edges: [E('a', 'm', '入一'), E('a', 'n', '入二'), E('a', 'k', '入三'), E('m', 'b', '出一'), E('k', 'b', '出二')],
    },
    群組之間: { // 第三條之中點落在兩者之間之群組框內
        nodes: [G('g', 'blueG'), G('h', 'greenG'), G('i', 'orangeG'), N('a', 'g'), N('b', 'h'), N('c', 'i'), N('d', 'i')],
        edges: [E('a', 'b', '一至二'), E('b', 'c', '二至三'), E('a', 'd', '一至三', 'dashed')],
    },
    群組之內: {
        nodes: [G('g', 'purpleG'), N('a', 'g'), N('b', 'g'), N('c', 'g'), N('z')],
        edges: [E('a', 'b', '內邊一'), E('b', 'c', '內邊二'), E('c', 'a', '回頭', 'dashed'), E('z', 'a')],
    },
    巢狀與以群組為端點: {
        nodes: [G('p', 'blueG'), G('q', 'greenG', 'p'), G('r', 'orangeG', 'p'), N('a'), N('m', 'q'), N('n', 'q'), N('o', 'r'), N('b')],
        edges: [E('a', 'q', '入內層'), E('a', 'r', '入乙'), E('q', 'b', '出內層'), E('m', 'o', '層間'), E('p', 'b', '出外層')],
    },
    多邊共用起點: {
        nodes: [N('a'), G('g', 'blueG'), ...[1, 2, 3, 4, 5].map((i) => N(`s${i}`, 'g')), N('x')],
        edges: [...[1, 2, 3, 4, 5].map((i) => E('a', `s${i}`, `路由請求 ${i}`)), E('a', 'x', '旁路'), E('s5', 'x', '通知', 'dashed')],
    },
}

// p8 之標籤須讓開之物: 各圖之標籤若不讓開, 即壓到所列者
const AVOID = {
    箭頭與節點及其他標籤: { // 標籤為多行
        nodes: [N('a'), N('b'), N('c')],
        edges: [E('a', 'b', '第一行\n第二行\n第三行'), E('a', 'c', '甲一行\n甲二行\n甲三行'), E('b', 'c', '乙一行\n乙二行')],
    },
    群組標題: {
        nodes: [G('p', 'purpleG'), N('a', 'p'), G('q', 'blueG', 'p'), G('r', 'greenG', 'q'), G('s', 'orangeG', 'r'), N('b', 's')],
        edges: [E('a', 'b', '入內')],
    },
    其他之線: {
        nodes: ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => N(id)),
        edges: [E('a', 'b'), E('a', 'c'), E('a', 'e'), E('a', 'f'), E('a', 'd', '跨層一'), E('b', 'd', '跨層二')],
        isClear: true,
    },
    畫布邊緣: {
        dir: 'LR',
        nodes: [N('a'), N('b'), N('c')],
        edges: [E('a', 'b', [1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `第${i}行`).join('\n')), E('a', 'c')],
    },
}

// 頁內: 量各標籤。座標一律為畫面座標, k 為圖之單位對畫面之倍率
//   p5: 邊為 path.connection, 標籤為同一 <g> 內之 <text>; p8: 第 i 條邊之折線引用 marker-end-e{i}, 標籤依有標籤之邊之次序排列
//   solids 為標籤不可壓之群組標題(實際文字之外框)與箭頭(折線末點前後各 10), crossed 為壓到標籤之其他邊數, 皆只量 p8
function measure({ mode, leaves, groups, owners }) {
    const all = (sel) => Array.from(document.querySelectorAll(sel))
    const rect = (e) => {
        const r = e.getBoundingClientRect()
        return [r.left, r.top, r.right, r.bottom]
    }
    const onScreen = (e, pts) => pts.map((p) => new DOMPoint(p.x, p.y).matrixTransform(e.getScreenCTM())).map((p) => [p.x, p.y])
    const isBefore = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    let pairs
    let nodes
    let edges
    if (mode === 'p5') {
        edges = all('path.connection')
        pairs = edges.map((p) => [p, p.closest('g[class]').querySelector(':scope > text')]).filter(([, t]) => t)
        nodes = all('g.shape').filter((g) => leaves.includes(g.parentElement.querySelector(':scope > text')?.textContent))
    }
    else {
        edges = all('polyline[marker-end]')
        const byIndex = new Map(edges.map((p) => [Number(/marker-end-_*e(\d+)/.exec(p.getAttribute('marker-end'))[1]), p]))
        pairs = all('.lf-line-text text').map((t, i) => [byIndex.get(owners[i]), t])
        nodes = all('.lf-basic-shape').filter((e) => !e.getAttribute('fill-opacity')) // 群組框為半透明
    }
    const k = document.documentElement.getScreenCTM().a
    const around = (pts, pad) => [0, 1].map((i) => Math.min(...pts.map((p) => p[i])) - pad * k).concat([0, 1].map((i) => Math.max(...pts.map((p) => p[i])) + pad * k))
    const bends = mode === 'p8' ? edges.map((e) => [e, onScreen(e, Array.from(e.points))]) : []
    const titles = mode === 'p8' ? all('.lf-node-text--auto-wrap-inner').filter((e) => groups.includes(e.textContent)) : []
    const isCrossed = (pts, b) => pts.slice(1).some((p, i) => {
        const s = around([pts[i], p], 1)
        return s[0] < b[2] && s[2] > b[0] && s[1] < b[3] && s[3] > b[1]
    })
    return {
        k,
        canvas: rect(document.documentElement),
        nodes: nodes.map(rect),
        titles: titles.length,
        solids: [...titles.map((e) => {
            const range = document.createRange()
            range.selectNodeContents(e)
            return ['群組標題', rect(range)]
        }), ...bends.map(([, pts]) => ['箭頭', around(pts.slice(-1), 10)])],
        labels: pairs.map(([line, t]) => {
            const len = line.getTotalLength()
            const pts = mode === 'p5' ? Array.from({ length: 1001 }, (v, i) => line.getPointAtLength(len * i / 1000)) : Array.from(line.points)
            const css = getComputedStyle(t)
            return {
                text: t.textContent,
                box: rect(t),
                line: onScreen(line, pts),
                isTop: edges.every((e) => isBefore(e, t)),
                crossed: bends.filter(([e, v]) => e !== line && isCrossed(v, rect(t))).length,
                halo: [css.stroke, css.paintOrder.split(' ')[0], parseFloat(css.strokeWidth) >= 3],
            }
        }),
    }
}

// 點至折線之距離
function distTo(pts, [x, y]) {
    return Math.min(...pts.slice(1).map(([x1, y1], i) => {
        const [x0, y0] = pts[i]
        const [dx, dy] = [x1 - x0, y1 - y0]
        const t = dx || dy ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))) : 0
        return Math.hypot(x - x0 - t * dx, y - y0 - t * dy)
    }))
}

const isHit = (a, b, tol) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > tol && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > tol

describe('邊標籤之位置(R-FC-DRAW-03)', function() {

    let mark = null
    let browser = null
    let page = null

    before(async function() {
        this.timeout(cdn.hookTimeoutMs)
        await cdn.ensure()
        mark = cdn.violationMark()
        browser = await launchBrowser()
        page = await browser.newPage()
    })

    after(async function() {
        if (browser) await browser.close()
        if (mark) cdn.assertNoViolation(mark)
    })

    // 畫出 inp 並逐標籤核對
    //   isClear 為真者另要求不壓其他之線; middles 所列之標籤另要求位於所屬折線最長線段之中點
    //   isCramped 為真者(兩節點間之空間不足以放下標籤)不驗群組標題與箭頭
    async function check(mode, { isClear = false, isCramped = false, middles = [], ...inp }, name) {
        const svg = await WFlowchart(inp, { mode, output: 'svg' })
        await page.goto('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg))
        const owners = inp.edges.flatMap((e, i) => (e.label ? [i] : []))
        const leaves = inp.nodes.filter((n) => !isGroupCls(n.cls)).map((n) => n.label)
        const groups = inp.nodes.filter((n) => isGroupCls(n.cls)).map((n) => n.label)
        const { k, canvas, nodes, titles, solids, labels } = await page.evaluate(measure, { mode, leaves, groups, owners })
        const texts = owners.map((i) => inp.edges[i].label.replace(/\n/g, ''))
        assert.deepEqual(labels.map((v) => v.text).sort(), texts.sort(), `${name}: 每個邊標籤各畫一次`)
        assert.equal(nodes.length, leaves.length, `${name}: 找到全部節點之圖形`)
        if (mode === 'p8') assert.equal(titles, groups.length, `${name}: 找到全部群組標題`)
        for (const [i, v] of labels.entries()) {
            const at = `${name}「${v.text}」`
            const [x0, y0, x1, y1] = v.box
            const d = distTo(v.line, [(x0 + x1) / 2, (y0 + y1) / 2]) / k
            assert.ok(d <= MAX_DIST, `${at}: 中心離其線 ${d}`)
            assert.ok(!nodes.some((b) => isHit(v.box, b, TOL * k)), `${at}: 壓到節點`)
            const other = labels.slice(i + 1).find((w) => isHit(v.box, w.box, TOL * k))
            assert.ok(!other, `${at}: 與「${other?.text}」重疊`)
            assert.ok(x0 >= canvas[0] && y0 >= canvas[1] && x1 <= canvas[2] && y1 <= canvas[3], `${at}: 超出畫布`)
            assert.deepEqual(v.halo, ['rgb(255, 255, 255)', 'stroke', true], `${at}: 白色光暈`)
            const solid = !isCramped && solids.find(([, b]) => isHit(v.box, b, TOL * k))
            assert.ok(!solid, `${at}: 壓到${solid?.[0]}`)
            if (mode === 'p8') assert.ok(v.isTop, `${at}: 應在全部邊之上`)
            if (isClear) assert.equal(v.crossed, 0, `${at}: 有空處而仍壓到其他之線`)
            if (middles.includes(v.text)) {
                const segs = v.line.slice(1).map((p, j) => [v.line[j], p]).sort(([a, b], [c, d]) => Math.hypot(d[0] - c[0], d[1] - c[1]) - Math.hypot(b[0] - a[0], b[1] - a[1]))
                const [a, b] = segs[0]
                const off = Math.hypot((x0 + x1 - a[0] - b[0]) / 2, (y0 + y1 - a[1] - b[1]) / 2) / k
                assert.ok(off <= MAX_DIST, `${at}: 離最長線段之中點 ${off}`)
            }
        }
    }

    for (const mode of ['p5', 'p8']) {
        for (const dir of ['TB', 'BT', 'LR', 'RL']) {
            it(`[${mode}] dir ${dir}: 標籤中心在所屬之線上, 不重疊、不壓節點、不超出畫布`, async function() {
                for (const [name, shape] of Object.entries(SHAPES)) await check(mode, { dir, ...shape }, name)
            })
        }

        it(`[${mode}] 範例圖: 同上`, async function() {
            const keys = mode === 'p5' ? ['物聯網平台架構圖', '工單處理流程圖', '權限角色關聯圖'] : ['微服務叢集架構圖', '頁面導覽關聯圖']
            for (const key of keys) await check(mode, FIGURES.find((f) => f.key === key).data, key)
        })
    }

    for (const [name, shape] of Object.entries(AVOID)) {
        it(`[p8] 標籤讓開${name}`, async function() {
            await check('p8', { dir: 'TB', ...shape }, name)
        })
    }

    it('[p8] 未壓到不可壓之物者留在最長線段之中點, 即使該處有其他之線', async function() {
        await check('p8', { dir: 'TB', ...SHAPES.群組之內, middles: ['內邊一', '內邊二'] }, '群組之內')
    })

    it('[p8] 起訖為同一節點之邊、重複之邊與多行標籤: 標籤仍在所屬之線上', async function() {
        const nodes = [N('a'), N('b'), N('c')]
        await check('p8', { dir: 'TB', isCramped: true, nodes, edges: [E('a', 'b', '第一行\n第二行較長\n第三行'), E('b', 'c', '重複一'), E('c', 'a', '回頭')] }, '多行')
        const svg = await WFlowchart({ nodes: nodes.slice(0, 1), edges: [E('a', 'a', '自己')] }, { mode: 'p8', output: 'svg' })
        assert.ok(svg.includes('>自己</text>'))
    })

    // 線完整穿過標籤: 標籤處不以遮罩截斷、不以底色蓋住(交叉處之小圓缺口除外)
    it('[p5] 標籤處之線不被截斷也不被蓋住', async function() {
        const svg = await WFlowchart({ dir: 'TB', ...SHAPES.多邊共用起點 }, { mode: 'p5', output: 'svg' })
        await page.goto('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg))
        const got = await page.evaluate(() => Array.from(document.querySelectorAll('path.connection')).map((p) => {
            const cuts = []
            for (let e = p; e instanceof SVGElement; e = e.parentElement) {
                const id = /url\("?#([^")]+)"?\)/.exec(e.getAttribute('mask') || '')?.[1]
                if (id) cuts.push(...Array.from(document.getElementById(id).children).filter((v) => getComputedStyle(v).fill !== 'rgb(255, 255, 255)' && v.tagName !== 'circle').map((v) => v.outerHTML))
            }
            return { cuts, covers: Array.from(p.closest('g[class]').querySelectorAll('rect')).map((v) => v.outerHTML) }
        }))
        assert.equal(got.length, 7)
        assert.deepEqual(got.filter((v) => v.cuts.length || v.covers.length), [])
    })

})
