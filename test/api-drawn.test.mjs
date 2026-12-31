// 實際畫出之圖: 經公開入口出 PNG, 以各節點填色之像素與重心判定
//   一、inp.dir 之 BT/RL 於各產線畫出之方向(規則帳本 R-FC-INPUT-06; TB/LR 由各 pN 之標準圖把關, 此處以 TB 當對照)
//   二、標籤相同之節點仍各畫一個(nomnoml 以標籤為識別子)
//   三、標籤含引擎語法字元時, 節點框之寬仍依顯示之文字(規則帳本規則 8)
//   四、沒有成員之群組畫成有群組配色之框, 邊接到該框(R-FC-DRAW-01); 不在色票之 cls 以預設配色畫出(R-FC-DRAW-02)
//   五、SVG 之內容: 邊標籤位置(p8)、斷行以字素為單位(p7、p8)、單獨開啟時文字與字型齊備(R-FC-DRAW-03~05)
//   六、以群組為端點之邊, 兩端依 dir 分先後, 含成員全為群組者(p6、p8、p9; R-FC-DRAW-06)
//   七、頁內程式卡住時於整體上限內結束並可關閉瀏覽器(R-FC-FAIL-06)
import assert from 'assert'
import { PNG } from 'pngjs'
import WFlowchart from '../src/WFlowchart.mjs'
import launchBrowser from '../src/common/launchBrowser.mjs'
import { drawPage } from '../src/common/drawPage.mjs'
import { PALETTE } from '../src/common/palette.mjs'
import { cdn, installCdn } from './tools/cdn.mjs'

installCdn()

const FROM = 'blue'
const TO = 'red'

// 指定填色之像素數、重心與寬(各頻道容差 2)
function fillArea(png, hex) {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    let n = 0
    let sx = 0
    let sy = 0
    let x0 = Infinity
    let x1 = -Infinity
    for (let y = 0; y < png.height; y++) {
        for (let x = 0; x < png.width; x++) {
            const i = (y * png.width + x) * 4
            if (c.every((v, k) => Math.abs(png.data[i + k] - v) <= 2)) {
                n++
                sx += x
                sy += y
                x0 = Math.min(x0, x)
                x1 = Math.max(x1, x)
            }
        }
    }
    return { n, x: sx / n, y: sy / n, w: x1 - x0 + 1 }
}

const at = (png, x, y) => png.data.subarray((y * png.width + x) * 4, (y * png.width + x) * 4 + 3)

// 指定填色(於白底上之不透明度 opacity)之框: 只取該色達 8 點之列與行, 不受文字與線條邊緣之零星混色影響
function fillBox(png, hex, opacity = 1) {
    const c = [1, 3, 5].map((i) => 255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * opacity)
    const rows = new Array(png.height).fill(0)
    const cols = new Array(png.width).fill(0)
    for (let y = 0; y < png.height; y++) {
        for (let x = 0; x < png.width; x++) {
            if (at(png, x, y).every((v, k) => Math.abs(v - c[k]) <= 1)) {
                rows[y]++
                cols[x]++
            }
        }
    }
    const span = (a) => [a.findIndex((n) => n >= 8), a.findLastIndex((n) => n >= 8)]
    const [y0, y1] = span(rows)
    const [x0, x1] = span(cols)
    return { x0, x1, y0, y1, w: y0 < 0 ? 0 : x1 - x0 + 1, h: y0 < 0 ? 0 : y1 - y0 + 1 }
}

// 上下兩框之間, 有深色筆畫之列所占比例(邊由上框畫到下框者接近 1)
function linkedRatio(png, up, down) {
    const [x0, x1] = [Math.min(up.x0, down.x0), Math.max(up.x1, down.x1)]
    let n = 0
    for (let y = up.y1 + 1; y < down.y0; y++) {
        for (let x = x0; x <= x1; x++) {
            const [r, g, b] = at(png, x, y)
            if (r + g + b < 450) {
                n++
                break
            }
        }
    }
    return n / (down.y0 - up.y1 - 1)
}

// 起點到終點之方向: 位移較大之軸決定
async function drawnDir(mode, dir) {
    const inp = { dir, nodes: [{ id: 'p', label: '起', cls: FROM }, { id: 'q', label: '終', cls: TO }], edges: [{ from: 'p', to: 'q' }] }
    const png = PNG.sync.read(await WFlowchart(inp, { mode }))
    const [a, b] = [FROM, TO].map((k) => fillArea(png, PALETTE[k].fill))
    assert.ok(a.n > 200 && b.n > 200, `${mode} ${dir}: 找不到節點填色(${a.n}、${b.n})`)
    const [dx, dy] = [b.x - a.x, b.y - a.y]
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'LR' : 'RL'
    return dy > 0 ? 'TB' : 'BT'
}

