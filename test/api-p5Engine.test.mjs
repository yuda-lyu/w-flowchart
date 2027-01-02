// p5 之引擎(D2)與其後處理: 不用替身(規則帳本 R-FC-P5-01~04)
//   一、工作執行緒之生命週期: 成功、引擎出錯、逾時皆結束; 匯入本套件時不載入引擎; 產圖後行程可自行結束
//   二、PNG 之寬依 SVG 之 viewBox 換算
//   三、半形字多之標籤不溢出框外
//   四、同一起點之各終點依 edges 之次序排列, 因此多出交叉者改用交叉較少之次序
import assert from 'assert/strict'
import { spawnSync } from 'child_process'
import { syncBuiltinESMExports } from 'module'
import wt from 'worker_threads'
import { PNG } from 'pngjs'
import { d2Svg, genPng, genSvg } from '../src/p5/gen.mjs'
import { normalizeInput } from '../src/common/normalize.mjs'
import { PALETTE } from '../src/common/palette.mjs'
import { FIGURES } from './figures.mjs'
import { cdn, installCdn } from './tools/cdn.mjs'

installCdn() // p5 不用瀏覽器; 匯入產線之測試檔一律接線(R-FC-CDN-04)

const INP = { nodes: [{ id: 'a', label: '甲' }, { id: 'b', label: '乙' }], edges: [{ from: 'a', to: 'b', label: '連線' }] }
const DATA = normalizeInput(INP, 'p5')

const RealWorker = wt.Worker
const workers = []
// 執行 run, 期間建立之工作執行緒改用 make(原類別) 所回之類別; 回傳 { made: 建立數, ended: 已結束數, error: run 之錯誤 }
async function countWorkers(run, make = (W) => W) {
    const r = { made: 0, ended: 0, error: null }
    wt.Worker = class extends make(RealWorker) {
        constructor(...args) {
            super(...args)
            r.made++
            workers.push(this)
            this.once('exit', () => r.ended++)
        }
    }
    syncBuiltinESMExports()
    await run().catch((err) => {
        r.error = err
    })
    return { ...r }
}
// 於每案之後執行(run 不返回而逾時者亦然): 否則替身留給後面各案, 未結束之執行緒使測試行程不退出
async function restoreWorkers() {
    wt.Worker = RealWorker
    syncBuiltinESMExports()
    await Promise.all(workers.splice(0).map((w) => w.terminate()))
}

const url = (p) => JSON.stringify(new URL(p, import.meta.url).href)

// 於另一行程執行程式碼(ESM)至其結束, 回傳其印出之 JSON
function runChild(code) {
    // 由標準輸入給程式碼而不給 --input-type: 工作執行緒沿用行程之引數, 會因它而起不來
    const r = spawnSync(process.execPath, ['-'], { windowsHide: true, encoding: 'utf8', timeout: 120000, input: code })
    assert.equal(r.status, 0, r.stderr || `${r.error}`)
    return JSON.parse(r.stdout)
}

