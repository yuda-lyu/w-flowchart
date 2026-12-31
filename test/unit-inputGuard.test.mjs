// 入口之輸入檢查與正規化(規則帳本規則 5): WFlowchart 於載入引擎前以 normalizeInput 檢查一次; 失敗為固定訊息(不含給入之值)且不啟動瀏覽器
//   前半: normalizeInput 之單元斷言(正規化結果); 後半: 經公開入口之無效輸入表(以 setBrowserTypeForTest 替身計啟動次數, 必須為 0)
import assert from 'assert'
import vm from 'vm'
import wpw from 'w-playwright'
import WFlowchart from '../src/WFlowchart.mjs'
import { normalizeInput } from '../src/common/normalize.mjs'
import { LABEL_GIVEN } from '../src/common/derive.mjs'
import { cdn, installCdn } from './tools/cdn.mjs'

// 測試不連 CDN(規則帳本規則 3); 本檔之啟動皆被替身擋下, 此處僅使任何意外之真實啟動仍走本地副本
installCdn()

const N = (id, o = {}) => ({ id, label: id === '' ? 'x' : String(id), cls: 'blue', ...o })
const base = () => ({ dir: 'TB', nodes: [N('a'), N('b'), { id: 'G', label: 'G', cls: 'blueG' }], edges: [{ from: 'a', to: 'b' }] })
const mod = (fn) => {
    const d = base()
    fn(d)
    return d
}