const MODES = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10']

describe('實際畫出之圖', function() {

    let mark = null

    before(async function() {
        this.timeout(cdn.hookTimeoutMs)
        await cdn.ensure()
        mark = cdn.violationMark()
    })

    after(function() {
        if (mark) cdn.assertNoViolation(mark)
    })

    for (const mode of MODES) {
        const only = ['p3', 'p10'].includes(mode)
        it(`[${mode}] dir: ${only ? 'BT 與 RL 畫成 TB' : 'BT 由下而上、RL 由右而左'}`, async function() {
            assert.strictEqual(await drawnDir(mode, 'TB'), 'TB')
            assert.strictEqual(await drawnDir(mode, 'BT'), only ? 'TB' : 'BT')
            assert.strictEqual(await drawnDir(mode, 'RL'), only ? 'TB' : 'RL')
        })
    }

    for (const mode of MODES) {
        it(`[${mode}] 標籤相同(含只有首行相同)之節點各畫一個, 依邊之順序由上而下`, async function() {
            const labels = { blue: '服務', red: '服務', green: '服務\n甲', orange: '服務\n乙' }
            const ids = Object.keys(labels)
            const inp = { dir: 'TB', nodes: ids.map((k) => ({ id: k, label: labels[k], cls: k })), edges: ids.slice(1).map((k, i) => ({ from: ids[i], to: k })) }
            const png = PNG.sync.read(await WFlowchart(inp, { mode }))
            const at = ids.map((k) => fillArea(png, PALETTE[k].fill))
            at.forEach((c, i) => assert.ok(c.n > 200, `${mode}: 找不到節點 ${ids[i]}(${c.n})`))
            for (let i = 1; i < at.length; i++) assert.ok(at[i].y > at[i - 1].y, `${mode}: ${ids[i]} 未在 ${ids[i - 1]} 之下`)
        })
    }

    for (const mode of MODES) {
        it(`[${mode}] 標籤含語法字元之節點, 框寬與換成一般字元者相當`, async function() {
            const special = '含[語法]與|分隔;之標籤'
            const inp = { dir: 'TB', nodes: [{ id: 'a', label: special, cls: FROM }, { id: 'b', label: special.replace(/[[\]|;]/g, 'l'), cls: TO }], edges: [{ from: 'a', to: 'b' }] }
            const png = PNG.sync.read(await WFlowchart(inp, { mode }))
            const [a, b] = [FROM, TO].map((k) => fillArea(png, PALETTE[k].fill))
            assert.ok(b.n > 200, `${mode}: 找不到對照節點`)
            assert.ok(a.w > b.w * 0.9 && a.w < b.w * 1.2, `${mode}: 框寬 ${a.w}, 對照 ${b.w}`)
        })
    }

    for (const mode of MODES) {
        it(`[${mode}] R-FC-DRAW-01 沒有成員之群組(作邊之端點、單獨存在): 框有群組配色與正常尺寸, 標題橫排, 邊接到該框`, async function() {
            const inp = {
                dir: 'TB',
                nodes: [
                    { id: 'a', label: '起點節點', cls: 'blue' },
                    { id: 'end', label: '沒有成員之群組其標題很長用來看換行寬度', cls: 'orangeG' },
                    { id: 'b', label: '終點節點', cls: 'red' },
                    { id: 'alone', label: '單獨群組', cls: 'greenG' },
                ],
                edges: [{ from: 'a', to: 'end' }, { from: 'end', to: 'b' }],
            }
            const png = PNG.sync.read(await WFlowchart(inp, { mode }))
            const [a, b] = ['blue', 'red'].map((k) => fillBox(png, PALETTE[k].fill))
            const [end, alone] = ['orangeG', 'greenG'].map((k) => fillBox(png, PALETTE[k].fill, mode === 'p7' ? 0.5 : 1)) // p7 之群組填色為半透明
            for (const [name, box] of Object.entries({ end, alone })) {
                assert.ok(box.w > a.w * 0.6 && box.h > a.h * 0.6, `${mode} ${name}: 框 ${box.w}x${box.h}, 一般節點 ${a.w}x${a.h}`)
                assert.ok(box.w > box.h, `${mode} ${name}: 標題應橫排, 框 ${box.w}x${box.h}`)
            }
            for (const [name, up, down] of [['a→end', a, end], ['end→b', end, b]]) {
                const r = linkedRatio(png, up, down)
                assert.ok(down.y0 > up.y1 && r > 0.6, `${mode} ${name}: 兩框之間有線之列 ${r}`)
            }
        })
    }

    it('[p3] R-FC-DRAW-02 不在色票之 cls(含以 G、G2 結尾之群組)以預設配色畫出', async function() {
        const nodes = ['nope', 'nopeG', 'nopeG2'].map((cls, i) => ({ id: `n${i}`, label: '同字', cls }))
        const png = PNG.sync.read(await WFlowchart({ nodes: [...nodes, { id: 'm', label: '同字', cls: 'red' }], edges: [] }, { mode: 'p3' }))
        const [blue, red] = ['blue', 'red'].map((k) => fillArea(png, PALETTE[k].fill))
        assert.ok(Math.abs(blue.n / red.n - 3) < 0.05, `預設配色之面積應為一個同字節點之 3 倍: ${blue.n}, ${red.n}`)
    })

    it('[p10] label 與 title 並給: 標題列顯示 label, 框寬依 label 而定, 項目照列', async function() {
        const draw = async (extra) => {
            const node = { id: 'a', items: ['項目一', '項目二'], cls: 'blue', ...extra }
            const inp = { nodes: [node, { id: 'b', label: '乙', cls: 'red' }], edges: [] }
            return { svg: await WFlowchart(inp, { mode: 'p10', output: 'svg' }), png: await WFlowchart(inp, { mode: 'p10' }) }
        }
        const label = '這是一段比標題長得多之標籤文字'
        const both = await draw({ label, title: '短題' })
        const only = await draw({ label })
        assert.ok(both.svg.includes(label) && both.svg.includes('項目一') && !both.svg.includes('短題'))
        assert.ok(both.png.equals(only.png), '與只給 label 者相同')
    })

    for (const dir of ['TB', 'BT', 'LR', 'RL']) {
        it(`[p8] R-FC-DRAW-03 dir ${dir}: 跨越群組框之邊, 標籤中心落在該邊之線段上`, async function() {
            const inp = {
                dir,
                nodes: [{ id: 'a', label: '甲' }, { id: 'g', label: '群組', cls: 'blueG' }, { id: 'm', label: '乙', group: 'g' }, { id: 'n', label: '丙', group: 'g' }, { id: 'b', label: '丁' }],
                edges: [{ from: 'a', to: 'm', label: '入邊' }, { from: 'm', to: 'n' }, { from: 'n', to: 'b', label: '出邊' }],
            }
            const svg = await WFlowchart(inp, { mode: 'p8', output: 'svg' })
            for (const label of ['入邊', '出邊']) {
                const text = new RegExp(`<text x="([\\d.]+)" y="([\\d.]+)"[^>]*>${label}</text>`).exec(svg)
                const [x, y] = [Number(text[1]), Number(text[2])]
                const line = svg.slice(0, text.index).match(/<polyline points="[^"]+"/g).at(-1) // 標籤前最近之折線即其所屬之邊
                const pts = line.match(/[\d.]+,[\d.]+/g).map((p) => p.split(',').map(Number))
                const on = pts.slice(1).some(([x1, y1], i) => {
                    const [x0, y0] = pts[i]
                    return x >= Math.min(x0, x1) - 2 && x <= Math.max(x0, x1) + 2 && y >= Math.min(y0, y1) - 2 && y <= Math.max(y0, y1) + 2
                })
                assert.ok(on, `${label} 於 (${x}, ${y}), 邊為 ${pts.join(' ')}`)
            }
        })
    }

    for (const [mode, dir] of [['p6', 'TB'], ['p9', 'TB'], ...['TB', 'BT', 'LR', 'RL'].map((d) => ['p8', d])]) {
        it(`[${mode}] R-FC-DRAW-06 dir ${dir}: 邊之端點為群組者(成員全為群組、內層群組沒有成員、另有直屬節點), 起點、群組內容、終點依序排列`, async function() {
            const G = (id, cls, group) => ({ id, label: id, cls, group })
            // 各案之群組內容; mid 為取其重心之節點
            const cases = {
                成員全為群組: { mid: 'orange', nodes: [G('P', 'blueG'), G('Q', 'greenG', 'P'), { id: 'm', label: '中', cls: 'orange', group: 'Q' }] },
                內層群組沒有成員: { mid: 'orangeG', nodes: [G('P', 'blueG'), G('Q', 'orangeG', 'P')] },
            }
            if (mode === 'p8') cases.另有直屬節點 = { mid: 'orange', nodes: [G('P', 'blueG'), G('Q', 'greenG', 'P'), { id: 'n', label: '內', cls: 'purple', group: 'Q' }, { id: 'm', label: '中', cls: 'orange', group: 'P' }] } // 以直屬節點為代表
            const axis = dir === 'TB' || dir === 'BT' ? 'y' : 'x'
            for (const [name, { mid, nodes }] of Object.entries(cases)) {
                const inp = { dir, nodes: [{ id: 'a', label: '起', cls: FROM }, ...nodes, { id: 'b', label: '終', cls: TO }], edges: [{ from: 'a', to: 'P' }, { from: 'P', to: 'b' }] }
                const png = PNG.sync.read(await WFlowchart(inp, { mode }))
                const areas = [FROM, mid, TO].map((k) => fillArea(png, PALETTE[k].fill))
                areas.forEach((c, i) => assert.ok(c.n > 200, `${name}: 第 ${i} 個節點之填色 ${c.n}`))
                const [p, q, r] = (dir === 'TB' || dir === 'LR' ? areas : areas.reverse()).map((c) => Math.round(c[axis]))
                assert.ok(p + 30 < q && q + 30 < r, `${name}: 沿 ${dir} 之座標 ${p}、${q}、${r}`)
            }
        })
    }

    it('[p8] R-FC-DRAW-03 同軸之兩方向圖幅相同(RL 同 LR, BT 同 TB)', async function() {
        const size = async (dir) => {
            const svg = await WFlowchart({ dir, nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }] }, { mode: 'p8', output: 'svg' })
            return /^<svg\b[^>]*?viewBox="([^"]+)"/.exec(svg)?.[1].split(' ').slice(2).join('x')
        }
        const [tb, bt, lr, rl] = [await size('TB'), await size('BT'), await size('LR'), await size('RL')]
        assert.ok(tb && lr && tb !== lr, `${tb} ${lr}`)
        assert.deepStrictEqual([bt, rl], [tb, lr])
    })

})

