// 有效輸入交給引擎之資料(規則帳本規則 9)與 src/common 各函數之行為。以假瀏覽器記錄資料, 不起真瀏覽器(渲染結果由 pN／api-adv 測試把關)
//   golden/engineCalls.json 之值: rich／vertical／reverse 之資料與改前碼 translate 之差異僅限定案行為(空標籤、原型鏈 id 改名、p3 與 p10 之 BT/RL 改 TB、數字轉字串);
//   special 之值為各引擎跳脫表(規則 8)之結果
import assert from 'assert'
import fs from 'fs'
import vm from 'vm'
import cloneDeep from 'lodash-es/cloneDeep.js'
import { cdn, installCdn } from './tools/cdn.mjs'
import { captureCalls, OUTPUTS } from './tools/engineCalls.mjs'
import { FIXTURES } from './tools/engineFixtures.mjs'
import { normalizeInput } from '../src/common/normalize.mjs'
import { safeIds } from '../src/common/safeIds.mjs'
import { createQid } from '../src/common/qid.mjs'
import { toScript } from '../src/common/toScript.mjs'
import { mermaidText } from '../src/common/mermaidText.mjs'
import { deriveLabel } from '../src/common/derive.mjs'
import { colorOf, isGroupCls, PALETTE, EDGE, FONT } from '../src/common/palette.mjs'
import { cdnUrl } from '../src/common/cdn.mjs'

installCdn()

const golden = JSON.parse(fs.readFileSync('./test/golden/engineCalls.json', 'utf8'))
const plain = (v) => JSON.parse(JSON.stringify(v))