describe('normalizeInput: 正規化結果', function() {

    it('id、group、from、to 之有限數一律轉字串, 1 與 "1" 為同一 id', function() {
        // 對應「id、from、to、group 收非空字串或有限數, 一律轉為字串(1 與 '1' 視為同一 id)」
        const r = normalizeInput({ nodes: [{ id: 1, label: 'a', group: 9 }, { id: 2.5, label: 'b' }, { id: 9, cls: 'blueG' }], edges: [{ from: '1', to: 2.5 }] }, 'p10')
        assert.deepStrictEqual(r.nodes.map((n) => n.id), ['1', '2.5', '9'])
        assert.strictEqual(r.nodes[0].group, '9')
        assert.deepStrictEqual([r.edges[0].from, r.edges[0].to], ['1', '2.5'])
    })

    it('group 未給或 null 者不帶 group 鍵; 給 0 為合法 id', function() {
        const r = normalizeInput({ nodes: [{ id: 0, cls: 'blueG' }, { id: 'a', group: 0 }, { id: 'b', group: null }, { id: 'c' }], edges: [] }, 'p10')
        assert.strictEqual(r.nodes[1].group, '0')
        assert.ok(!('group' in r.nodes[2]))
        assert.ok(!('group' in r.nodes[3]))
    })

    it('label: 未給而只有 items 者為 "項1/項2"; 有給者不受 title 與 items 影響', function() {
        // 對應 README〈Input data〉label: with `items` only it shows `item1/item2`; `label` takes precedence
        const nodes = [{ id: 'a', items: ['x', 2] }, { id: 'b', title: '', items: ['x'] }, { id: 'c', items: [] }, { id: 'd', label: 'L', title: 'T', items: ['x'] }, { id: 'e', label: '', items: ['x'] }]
        assert.deepStrictEqual(normalizeInput({ nodes, edges: [] }, 'p10').nodes.map((n) => n.label), ['x/2', 'x', '', 'L', ''])
    })

    it('label: 有給照用(數字轉字串); 未給而有 title 衍生 "標題 (項1/項2)"; 皆無為空字串', function() {
        // 對應「label 未給而有 title 者沿用現行之衍生規則; 兩者皆無者為空字串(不以 id 代替, 不印 undefined)」
        const r = normalizeInput({
            nodes: [{ id: 'a', label: 5 }, { id: 'b', title: 'T', items: ['x', 2] }, { id: 'c', title: 7 }, { id: 'd' }, { id: 'e', label: '', title: 'T' }, { id: 'f', label: null, title: null }],
            edges: [{ from: 'a', to: 'b' }, { from: 'a', to: 'b', label: 3 }, { from: 'a', to: 'b', label: null }],
        }, 'p10')
        assert.deepStrictEqual(r.nodes.map((n) => n.label), ['5', 'T (x/2)', '7', '', '', ''])
        assert.deepStrictEqual(r.nodes[1].items, ['x', '2'])
        assert.strictEqual(r.nodes[2].title, '7')
        assert.ok(!('title' in r.nodes[3]))
        assert.ok(!('title' in r.nodes[5]))
        assert.deepStrictEqual(r.edges.map((e) => e.label), ['', '3', ''])
    })

    it('items: 非陣列視為未給; 陣列元素轉字串, null/undefined/稀疏空位補空字串', function() {
        const sparse = ['x']
        sparse[2] = 'z'
        const r = normalizeInput({ nodes: [{ id: 'a', title: 'T', items: 'abc' }, { id: 'b', title: 'T', items: sparse }, { id: 'c', title: 'T', items: [null, undefined, 4] }], edges: [] }, 'p10')
        assert.ok(!('items' in r.nodes[0]))
        assert.strictEqual(r.nodes[0].label, 'T')
        assert.deepStrictEqual(r.nodes[1].items, ['x', '', 'z'])
        assert.deepStrictEqual(r.nodes[2].items, ['', '', '4'])
    })

    it('cls: 色票鍵原樣; 不在色票者改固定類別名, G/G2 結尾者仍為群組; 原型鏈上之名稱不算色票鍵', function() {
        // 對應「cls 以 Object.hasOwn 查色票; 不在色票者維持現行外觀…交給引擎之類別名須為合法識別字」
        const cases = [
            ['blue', 'blue'], ['greenG2', 'greenG2'], ['diamond', 'diamond'], ['orangeG2', 'clsOtherG2'],
            ['constructor', 'clsOther'], ['toString', 'clsOther'], ['__proto__', 'clsOther'], ['hasOwnProperty', 'clsOther'],
            ['Blue', 'clsOther'], ['my cls', 'clsOther'], ['', 'clsOther'], [undefined, 'clsOther'], [5, 'clsOther'],
            ['中文G', 'clsOtherG'], ['xG2', 'clsOtherG2'], ['blueg', 'clsOther'],
        ]
        for (const [cls, want] of cases) {
            const r = normalizeInput({ nodes: [{ id: 'a', cls }], edges: [] }, 'p10')
            assert.strictEqual(r.nodes[0].cls, want, JSON.stringify(cls))
        }
    })

    it('以結尾 G/G2 之非色票類別為群組時, 其成員可指向它', function() {
        const r = normalizeInput({ nodes: [{ id: 'g', cls: '中文G' }, { id: 'a', group: 'g' }], edges: [] }, 'p10')
        assert.strictEqual(r.nodes[1].group, 'g')
    })

    it('dir: TB/LR 全產線; BT/RL 除 p3、p10 外皆支援, 該兩者視為 TB; 未給或其他值為 TB', function() {
        // 對應 README〈Input data〉inp.dir: `BT` and `RL` in every mode except `p3` and `p10`; anything else is `TB`
        const d = (dir, mode) => normalizeInput({ dir, nodes: [{ id: 'a' }], edges: [] }, mode).dir
        for (let i = 1; i <= 10; i++) {
            const m = 'p' + i
            assert.strictEqual(d('TB', m), 'TB', m)
            assert.strictEqual(d('LR', m), 'LR', m)
            const all = !['p3', 'p10'].includes(m)
            assert.strictEqual(d('BT', m), all ? 'BT' : 'TB', m)
            assert.strictEqual(d('RL', m), all ? 'RL' : 'TB', m)
            for (const v of [undefined, null, '', 'lr', 'XX', 1]) assert.strictEqual(d(v, m), 'TB', m + ' ' + String(v))
        }
    })

    it('不改動呼叫端物件(節點、邊、items); 回傳為新物件; 對已正規化資料再正規化結果相同', function() {
        const inp = { dir: 'BT', nodes: [{ id: 1, title: 'T', items: [1], group: 2 }, { id: 2, cls: 'xG' }], edges: [{ from: 1, to: 2, label: 9 }] }
        const snap = structuredClone(inp)
        const r = normalizeInput(inp, 'p10')
        assert.deepStrictEqual(inp, snap)
        assert.notStrictEqual(r.nodes[0], inp.nodes[0])
        assert.notStrictEqual(r.nodes[0].items, inp.nodes[0].items)
        assert.notStrictEqual(r.edges[0], inp.edges[0])
        assert.deepStrictEqual(normalizeInput(r, 'p10'), r)
    })

    it('以內部欄位記使用端有沒有給 label(不比對文字): 未給與 null 為未給, 空字串與恰等於衍生文字者為有給; 再正規化不變, 且不隨 JSON 與結構複製送出', function() {
        // 對應 README〈Input data〉label: `label` takes precedence; 標題列之判定見 unit-engineData 之 [p10] 標題列
        const nodes = [{ id: 'a', title: 'T', items: ['x'] }, { id: 'b', title: 'T', items: ['x'], label: 'T (x)' }, { id: 'c', items: ['x'], label: 'x' }, { id: 'd', label: null }, { id: 'e', label: '' }, { id: 'f', label: 0 }]
        const r = normalizeInput({ nodes, edges: [] }, 'p10')
        const want = [false, true, true, false, true, true]
        assert.deepStrictEqual(r.nodes.map((n) => n[LABEL_GIVEN]), want)
        assert.deepStrictEqual(normalizeInput(r, 'p10').nodes.map((n) => n[LABEL_GIVEN]), want)
        assert.deepStrictEqual(Object.keys(r.nodes[1]).sort(), ['cls', 'id', 'items', 'label', 'title'])
        assert.deepStrictEqual(Object.getOwnPropertySymbols(structuredClone(r.nodes[1])), [])
    })

    it('沒有原型之物件與另一執行環境之物件亦為一般物件', function() {
        const bare = (o) => Object.assign(Object.create(null), o)
        const inp = bare({ nodes: [bare({ id: 'a' }), bare({ id: 'b' })], edges: [bare({ from: 'a', to: 'b' })] })
        const foreign = vm.runInNewContext(`({ nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }] })`)
        for (const v of [inp, foreign]) {
            const r = normalizeInput(v, 'p10')
            assert.deepStrictEqual([r.nodes.map((n) => n.id), r.edges.map((e) => [e.from, e.to])], [['a', 'b'], [['a', 'b']]])
        }
    })

    it('節點與邊之其他欄位(align、kind、fromSide)原樣保留', function() {
        const r = normalizeInput({ nodes: [{ id: 'a', align: 'bottom' }, { id: 'b' }], edges: [{ from: 'a', to: 'b', kind: 'dashed', fromSide: 'right' }] }, 'p10')
        assert.strictEqual(r.nodes[0].align, 'bottom')
        assert.strictEqual(r.edges[0].kind, 'dashed')
        assert.strictEqual(r.edges[0].fromSide, 'right')
    })

})

