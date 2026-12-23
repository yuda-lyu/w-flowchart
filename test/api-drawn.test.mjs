// 實際畫出之圖: 經公開入口出 PNG, 以各節點填色之像素與重心判定
//   一、inp.dir 之 BT/RL 於各產線畫出之方向(規則帳本 R-FC-INPUT-06; TB/LR 由各 pN 之標準圖把關, 此處以 TB 當對照)
//   二、標籤相同之節點仍各畫一個(nomnoml 以標籤為識別子)
//   三、標籤含引擎語法字元時, 節點框之寬仍依顯示之文字(規則帳本規則 8)
import assert from 'assert'
import { PNG } from 'pngjs'
import WFlowchart from '../src/WFlowchart.mjs'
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

})
