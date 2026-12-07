// p10 含環圖之根層斷環依數據之節點順序 — 結構斷言(spec 翻譯), 不含快照
//   規格(src/p10/README.md「循環(回邊)」; 規則帳本規則 4):
//     ① 含環之圖, 根層以 nodes 之順序(群組以其群組節點之位置)判定回邊: 序在後者指向序在前者之邊為回邊, 其餘為正向邊, 沿流向排列
//     ② 不含環之圖, 與巢狀容器內, 子項交給 ELK 之順序維持「容器在前、葉節點在後」
import assert from 'assert'
import wpw from 'w-playwright'
import WFlowchart from '../src/WFlowchart.mjs'
import { openStage, renderCase, runInvariants } from './lib.mjs'
import { cdn } from './tools/cdn.mjs'

// 葉節點「主版面」於數據序在群組之前並指向群組成員; 「狀態→主版面」為唯一回邊(使圖含環)
function mkData(dir) {
    return {
        dir,
        nodes: [
            { id: 'TOP', label: '入口', cls: 'blue' },
            { id: 'L', label: '主版面', cls: 'blue' },
            { id: 'G', label: '群組', cls: 'greenG' },
            { id: 'a', label: '成員甲', cls: 'green', group: 'G' },
            { id: 'b', label: '成員乙', cls: 'green', group: 'G' },
            { id: 'S', label: '狀態', cls: 'blue' },
        ],
        edges: [
            { from: 'TOP', to: 'L' },
            { from: 'L', to: 'a' },
            { from: 'L', to: 'b' },
            { from: 'a', to: 'S' },
            { from: 'S', to: 'L', label: '回邊' },
        ],
    }
}

// 根層與巢狀容器各有「葉節點在數據序上排在子容器之前」; withBack 時加回邊使圖含環
function mkOrderData(withBack) {
    const edges = [{ from: 'A', to: 'p1' }, { from: 'p1', to: 'q1' }, { from: 'q1', to: 'B' }, { from: 'B', to: 'r1' }]
    if (withBack) edges.push({ from: 'B', to: 'A' })
    return {
        dir: 'TB',
        nodes: [
            { id: 'A', label: 'A', cls: 'blue' },
            { id: 'P', label: 'P', cls: 'blueG' },
            { id: 'p1', label: 'p1', cls: 'blue', group: 'P' },
            { id: 'Q', label: 'Q', cls: 'greenG', group: 'P' },
            { id: 'q1', label: 'q1', cls: 'green', group: 'Q' },
            { id: 'B', label: 'B', cls: 'blue' },
            { id: 'R', label: 'R', cls: 'orangeG' },
            { id: 'r1', label: 'r1', cls: 'orange', group: 'R' },
        ],
        edges,
    }
}

// 取一次渲染中每趟 elk.layout 收到之圖(呼叫當下之深拷貝), 各回 { 容器id: [子項id, …] }
async function captureElkOrders(page, data) {
    await page.evaluate(() => {
        const origin = window.ELK.prototype.layout
        window.__inputs = []
        window.__restore = () => {
            window.ELK.prototype.layout = origin
        }
        window.ELK.prototype.layout = function(graph, ...rest) {
            window.__inputs.push(JSON.parse(JSON.stringify(graph)))
            return origin.call(this, graph, ...rest)
        }
    })
    try {
        const r = await renderCase(page, data)
        assert.ok(r.res && r.res.ok, '渲染失敗: ' + (r.res && r.res.err))
        const inputs = await page.evaluate(() => window.__inputs)
        return inputs.map(g => {
            const out = {}
            const walk = cell => {
                if (!cell.children) return
                out[cell.id] = cell.children.map(c => c.id)
                cell.children.forEach(walk)
            }
            walk(g)
            return out
        })
    }
    finally {
        await page.evaluate(() => window.__restore())
    }
}

// 取 SVG 中各標籤(foreignObject)之 y 座標
function labelYs(svg) {
    const ys = {}
    for (const m of svg.matchAll(/<foreignObject x="[-\d.]+" y="([-\d.]+)"[^>]*>([\s\S]*?)<\/foreignObject>/g)) {
        const text = m[2].replace(/<[^>]+>/g, '').trim()
        if (text && ys[text] === undefined) ys[text] = Number(m[1])
    }
    return ys
}