// 無效輸入表: [案名, 輸入, 固定訊息]
const ID = 'must be a non-empty string or a finite number'
const TEXT = 'must be a string or a finite number'
const INVALID = []
for (const v of [undefined, null, 'x', 5, [], {}]) INVALID.push([`inp 為 ${JSON.stringify(v)}`, v, 'invalid inp: must be an object with nodes and edges'])
for (const v of [undefined, null, 'x', {}, []]) INVALID.push([`nodes 為 ${JSON.stringify(v)}`, mod((d) => Object.assign(d, { nodes: v })), 'invalid inp.nodes: must be a non-empty array'])
for (const v of [undefined, null, 'x', {}]) INVALID.push([`edges 為 ${JSON.stringify(v)}`, mod((d) => Object.assign(d, { edges: v })), 'invalid inp.edges: must be an array'])
// 首項無效之陣列不是空陣列: 訊息指到該項
for (const v of [null, undefined, '', []]) INVALID.push([`nodes 為只有 ${JSON.stringify(v)} 之陣列`, { nodes: [v], edges: [] }, 'invalid inp.nodes[0]: must be a plain object'])
INVALID.push(['nodes 為只有 {} 之陣列', { nodes: [{}], edges: [] }, `invalid inp.nodes[0].id: ${ID}`])
INVALID.push(['nodes 為首項無效之多項陣列', { nodes: [null, { id: 'a' }], edges: [] }, 'invalid inp.nodes[0]: must be a plain object'])
for (const v of [null, undefined, 'x', 1, true, []]) {
    INVALID.push([`nodes[1] 為 ${JSON.stringify(v)}`, mod((d) => Object.assign(d.nodes, { 1: v })), 'invalid inp.nodes[1]: must be a plain object'])
    INVALID.push([`edges[0] 為 ${JSON.stringify(v)}`, mod((d) => Object.assign(d.edges, { 0: v })), 'invalid inp.edges[0]: must be a plain object'])
}
// 類別之實例不是一般物件(README〈Input data〉: plain object)
class Item {