describe('p5 引擎之工作執行緒(R-FC-P5-01)', function() {

    let mark = null

    before(async function() {
        this.timeout(cdn.hookTimeoutMs)
        await cdn.ensure()
        mark = cdn.violationMark()
    })

    after(function() {
        if (mark) cdn.assertNoViolation(mark)
    })

    afterEach(restoreWorkers)

    it('成功後結束工作執行緒', async function() {
        assert.deepEqual(await countWorkers(() => d2Svg(DATA)), { made: 1, ended: 1, error: null })
    })

    it('引擎出錯時結束工作執行緒, 拋出引擎之錯誤', async function() {
        const r = await countWorkers(() => d2Svg({ ...DATA, dir: 'none' }))
        assert.deepEqual([r.made, r.ended], [1, 1])
        assert.ok(r.error instanceof Error)
        assert.match(r.error.message, /direction must be one of up, down, right, left/)
    })

    it('引擎不回應時於上限結束工作執行緒, 以固定訊息拋錯, 不留未處理之拒絕', async function() {
        this.timeout(30000) // 沒有上限者永不返回
        const rejected = []
        const onRejected = (err) => rejected.push(err)
        process.on('unhandledRejection', onRejected)
        try {
            // 只起執行緒而不載入引擎: 引擎之就緒訊息永遠不到
            const idle = (W) => class extends W {
                constructor() {
                    super('setInterval(() => {}, 1000)', { eval: true })
                }
            }
            const r = await countWorkers(() => d2Svg(DATA, 500), idle)
            assert.deepEqual([r.made, r.ended, r.error?.message], [1, 1, 'p5 render failed: Timeout 500ms exceeded.'])
            await new Promise((resolve) => setImmediate(resolve))
            assert.deepEqual(rejected, [])
        }
        finally {
            process.off('unhandledRejection', onRejected)
        }
    })

    // 引擎建構後才建立工作執行緒(首次使用時須先載入內建模組, 故於新行程驗): 設定計時器之當下即視為到時
    it('上限到時而工作執行緒尚未建立: 等它建立後結束, 拋出逾時之錯誤', function() {
        const r = runChild(`import { syncBuiltinESMExports } from 'module'
            import wt from 'worker_threads'
            const seen = { made: 0, ended: 0 }
            wt.Worker = class extends wt.Worker {
                constructor(...args) {
                    super(...args)
                    seen.made++
                    this.once('exit', () => seen.ended++)
                }
            }
            syncBuiltinESMExports()
            const { d2Svg } = await import(${url('../src/p5/gen.mjs')})
            const kept = setTimeout
            let atLimit = null
            globalThis.setTimeout = (fn, ms, ...args) => {
                if (ms !== 77) return kept(fn, ms, ...args)
                atLimit = seen.made
                fn()
            }
            const error = await d2Svg(${JSON.stringify(DATA)}, 77).then(() => null, (err) => err.message)
            process.stdout.write(JSON.stringify({ atLimit, error, ...seen }), () => process.exit(0)) // 有未結束之執行緒時亦退出, 由斷言報錯`)
        assert.deepEqual(r, { atLimit: 0, error: 'p5 render failed: Timeout 77ms exceeded.', made: 1, ended: 1 })
    })

    it('上限預設 10 分鐘, 成功與失敗後皆清除計時器', async function() {
        const kept = [globalThis.setTimeout, globalThis.clearTimeout]
        const asked = []
        const alive = new Set()
        globalThis.setTimeout = (fn, ms, ...a) => {
            const t = kept[0](fn, ms, ...a)
            if (ms >= 60000) {
                asked.push(ms)
                alive.add(t)
            }
            return t
        }
        globalThis.clearTimeout = (t) => {
            alive.delete(t)
            kept[1](t)
        }
        try {
            await d2Svg(DATA)
            await d2Svg({ ...DATA, dir: 'none' }).catch(() => {})
            assert.deepEqual([asked, alive.size], [[600000, 600000], 0])
        }
        finally {
            [globalThis.setTimeout, globalThis.clearTimeout] = kept
        }
    })

    it('匯入本套件時不載入 D2 與 sharp, p5 出圖時才載入; 連續出圖後行程自行結束', function() {
        const r = runChild(`import { registerHooks } from 'module'
            const seen = []
            registerHooks({ load: (u, ctx, next) => { seen.push(u); return next(u, ctx) } })
            const heavy = () => ['@d2lang/d2', 'sharp'].map((n) => seen.some((u) => u.includes('/node_modules/' + n + '/')))
            const { default: WFlowchart } = await import(${url('../src/WFlowchart.mjs')})
            const before = heavy()
            for (let i = 0; i < 3; i++) await WFlowchart(${JSON.stringify(INP)}, { mode: 'p5' })
            process.stdout.write(JSON.stringify([before, heavy()]))`)
        assert.deepEqual(r, [[false, false], [true, true]])
    })

})