// 頁面之每個 inline script 須可剖析(內插之資料與常數不得破壞語法)
function assertScriptsParse(html) {
    const markup = html.replace(/<!--[\s\S]*?-->/g, '') //註解內之 <script> 字樣不是腳本
    const blocks = [...markup.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    for (const code of blocks) {
        assert.doesNotThrow(() => new vm.Script(`(async function() {\n${code}\n})`), 'inline script 語法錯誤')
    }
    return blocks.length
}

// 各產線頁面必須帶到之共用常數(寫法同 toScript)
const EMBEDDED = {
    p2: [toScript(cdnUrl('mermaid11-esm')), toScript(cdnUrl('layout-elk-esm'))],
    p3: [`HALO_COLOR = ${toScript(EDGE.haloColor)}, HALO_W = ${toScript(EDGE.haloWidth)}`],
    p8: [`var PAL = `, `var EDGE = ${toScript(EDGE)}`, `var FONT = ${toScript(`14px ${FONT}`)}`, `var FONT_FAMILY = ${toScript(FONT)}`],
    p10: [`EDGE_LINE = ${toScript(EDGE.line)}, EDGE_TEXT = ${toScript(EDGE.text)}, HALO = ${toScript(EDGE.haloColor)}`],
}

describe('src/common 之行為', function() {

    const N = (id, extra) => ({ id, label: String(id), ...extra })

    it('normalizeInput: id 一律字串, 缺省之 group／title／items 移除, label 與 cls 正規化, 保留其他屬性, 不改動呼叫端', function() {
        const inp = {
            dir: 'LR',
            extra: 1,
            nodes: [
                { id: 'g', label: 'G', cls: 'blueG' },
                { id: 1, title: 3, items: ['a', 2], cls: 'zzzG2', group: 'g', shape: 'x' },
                { id: 'c', title: 'T', items: 'no', cls: 5, group: null },
                { id: 'd', label: 7, cls: 'constructor' },
                { id: 'e', cls: 'purple' },
                { id: 'f', title: 'S', items: Object.assign(new Array(2), { 0: 'p' }) },
            ],
            edges: [{ from: 'g', to: 1, label: 9, kind: 'dashed', fromSide: 'left' }, { from: 'c', to: 'd' }],
        }
        const before_ = structuredClone(inp) //保留稀疏陣列之空位(cloneDeep 會填成 undefined)
        const r = normalizeInput(inp, 'p10')
        assert.deepStrictEqual(plain(r), {
            dir: 'LR',
            nodes: [
                { id: 'g', label: 'G', cls: 'blueG' },
                { id: '1', title: '3', items: ['a', '2'], cls: 'clsOtherG2', group: 'g', shape: 'x', label: '3 (a/2)' },
                { id: 'c', title: 'T', cls: 'clsOther', label: 'T' },
                { id: 'd', label: '7', cls: 'clsOther' },
                { id: 'e', cls: 'purple', label: '' },
                { id: 'f', title: 'S', items: ['p', ''], cls: 'clsOther', label: 'S (p/)' },
            ],
            edges: [{ from: 'g', to: '1', label: '9', kind: 'dashed', fromSide: 'left' }, { from: 'c', to: 'd', label: '' }],
        })
        assert.deepStrictEqual(inp, before_)
    })

    it('normalizeInput: dir 之 BT/RL 除 p3、p10 外皆保留, 該兩者與未知值為 TB', function() {
        const inp = (dir) => ({ dir, nodes: [N('a')], edges: [] })
        for (const mode of ['p1', 'p2', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9']) {
            for (const d of ['TB', 'LR', 'BT', 'RL']) assert.strictEqual(normalizeInput(inp(d), mode).dir, d, `${mode} ${d}`)
        }
        for (const mode of ['p3', 'p10']) {
            assert.deepStrictEqual(['TB', 'LR', 'BT', 'RL'].map((d) => normalizeInput(inp(d), mode).dir), ['TB', 'LR', 'TB', 'TB'], mode)
        }
        assert.strictEqual(normalizeInput(inp('lr'), 'p1').dir, 'TB')
        assert.strictEqual(normalizeInput(inp(undefined), 'p1').dir, 'TB')
    })

    it('safeIds: 只改名與 Object.prototype 成員同名或 length 之 id, 連同 group 與邊端點; 避開既有之別名', function() {
        const data = { dir: 'TB', nodes: [N('id_0'), N('constructor'), N('length', { group: 'constructor' }), N('__proto__'), N('toString')], edges: [{ from: 'constructor', to: 'length' }, { from: 'id_0', to: 'toString' }] }
        const r = safeIds(data)
        assert.deepStrictEqual(r.nodes.map((n) => [n.id, n.group]), [['id_0', undefined], ['id_1', undefined], ['id_2', 'id_1'], ['id_3', undefined], ['id_4', undefined]])
        assert.deepStrictEqual(r.edges, [{ from: 'id_1', to: 'id_2' }, { from: 'id_0', to: 'id_4' }])
        assert.deepStrictEqual(r.nodes.map((n) => n.label), ['id_0', 'constructor', 'length', '__proto__', 'toString'], '顯示文字不變')
        assert.ok(!('group' in r.nodes[0]))
        assert.strictEqual(r.dir, 'TB')
        const same = { dir: 'TB', nodes: [N('a'), N('lengthy')], edges: [] }
        assert.strictEqual(safeIds(same), same, '無須改名者原樣')
    })

    it('mermaidText: 以實體寫法跳脫引號／井號／&／角括號／反引號／反斜線; 另三種僅在出現時跳脫', function() {
        const table = [
            ['', ' '],
            ['a"b', 'a#34;b'],
            ['#', '#35;'],
            ['&', '#38;'],
            ['<>', '#60;#62;'],
            ['`', '#96;'],
            ['\\', '#92;'],
            ['50%', '50%'],
            ['%%x', '#37;#37;x'],
            ['$5', '$5'],
            ['$$x', '#36;#36;x'],
            ['a:b', 'a:b'],
            [':e#', '#58;e#35;'],
            ['fa:fa-x', 'fa#58;fa-x'],
            ['fab:fa-x', 'fab#58;fa-x'],
            ['中文 (1)\n二', '中文 (1)\n二'],
        ]
        for (const [s, want] of table) assert.strictEqual(mermaidText(s), want, JSON.stringify(s))
    })

    it('toScript: JSON 寫法且 < 與 U+2028／U+2029 改為 \\u 跳脫, 值不變', function() {
        const LS = String.fromCharCode(0x2028)
        const PS = String.fromCharCode(0x2029)
        const v = { a: '</script>', b: [LS + PS, 'x<y'] }
        const s = toScript(v)
        assert.ok(!s.includes('<') && !s.includes(LS) && !s.includes(PS))
        assert.ok(s.includes('\\u003c/script>') && s.includes('\\u2028\\u2029'))
        assert.deepStrictEqual(JSON.parse(s), v)
    })

    it('createQid: 加 n_ 前綴, 非英數改底線, 淨化後同名以序號區隔, 同一 id 回同一值; 各實例互不影響', function() {
        const qid = createQid()
        assert.deepStrictEqual([qid('a b'), qid('a-b'), qid('a_b'), qid('a b'), qid('end'), qid('中')], ['n_a_b', 'n_a_b_2', 'n_a_b_3', 'n_a_b', 'n_end', 'n__'])
        assert.strictEqual(createQid()('a-b'), 'n_a_b')
    })

    it('deriveLabel: 標題 (項1/項2); 無項目者只有標題', function() {
        assert.strictEqual(deriveLabel('T', ['a', 'b']), 'T (a/b)')
        assert.strictEqual(deriveLabel('T', []), 'T')
        assert.strictEqual(deriveLabel('T'), 'T')
    })

    it('colorOf／isGroupCls: 只查色票自身之鍵; G／G2 結尾者為群組', function() {
        assert.strictEqual(colorOf('constructor'), PALETTE.blue)
        assert.strictEqual(colorOf('clsOther'), PALETTE.blue)
        assert.strictEqual(colorOf('green'), PALETTE.green)
        assert.deepStrictEqual(['blueG', 'x', 'clsOtherG2', undefined, 'G3'].map(isGroupCls), [true, false, true, false, false])
    })
})

describe('交給引擎之資料(假瀏覽器, 規則帳本規則 9)', function() {

    let mark = null

    before(async function() {
        this.timeout(cdn.hookTimeoutMs)
        await cdn.ensure()
        mark = cdn.violationMark()
    })

    after(function() {
        if (mark) cdn.assertNoViolation(mark)
    })

    for (const [mode, outputs] of Object.entries(OUTPUTS)) {
        for (const output of outputs) {
            it(`[${mode}] ${output}: 四組輸入交給引擎之資料逐字相符, 頁面 script 可剖析且帶共用常數`, async function() {
                for (const [name, input] of Object.entries(FIXTURES)) {
                    const before_ = cloneDeep(input)
                    const { args, html, out, overlap } = await captureCalls(input, mode, output)
                    assert.strictEqual(overlap, 0, `${mode}: 前一步頁面操作未完成即進行下一步`)
                    assert.deepStrictEqual(plain(args), golden[`${mode} ${name} ${output}`], `${mode} ${name} ${output}`)
                    assert.deepStrictEqual(input, before_, '不得改動呼叫端物件')
                    assert.ok(out !== undefined, '應有回傳')
                    for (const h of html) assertScriptsParse(h)
                    for (const snippet of EMBEDDED[mode] ?? []) {
                        assert.ok(html.some((h) => h.includes(snippet)), `${mode} 之頁面缺 ${snippet}`)
                    }
                }
            })
        }
    }

    it('opt.mode 與 opt.output 未給或不在列舉內者取預設(p10／png), 大小寫與空白不符者亦同', async function() {
        for (const v of [undefined, null, 5, '', 'p99', 'P3', ' p3 ', 'constructor', '__proto__', ['p3']]) {
            const { args, out } = await captureCalls(FIXTURES.vertical, v, 'svg')
            assert.deepStrictEqual(plain(args), golden['p10 vertical svg'], `mode ${String(v)}`)
            assert.match(String(out), /^<svg/, `mode ${String(v)}`)
        }
        for (const v of [undefined, null, 7, '', 'jpg', 'SVG', ' svg ', ['svg']]) {
            const { out } = await captureCalls(FIXTURES.vertical, 'p10', v)
            assert.strictEqual(out.toString(), 'PNG', `output ${String(v)}`)
        }
    })

    it('等待頁面就緒之逾時確實交給瀏覽器(第三個引數), 不是當成傳入頁面之資料', async function() {
        const WAIT = { p1: 30000, p2: 90000, p3: 60000, p4: 60000, p6: 60000, p7: 60000, p8: 30000, p9: 60000, p10: 60000 } //p5(D2)不用頁面就緒旗標
        for (const [mode, timeout] of Object.entries(WAIT)) {
            for (const output of mode === 'p9' ? ['png'] : ['png', 'svg']) {
                const { waits } = await captureCalls(FIXTURES.vertical, mode, output)
                assert.ok(waits.length > 0, `${mode} ${output} 未等待頁面就緒`)
                for (const w of waits) assert.deepStrictEqual(w, { arg: null, timeout }, `${mode} ${output}`)
            }
        }
    })

    it('[p6] SVG 版以佔位字傳直線字元, 回傳前換回 |(g-svg 之跳脫缺陷)', async function() {
        const PIPE = String.fromCharCode(0xE002)
        const { args, out } = await captureCalls({ nodes: [{ id: 'a', label: 'x|y' }], edges: [] }, 'p6', 'svg', { svg: `<svg><text>x${PIPE}y${PIPE}</text></svg>` })
        assert.ok(!JSON.stringify(args).includes('x|y'), '頁面不應收到 |')
        assert.ok(JSON.stringify(args).includes(`x${PIPE}y`))
        assert.strictEqual(String(out), '<svg><text>x|y|</text></svg>', '回傳之 SVG 換回 |')
    })

    // 頁內函式以假 window 執行一次, 觀察它對頁面做了什麼
    function runInPage(calls, pick, win) {
        const picked = calls.filter((c) => typeof c.fn === 'function' && pick(c))
        globalThis.window = win
        try {
            for (const c of picked) c.fn(c.arg)
        }
        finally {
            delete globalThis.window
        }
        return picked.length
    }

    it('[p1] 頁面先載入 window.renderFig, 再以 DSL 呼叫之', async function() {
        const { args, html, fns } = await captureCalls(FIXTURES.vertical, 'p1', 'svg')
        assert.ok(html.some((h) => h.includes('window.renderFig = ')), '頁面缺 renderFig')
        const got = []
        runInPage(fns, (c) => c.arg === args[0], { renderFig: (code) => got.push(code) })
        assert.deepStrictEqual(got, [args[0]])
    })

    it('[p1] 群組標題之換行併為一個空白', async function() {
        const input = { nodes: [{ id: 'g', label: '甲\n乙', cls: 'blueG' }, { id: 'a', label: 'a', group: 'g' }], edges: [] }
        const { args } = await captureCalls(input, 'p1', 'svg')
        assert.ok(args[0].includes('["甲 乙"]'), args[0])
    })

    for (const mode of ['p1', 'p2']) {
        it(`[${mode}] SVG 版回傳獨立可剖析之 XML: &nbsp; 改 &#160;、<br> 改 <br/>, 去頭尾空白`, async function() {
            const svg = '  <svg><div>a&nbsp;b<br>c&nbsp;d<br>e</div></svg>  '
            const { out } = await captureCalls(FIXTURES.vertical, mode, 'svg', { svg })
            assert.strictEqual(String(out), '<svg><div>a&#160;b<br/>c&#160;d<br/>e</div></svg>')
        })
    }

    it('[p3] 佔位字對照表交給頁面(window.__literals)', async function() {
        const { fns } = await captureCalls({ nodes: [{ id: 'a', label: 'x[y]' }], edges: [] }, 'p3', 'svg')
        const win = {}
        runInPage(fns, (c) => String(c.fn).includes('__literals'), win)
        assert.ok(win.__literals?.some((s) => s.includes('x[y]')), '頁面未收到對照表')
    })

    it('[p4] SVG 版: 標記與樣式區塊皆無 font-family 時於根節點後插入字型樣式, 已有者不插', async function() {
        const style = '<style>text{font-family:\'Microsoft JhengHei\',sans-serif}</style>'
        const run = async (svg) => String((await captureCalls(FIXTURES.vertical, 'p4', 'svg', { svg })).out)
        const bare = '<svg xmlns="http://www.w3.org/2000/svg"><text>font-family: x</text></svg>'
        assert.strictEqual(await run(bare), bare.replace('>', `>${style}`))
        const styled = '<svg xmlns="http://www.w3.org/2000/svg"><style>text{font-family:A}</style></svg>'
        assert.strictEqual(await run(styled), styled)
    })

    it('[p5] SVG: 標記與 <style> 內之 font-family 改系統中文字型, 文字節點照原樣', async function() {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"><style>.a{font-family: "x";}</style><g font-family="y"><text>font-family: z;</text></g></svg>'
        const out = String((await captureCalls(FIXTURES.vertical, 'p5', 'svg', { svg })).out)
        assert.ok(out.includes('<text>font-family: z;</text>'), '文字節點被改')
        assert.ok(out.includes('.a{font-family:"Microsoft JhengHei","Microsoft YaHei",sans-serif;}'), out)
        assert.match(out, /<g font-family="[^>]*Microsoft JhengHei[^>]*>/)
        assert.ok(!out.includes('="y"'))
    })
})