    constructor(o) {
        Object.assign(this, o)
    }

}
INVALID.push(['inp 為類別之實例', new Item(base()), 'invalid inp: must be an object with nodes and edges'])
INVALID.push(['nodes[0] 為類別之實例', mod((d) => Object.assign(d.nodes, { 0: new Item(N('a')) })), 'invalid inp.nodes[0]: must be a plain object'])
INVALID.push(['edges[0] 為類別之實例', mod((d) => Object.assign(d.edges, { 0: new Item({ from: 'a', to: 'b' }) })), 'invalid inp.edges[0]: must be a plain object'])
const BAD_ID = [undefined, null, '', NaN, Infinity, -Infinity, true, {}, ['a']]
for (const v of BAD_ID) {
    const s = String(v) + ' ' + JSON.stringify(v)
    INVALID.push([`nodes[0].id 為 ${s}`, mod((d) => Object.assign(d.nodes[0], { id: v })), `invalid inp.nodes[0].id: ${ID}`])
    INVALID.push([`edges[0].from 為 ${s}`, mod((d) => Object.assign(d.edges[0], { from: v })), `invalid inp.edges[0].from: ${ID}`])
    INVALID.push([`edges[0].to 為 ${s}`, mod((d) => Object.assign(d.edges[0], { to: v })), `invalid inp.edges[0].to: ${ID}`])
    if (v !== undefined && v !== null) INVALID.push([`nodes[0].group 為 ${s}`, mod((d) => Object.assign(d.nodes[0], { group: v })), `invalid inp.nodes[0].group: ${ID}`])
}
INVALID.push(['id 重複', mod((d) => Object.assign(d.nodes[1], { id: 'a' })), 'invalid inp.nodes[1].id: must be unique'])
INVALID.push(['id 重複(數字與數字字串)', mod((d) => {
    d.nodes[0].id = 1
    d.nodes[1].id = '1'
    d.edges = []
}), 'invalid inp.nodes[1].id: must be unique'])
INVALID.push(['edges[0].from 不是任何節點', mod((d) => Object.assign(d.edges[0], { from: 'Z' })), 'invalid inp.edges[0].from: must be the id of a node'])
INVALID.push(['edges[0].to 不是任何節點', mod((d) => Object.assign(d.edges[0], { to: 'Z' })), 'invalid inp.edges[0].to: must be the id of a node'])
INVALID.push(['group 指到不存在之 id', mod((d) => Object.assign(d.nodes[0], { group: 'Z' })), 'invalid inp.nodes[0].group: must be the id of a group node'])
INVALID.push(['group 指到非群組節點', mod((d) => Object.assign(d.nodes[0], { group: 'b' })), 'invalid inp.nodes[0].group: must be the id of a group node'])
INVALID.push(['群組包含自己', mod((d) => Object.assign(d.nodes[2], { group: 'G' })), 'invalid inp.nodes[2].group: must not form a containment cycle'])
INVALID.push(['群組互含', mod((d) => {
    d.nodes.push({ id: 'H', cls: 'greenG', group: 'G' })
    d.nodes[2].group = 'H'
}), 'invalid inp.nodes[2].group: must not form a containment cycle'])
INVALID.push(['三層成環', mod((d) => {
    d.nodes.push({ id: 'H', cls: 'greenG', group: 'G' }, { id: 'I', cls: 'greenG', group: 'H' })
    d.nodes[2].group = 'I'
}), 'invalid inp.nodes[2].group: must not form a containment cycle'])
INVALID.push(['成員所在之環(成員本身不在環上, 於環上節點失敗)', mod((d) => {
    d.nodes[0].group = 'G'
    d.nodes[2].group = 'G'
}), 'invalid inp.nodes[2].group: must not form a containment cycle'])
for (const v of [true, {}, ['x'], NaN]) {
    const s = String(v) + ' ' + JSON.stringify(v)
    INVALID.push([`nodes[0].label 為 ${s}`, mod((d) => Object.assign(d.nodes[0], { label: v })), `invalid inp.nodes[0].label: ${TEXT}`])
    INVALID.push([`nodes[0].title 為 ${s}`, mod((d) => Object.assign(d.nodes[0], { title: v })), `invalid inp.nodes[0].title: ${TEXT}`])
    INVALID.push([`nodes[0].items[1] 為 ${s}`, mod((d) => Object.assign(d.nodes[0], { items: ['ok', v] })), `invalid inp.nodes[0].items[1]: ${TEXT}`])
    INVALID.push([`edges[0].label 為 ${s}`, mod((d) => Object.assign(d.edges[0], { label: v })), `invalid inp.edges[0].label: ${TEXT}`])
}