describe('p5 之 PNG', function() {

    const DPI = 96 / 72 // 解析度以每吋 96 點之倍數計, 1 個 SVG 單位為 1/72 吋
    // 倍數為 1700 除以寬, 夾在 1.4~2.4 之間
    for (const [name, n, ratio] of [['窄圖用上限 2.4', 1, () => 2.4], ['中等寬度以 1700 為準', 7, (w) => 1700 / w], ['寬圖用下限 1.4', 16, () => 1.4]]) {
        it(`R-FC-P5-02 PNG 之寬依 SVG 之 viewBox 換算: ${name}`, async function() {
            const data = normalizeInput({ nodes: Array.from({ length: n }, (v, i) => ({ id: `n${i}`, label: `節點${i}` })), edges: [] }, 'p5')
            const svg = await genSvg(data)
            const [w, h] = /<svg\b[^>]*?viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg).slice(1).map(Number)
            const k = Math.min(2.4, Math.max(1.4, 1700 / w))
            assert.ok(Math.abs(k - ratio(w)) < 1e-9, `此圖寬 ${w}, 不在所驗之範圍`)
            const png = await genPng(data)
            const [pw, ph] = [png.readUInt32BE(16), png.readUInt32BE(20)]
            assert.ok(Math.abs(pw - w * k * DPI) <= 1 && Math.abs(ph - h * k * DPI) <= 1, `${pw}x${ph}, SVG ${w}x${h}`)
        })
    }

    for (const [name, label] of [['全大寫', 'SYSTEM ARCHITECTURE OVERVIEW FOR OPERATIONS'], ['多行且含標記字元', '資料交換\nWWW <GATEWAY> & MESSAGE WORKFLOW'], ['中文', '資料清洗與彙整作業之統一排程服務中心']]) {
        it(`R-FC-P5-03 標籤不溢出框外亦不貼邊: ${name}`, async function() {
            const data = normalizeInput({ nodes: [{ id: 'a', label, cls: 'blue' }], edges: [] }, 'p5')
            const png = PNG.sync.read(await genPng(data))
            const at = (x, y, i) => png.data[(y * png.width + x) * 4 + i]
            const fill = [1, 3, 5].map((i) => parseInt(PALETTE.blue.fill.slice(i, i + 2), 16))
            const isFill = (x, y) => fill.every((v, i) => Math.abs(v - at(x, y, i)) <= 2)
            const isText = (x, y) => at(x, y, 0) + at(x, y, 1) + at(x, y, 2) < 200 && at(x, y, 3) === 255 // 文字近黑, 框線與填色較亮; 畫布右緣、下緣可能有半透明之像素
            const cols = Array.from({ length: png.width }, (v, x) => x)
            const rows = Array.from({ length: png.height }, (v, y) => y)
            const mid = rows.filter((y) => cols.some((x) => isFill(x, y)))
            const inBox = cols.filter((x) => mid.filter((y) => isFill(x, y)).length > mid.length / 4)
            const text = cols.filter((x) => rows.some((y) => isText(x, y)))
            assert.ok(text.length > 50, '找到文字')
            const svg = await genSvg(data)
            const k = png.width / Number(/viewBox="0 0 ([\d.]+) /.exec(svg)[1]) // 每個 SVG 單位之像素數
            const [left, right] = [text[0] - inBox[0], inBox.at(-1) - text.at(-1)].map((v) => v / k)
            assert.ok(left >= 8 && right >= 8, `左右內距 ${left}、${right}`)
        })
    }

})

describe('p5 之節點次序(R-FC-P5-04)', function() {

    const IDS = ['甲', '乙', '丙']
    // 各標籤於 SVG 之文字座標, 依 axis(x 或 y)由小到大列出
    const order = async (inp, axis) => {
        const svg = await genSvg(normalizeInput(inp, 'p5'))
        const at = (label) => {
            const m = new RegExp(`<text x="([\\d.-]+)" y="([\\d.-]+)"[^>]*>${label}</text>`).exec(svg)
            assert.ok(m, `圖中找得到 ${label}`)
            return Number(m[axis === 'x' ? 1 : 2])
        }
        return [...IDS].sort((a, b) => at(a) - at(b))
    }

    for (const [dir, axis] of [['TB', 'x'], ['BT', 'x'], ['LR', 'y'], ['RL', 'y']]) {
        it(`${dir}: 同一起點之各終點依 edges 之次序排列; 次序倒過來時亦然`, async function() {
            const nodes = ['起', ...IDS].map((id) => ({ id, label: id }))
            const edges = IDS.map((to) => ({ from: '起', to }))
            assert.deepEqual(await order({ dir, nodes, edges }, axis), IDS)
            assert.deepEqual(await order({ dir, nodes, edges: [...edges].reverse() }, axis), [...IDS].reverse())
        })
    }

    it('終點各在不同群組者, 群組亦依 edges 之次序排列', async function() {
        const nodes = [{ id: '起', label: '起' }, ...IDS.flatMap((id) => [{ id: `g${id}`, label: `群${id}`, cls: 'blueG' }, { id, label: id, group: `g${id}` }])]
        assert.deepEqual(await order({ nodes, edges: IDS.map((to) => ({ from: '起', to })) }, 'x'), IDS)
    })

    it('交叉無法避免而兩種次序之交叉數相同者, 依 edges 之次序排列', async function() {
        const nodes = ['起', '迄', ...IDS].map((id) => ({ id, label: id }))
        const edges = ['起', '迄'].flatMap((from) => IDS.map((to) => ({ from, to })))
        assert.deepEqual(await order({ nodes, edges }, 'x'), IDS)
    })

    // 依 edges 之次序排列者之交叉數依序為 1、1、4、1; 另一種次序為 0、0、1、2
    for (const [key, n] of [['電商平台架構圖', 0], ['訂單處理流程圖', 0], ['權限角色關聯圖', 1], ['物聯網平台架構圖', 1]]) {
        it(`依 edges 之次序排列而有交叉者, 取兩種次序中交叉較少者: ${key}`, async function() {
            const svg = await genSvg(FIGURES.find((f) => f.key === key).data)
            assert.equal(svg.match(/<mask id="d2-\d+-cg\d+"/g)?.length ?? 0, n)
        })
    }

})