describe('p10 含環圖之根層斷環依數據之節點順序', function() {
    let browser = null
    let page = null
    let mark = null

    before(async function() {
        this.timeout(cdn.hookTimeoutMs + wpw.LAUNCH_HOOK_TIMEOUT_MS)
        await cdn.ensure()
        mark = cdn.violationMark()
        const s = await openStage()
        browser = s.browser
        page = s.page
    })

    after(async function() {
        try {
            if (browser) await browser.close()
        }
        finally {
            if (mark) cdn.assertNoViolation(mark)
        }
    })

    // 取一案之外框(節點或群組)與各邊首尾點; axis: 流向座標軸
    async function layout(data) {
        const r = await renderCase(page, data)
        assert.ok(r.res && r.res.ok, '渲染失敗: ' + (r.res && r.res.err))
        const geom = r.res.geom
        const failed = runInvariants(r.spec, geom).filter(c => !c.pass)
        assert.ok(!failed.length, '不變量失敗: ' + failed.map(c => `${c.name}(${c.detail || ''})`).join('; '))
        const boxes = {}
        geom.groups.concat(geom.nodes).forEach(b => {
            boxes[b.id] = b
        })
        const axis = data.dir === 'LR' ? 'x' : 'y'
        const size = data.dir === 'LR' ? 'w' : 'h'
        // 前者整個位於後者之上游(流向座標上不重疊)
        const before = (p, q) => boxes[p][axis] + boxes[p][size] <= boxes[q][axis]
        // 邊之繪製方向: 終點比起點在下游為 1, 在上游為 -1
        const edgeSign = (from, to) => {
            const se = r.spec.edges.find(e => e.from === from && e.to === to)
            const segs = geom.edges.find(e => e.id === se.id).segs
            assert.strictEqual(segs.length, 1, `邊 ${from}→${to} 應為單一路徑段`)
            const seg = segs[0]
            return Math.sign(seg[seg.length - 1][axis] - seg[0][axis])
        }
        return { boxes, axis, before, edgeSign }
    }

    for (const dir of ['TB', 'LR']) {
        it(`${dir}: 主版面→群組成員之正向邊順流向, 只有「狀態→主版面」逆流向`, async function() {
            const { boxes, axis, before, edgeSign } = await layout(mkData(dir))
            const at = ids => ids.map(id => `${id}=${Math.round(boxes[id][axis])}`).join(' ')
            const chain = ['TOP', 'L', 'G', 'S']
            for (let i = 0; i + 1 < chain.length; i++) {
                assert.ok(before(chain[i], chain[i + 1]), `${chain[i]} 應在 ${chain[i + 1]} 之上游(${at(chain)})`)
            }
            for (const [f, t] of [['TOP', 'L'], ['L', 'a'], ['L', 'b'], ['a', 'S']]) {
                assert.strictEqual(edgeSign(f, t), 1, `正向邊 ${f}→${t} 應順流向`)
            }
            assert.strictEqual(edgeSign('S', 'L'), -1, '回邊 S→L 應逆流向')
        })
    }

    it('環只在容器內時, 根層指向容器成員之正向邊仍順流向', async function() {
        const { before, edgeSign } = await layout({
            dir: 'TB',
            nodes: [
                { id: 'L', label: '來源', cls: 'blue' },
                { id: 'G', label: '重試群組', cls: 'greenG' },
                { id: 'a', label: '執行', cls: 'green', group: 'G' },
                { id: 'b', label: '重試', cls: 'green', group: 'G' },
            ],
            edges: [{ from: 'L', to: 'a' }, { from: 'a', to: 'b' }, { from: 'b', to: 'a', label: '再試' }],
        })
        assert.ok(before('L', 'G'), '來源應在群組之上')
        assert.strictEqual(edgeSign('L', 'a'), 1, '正向邊 L→a 應順流向')
    })

    it('容器之序取其群組節點在 nodes 之位置: 群組節點宣告在成員之後時, 其間之葉節點排在容器之前', async function() {
        const { before, edgeSign } = await layout({
            dir: 'TB',
            nodes: [
                { id: 'a', label: '成員', cls: 'green', group: 'G' },
                { id: 'X', label: '外部', cls: 'blue' },
                { id: 'G', label: '後宣告群組', cls: 'greenG' },
            ],
            edges: [{ from: 'a', to: 'X' }, { from: 'X', to: 'a' }],
        })
        assert.ok(before('X', 'G'), '外部之序在群組節點之前, 應在群組之上')
        assert.strictEqual(edgeSign('X', 'a'), 1, '序在前指向序在後之邊 X→a 應順流向')
        assert.strictEqual(edgeSign('a', 'X'), -1, '序在後指向序在前之邊 a→X 為回邊')
    })

    it('含環時交給 ELK 之根層子項依數據序; 巢狀容器內維持容器在前、葉節點在後', async function() {
        const passes = await captureElkOrders(page, mkOrderData(true))
        assert.ok(passes.length >= 1, '未攔到任何 elk.layout 呼叫')
        for (const o of passes) {
            assert.deepStrictEqual(o.root, ['A', 'P', 'B', 'R'], '根層應依數據序')
            assert.deepStrictEqual(o.P, ['Q', 'p1'], '巢狀容器內之順序不變')
        }
    })

    it('不含環時交給 ELK 之子項順序不變(各層皆容器在前、葉節點在後)', async function() {
        const passes = await captureElkOrders(page, mkOrderData(false))
        assert.ok(passes.length >= 1, '未攔到任何 elk.layout 呼叫')
        for (const o of passes) {
            assert.deepStrictEqual(o.root, ['P', 'R', 'A', 'B'], '根層維持原順序')
            assert.deepStrictEqual(o.P, ['Q', 'p1'], '巢狀容器內之順序不變')
        }
    })

    it('公開入口 WFlowchart() 之 SVG: 自上而下為 入口、主版面、群組標題、成員、狀態', async function() {
        const svg = await WFlowchart(mkData('TB'), { mode: 'p10', output: 'svg' })
        const y = labelYs(svg)
        for (const k of ['入口', '主版面', '群組', '成員甲', '成員乙', '狀態']) {
            assert.ok(Number.isFinite(y[k]), `找不到標籤 ${k}`)
        }
        const at = JSON.stringify(y)
        assert.ok(y['入口'] < y['主版面'] && y['主版面'] < y['群組'], `入口、主版面應依序在群組標題之上: ${at}`)
        assert.ok(y['群組'] < y['成員甲'] && y['群組'] < y['成員乙'], `群組標題應在成員之上: ${at}`)
        assert.ok(y['成員甲'] < y['狀態'] && y['成員乙'] < y['狀態'], `成員應在狀態之上: ${at}`)
    })

})