describe('無效輸入: 固定訊息, 且不啟動瀏覽器', function() {

    let launched = 0
    let restore = null
    let mark = null

    before(async function() {
        this.timeout(cdn.hookTimeoutMs)
        await cdn.ensure()
        mark = cdn.violationMark()
    })

    after(function() {
        if (mark) cdn.assertNoViolation(mark)
    })

    beforeEach(function() {
        launched = 0
        restore = wpw.setBrowserTypeForTest({
            launch: async () => {
                launched++
                throw new Error('stub: no real launch')
            },
        })
    })

    afterEach(function() {
        restore()
    })

    for (const [name, inp, message] of INVALID) {
        it(name, async function() {
            await assert.rejects(() => WFlowchart(inp, { mode: 'p10' }), { message })
            assert.strictEqual(launched, 0, '不應啟動瀏覽器')
        })
    }

    it('每一條產線都在啟動瀏覽器之前檢查(群組不存在)', async function() {
        for (let i = 1; i <= 10; i++) {
            await assert.rejects(() => WFlowchart(mod((d) => Object.assign(d.nodes[0], { group: 'Z' })), { mode: 'p' + i }), { message: 'invalid inp.nodes[0].group: must be the id of a group node' }, 'p' + i)
        }
        assert.strictEqual(launched, 0)
    })

    it('失敗訊息不含給入之值', async function() {
        const secret = 'S3CRET-value'
        for (const d of [mod((x) => Object.assign(x.edges[0], { from: secret })), mod((x) => Object.assign(x.nodes[0], { group: secret })), mod((x) => Object.assign(x.nodes[0], { label: { [secret]: 1 } }))]) {
            await assert.rejects(() => WFlowchart(d, { mode: 'p10' }), (e) => !e.message.includes(secret))
        }
    })

    it('opt.mode、opt.output 不在列舉內者取預設而不拒絕(會走到瀏覽器啟動); 只有 opt.debug 恰為 true 時警告, 每鍵一則且不含給入之值', async function() {
        // 通過檢查以正向證據斷言: 走到啟動點(替身使啟動失敗, 且啟動次數增加)
        const got = []
        let n = 0
        const run = async (o) => {
            await assert.rejects(() => WFlowchart(base(), { ...o, funLog: (msg, info) => got.push([info.key, msg]) }), { message: /browser launch failed/ })
            n++
            assert.strictEqual(launched, n, JSON.stringify(o))
        }
        for (const o of [{ mode: 'S3CRET' }, { mode: 'constructor' }, { mode: ' P10 ' }, { mode: 5 }, { output: 'S3CRET' }, { output: ' SVG ' }, { output: 7 }]) {
            for (const debug of [undefined, 1, 'true']) await run({ ...o, debug })
        }
        assert.deepStrictEqual(got, [], '未開 debug 不警告')
        await run({ mode: 'p10', output: 'png', debug: true })
        assert.deepStrictEqual(got, [], '有效值不警告')
        // 同鍵同原因之警告每行程只出一次(wsemi getOptReader), 故開 debug 之無效值只在本案給
        await run({ mode: 'S3CRET', output: 'S3CRET', debug: true })
        assert.deepStrictEqual(got.map(([key]) => key), ['mode', 'output'])
        assert.ok(got[0][1].includes(`'p10'`) && got[1][1].includes(`'png'`), JSON.stringify(got))
        assert.ok(got.every(([, msg]) => !msg.includes('S3CRET')), JSON.stringify(got))
    })

    it('opt 不是物件者視為未給', async function() {
        for (const opt of [null, 5, 'p3', []]) await assert.rejects(() => WFlowchart(base(), opt), { message: /browser launch failed/ })
        assert.strictEqual(launched, 4)
    })

    it('p9 之 svg(兩個有效值不能並用)為固定訊息, 不啟動瀏覽器', async function() {
        await assert.rejects(() => WFlowchart(base(), { mode: 'p9', output: 'svg' }), { message: `invalid opt.output: mode p9 supports 'png' only` })
        assert.strictEqual(launched, 0)
    })

})