describe('SVG 單獨開啟之內容', function() {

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

    // 把 SVG 當成獨立檔開啟, 取有文字之元素: 文字、實際採用之字型、畫出之寬
    async function textsOf(svg) {
        await page.goto('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg))
        return await page.evaluate(() => [...document.querySelectorAll('*')]
            .filter((e) => !e.closest('style, defs, desc, title') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()))
            .map((e) => ({ text: [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(''), font: getComputedStyle(e).fontFamily, w: e.getBoundingClientRect().width })))
    }

    for (const mode of MODES.filter((m) => m !== 'p9')) { // p9 不支援 svg
        it(`[${mode}] R-FC-DRAW-05 節點、群組、邊與項目之文字皆畫出, 且字型為圖檔所指定者`, async function() {
            const inp = {
                nodes: [{ id: 'g', label: '群組標題', cls: 'blueG' }, { id: 'a', label: '節點標籤', group: 'g' }, { id: 'b', title: '標題', items: ['項目'], cls: 'green' }, { id: 'c', label: '判斷', cls: 'diamond' }],
                edges: [{ from: 'a', to: 'b', label: '邊之標籤' }, { from: 'b', to: 'c' }],
            }
            const got = (await textsOf(await WFlowchart(inp, { mode, output: 'svg' }))).filter((t) => t.w > 0)
            const all = got.map((t) => t.text).join('')
            for (const s of ['群組標題', '節點標籤', '標題', '項目', '判斷', '邊之標籤']) assert.ok(all.includes(s), `缺 ${s}: ${all}`)
            assert.deepStrictEqual(got.filter((t) => !t.font.includes('Microsoft JhengHei')), [])
        })
    }

    for (const mode of ['p7', 'p8']) {
        it(`[${mode}] R-FC-DRAW-04 過長之標籤斷行時不拆開字素(膚色、以零寬連字組合之表情符號、旗幟、附加符號)`, async function() {
            const graphemes = (s) => Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment)
            const labels = [
                '\u{1F44D}\u{1F3FD}'.repeat(45),
                '\u{1F469}\u{200D}\u{1F469}\u{200D}\u{1F467}\u{200D}\u{1F466}'.repeat(45),
                '\u{1F1F9}\u{1F1FC}\u{1F1EF}\u{1F1F5}'.repeat(30),
                'e\u{301}'.repeat(90),
            ].map((s) => '字' + s)
            const inp = { nodes: labels.map((label, i) => ({ id: `n${i}`, label })), edges: [] }
            const lines = (await textsOf(await WFlowchart(inp, { mode, output: 'svg' }))).map((t) => t.text)
            assert.strictEqual(lines.join(''), labels.join(''))
            assert.ok(lines.length >= labels.length * 2, `應有斷行: ${lines.length} 行`)
            assert.deepStrictEqual(lines.flatMap(graphemes), labels.flatMap(graphemes))
        })
    }

    it('R-FC-FAIL-06 頁內程式不返回者於整體上限內結束, 其後瀏覽器仍可關閉', async function() {
        const own = await launchBrowser()
        try {
            const html = '<script>window.renderFig = () => { while (true) {} }</script>'
            await assert.rejects(() => drawPage(own, { label: 'pX', html, fn: 'renderFig', timeout: 30000, limit: 1500 }, (p) => p.evaluate(() => window.renderFig())), { message: 'pX render failed: Timeout 1500ms exceeded.' })
        }
        finally {
            await own.close()
        }
        assert.strictEqual(own.isConnected(), false)
    })

})
