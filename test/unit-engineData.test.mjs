// 有效輸入交給引擎之資料(規則帳本規則 9)與 src/common 各函數之行為。以假瀏覽器記錄資料, 不起真瀏覽器(渲染結果由 pN／api-adv 測試把關)
//   golden/engineCalls.json 之值: rich／vertical／reverse 之資料與改前碼 translate 之差異僅限定案行為(空標籤、原型鏈 id 改名、p3 與 p10 之 BT/RL 改 TB、數字轉字串);
//   rich 另含沒有成員之群組(p2、p6、p10 以節點承載)與不在色票之 cls(p3 另宣告樣式); special 之值為各引擎跳脫表(規則 8)之結果
import assert from 'assert'
import fs from 'fs'
import vm from 'vm'
import { spawnSync } from 'child_process'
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
import { containerIds } from '../src/common/containers.mjs'
import { freeChar } from '../src/common/freeChar.mjs'
import { withHtmlNs, withRootFont } from '../src/common/standaloneSvg.mjs'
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

const P10_FONT = '\'Microsoft JhengHei\',\'微軟正黑體\',sans-serif'

// 各產線頁面必須帶到之共用常數(寫法同 toScript)
const EMBEDDED = {
    p2: [toScript(cdnUrl('mermaid11-esm')), toScript(cdnUrl('layout-elk-esm'))],
    p3: [`HALO_COLOR = ${toScript(EDGE.haloColor)}, HALO_W = ${toScript(EDGE.haloWidth)}`, `font-family:${FONT}">`],
    p8: [`var PAL = `, `var EDGE = ${toScript(EDGE)}`, `var FONT = ${toScript(`14px ${FONT}`)}`, `var FONT_FAMILY = ${toScript(FONT)}`],
    p10: [`EDGE_LINE = ${toScript(EDGE.line)}, EDGE_TEXT = ${toScript(EDGE.text)}, HALO = ${toScript(EDGE.haloColor)}`, `.lbl{font-family:${P10_FONT}}`],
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

    it('deriveLabel: 標題 (項1/項2); 無項目者只有標題; 無標題者只列項目, 不帶括號', function() {
        assert.strictEqual(deriveLabel('T', ['a', 'b']), 'T (a/b)')
        assert.strictEqual(deriveLabel('T', []), 'T')
        assert.strictEqual(deriveLabel('T'), 'T')
        assert.strictEqual(deriveLabel(undefined, ['a', 'b']), 'a/b')
        assert.strictEqual(deriveLabel('', ['a']), 'a')
        assert.strictEqual(deriveLabel(undefined, undefined), '')
    })

    it('containerIds: 只含有成員之群組(含成員為群組者)', function() {
        const ids = containerIds([N('p', { cls: 'blueG' }), N('g', { cls: 'blueG', group: 'p' }), N('h', { cls: 'blueG' }), N('m', { group: 'h' }), N('a')])
        assert.deepStrictEqual([...ids], ['p', 'h'])
    })

    it('freeChar: 取第一個不在文字內之私用區字元', function() {
        assert.strictEqual(freeChar('一般文字|'), '\u{E000}')
        assert.strictEqual(freeChar('\u{E000}x\u{E001}\u{E003}'), '\u{E002}')
    })

    it('withHtmlNs: 只對 foreignObject 內沒有命名空間之 div 補上, 其餘不動', function() {
        const NS = 'xmlns="http://www.w3.org/1999/xhtml"'
        assert.strictEqual(withHtmlNs('<foreignObject x="1"><div class="a"><div>t</div></div></foreignObject><foreignObject><div>u</div></foreignObject>'),
            `<foreignObject x="1"><div ${NS} class="a"><div>t</div></div></foreignObject><foreignObject><div ${NS}>u</div></foreignObject>`)
        const has = `<foreignObject><div style="a" ${NS}>t</div></foreignObject><text>div</text>`
        assert.strictEqual(withHtmlNs(has), has)
    })

    it('withRootFont: 只寫到根元素', function() {
        assert.strictEqual(withRootFont('<svg width="1"><svg/></svg>', FONT), `<svg font-family="${FONT}" width="1"><svg/></svg>`)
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

    it('[p6] SVG 版以佔位字傳直線字元, 回傳前換回 |(g-svg 之跳脫缺陷); 佔位字取輸入中沒有之字元, 原有之私用區字元照原文', async function() {
        // [節點標籤, 邊標籤, 應取之佔位字]: 節點 id、節點標籤與邊標籤內之字元都要避開
        const [E0, E1, E2, E3] = [0xE000, 0xE001, 0xE002, 0xE003].map((c) => String.fromCharCode(c))
        for (const [id, label, edge, pipe] of [['a', 'x|y', 'k', E0], ['a', `x|y${E0}`, `k${E1}`, E2], [`a${E2}`, `x|y${E0}`, `k${E1}`, E3]]) {
            const input = { nodes: [{ id, label }], edges: [{ from: id, to: id, label: edge }] }
            const { args, out } = await captureCalls(input, 'p6', 'svg', { svg: `<svg><text>x${pipe}y${pipe}${E2 === pipe ? '' : E2}</text></svg>` })
            assert.ok(!JSON.stringify(args).includes('x|y'), '頁面不應收到 |')
            assert.ok(JSON.stringify(args).includes(`x${pipe}y`), JSON.stringify([id, label, edge]))
            assert.strictEqual(String(out), `<svg><text>x|y|${E2 === pipe ? '' : E2}</text></svg>`, '回傳之 SVG 只換回佔位字')
        }
    })

    it('[p2] 子群組方向與外層主軸垂直: 外層直向(TB、BT)者內層 LR, 外層橫向(LR、RL)者內層 TB', async function() {
        for (const [dir, inner] of [['TB', 'LR'], ['BT', 'LR'], ['LR', 'TB'], ['RL', 'TB']]) {
            const { args } = await captureCalls({ dir, nodes: [{ id: 'g', label: 'g', cls: 'blueG' }, { id: 'a', label: 'a', group: 'g' }], edges: [] }, 'p2', 'svg')
            const [code] = args[0]
            assert.match(code, new RegExp(`flowchart ${dir}\\n`))
            assert.deepStrictEqual(code.match(/direction \w+/g), [`direction ${inner}`], dir)
        }
    })

    it('[p3] 不在色票之 cls 亦有樣式指令, 顏色同預設配色; 色票內者之指令不因此增減', async function() {
        const directives = async (...cls) => {
            const { args } = await captureCalls({ nodes: cls.map((c, i) => ({ id: `n${i}`, label: `n${i}`, cls: c })), edges: [] }, 'p3', 'svg')
            return args.find((v) => typeof v === 'string').match(/^#\.\w+: fill=.*$/gm)
        }
        const base = await directives('blue')
        assert.strictEqual(base.length, Object.keys(PALETTE).length - 1, 'diamond 用內建菱形, 不另宣告')
        const more = (await directives('nope', 'nopeG', 'nopeG2', 'nope')).filter((s) => !base.includes(s))
        const look = `fill=${PALETTE.blue.fill} stroke=${PALETTE.blue.stroke}`
        assert.deepStrictEqual(more.map((s) => s.replace(/^#\.\w+: /, '')), [look, look, look])
        assert.strictEqual(new Set(more).size, 3, '三種類別各自宣告')
        assert.deepStrictEqual((await directives('nope')).slice(0, base.length), base)
    })

    it('[p6] 邊之端點為群組者改接其第一個葉節點; 只含空群組之群組接到該空群組, 空群組以節點承載', async function() {
        const G = (id, group) => ({ id, label: id, cls: 'blueG', group })
        const input = { nodes: [G('p'), G('q', 'p'), G('r', 'q'), { id: 'a', label: 'a' }, G('s'), { id: 'b', label: 'b', group: 's' }], edges: [{ from: 'a', to: 'p' }, { from: 's', to: 'q' }, { from: 'r', to: 's' }] }
        const { args } = await captureCalls(input, 'p6', 'svg')
        const { nodes, combos, edges } = args[0][0]
        assert.deepStrictEqual(nodes.map((n) => n.id), ['r', 'a', 'b'])
        assert.deepStrictEqual(combos.map((c) => c.id), ['p', 'q', 's'])
        assert.deepStrictEqual(edges.map((e) => [e.source, e.target]), [['a', 'r'], ['b', 'r'], ['r', 'b']])
    })

    it('[p10] 標題列: 由標題與項目衍生 label 者取標題(沒有標題即留白), 使用端另給 label 者以 label 為準', async function() {
        const nodes = [
            { id: 'a', title: '標題', items: ['一', '二'] },
            { id: 'b', title: '標題', label: '標籤', items: ['一'] },
            { id: 'c', label: '標籤', items: ['一'] },
            { id: 'd', items: ['一', '二'] },
            { id: 'e', title: '標題', label: '', items: ['一'] },
            { id: 'f', title: '標題', label: '標籤' },
            // 使用端所給者恰等於衍生之文字: 仍以 label 為準
            { id: 'g', title: '標題', label: '標題 (一/二)', items: ['一', '二'] },
            { id: 'h', label: '一/二', items: ['一', '二'] },
        ]
        const { args } = await captureCalls({ nodes, edges: [] }, 'p10', 'svg')
        assert.deepStrictEqual(args[0].nodes.map((n) => [n.items ? n.title : null, n.label]), [['標題', '標題 (一/二)'], ['標籤', '標籤'], ['標籤', '標籤'], ['', '一/二'], ['', ''], [null, '標籤'], ['標題 (一/二)', '標題 (一/二)'], ['一/二', '一/二']])
        assert.deepStrictEqual(args[0].nodes.flatMap((n) => Object.getOwnPropertySymbols(n)), [], '內部欄位不交給頁面')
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

    for (const [mode, font] of [['p3', FONT], ['p10', P10_FONT]]) {
        it(`[${mode}] SVG 版回傳獨立可剖析之 XML: 根元素帶字型, &nbsp; 改 &#160;, 去頭尾空白`, async function() {
            const svg = '  <svg width="9"><text>a&nbsp;b</text><text>c&nbsp;d</text></svg>  '
            const { out } = await captureCalls(FIXTURES.vertical, mode, 'svg', { svg })
            assert.strictEqual(String(out), `<svg font-family="${font}" width="9"><text>a&#160;b</text><text>c&#160;d</text></svg>`)
        })
    }

    for (const mode of ['p7', 'p8']) {
        it(`[${mode}] SVG 版回傳獨立可剖析之 XML: 每一處 &nbsp; 皆改 &#160;`, async function() {
            const svg = '<svg width="100%" height="100%"><g transform="x"><text>a&nbsp;b</text><text>c&nbsp;d</text></g></svg>'
            const { out } = await captureCalls(FIXTURES.vertical, mode, 'svg', { svg })
            const s = String(out)
            assert.ok(s.endsWith('<g transform="x"><text>a&#160;b</text><text>c&#160;d</text></g></svg>'), s.slice(-120))
        })
    }

    it('[p10] 群組之 align 交給頁面, 未給者不帶', async function() {
        const nodes = [{ id: 'g', label: 'G', cls: 'blueG', align: 'center' }, { id: 'h', label: 'H', cls: 'blueG' }, { id: 'a', label: 'A', group: 'g' }, { id: 'b', label: 'B', group: 'h' }]
        const { args } = await captureCalls({ nodes, edges: [] }, 'p10', 'svg')
        assert.deepStrictEqual(args[0].groups.map((g) => [g.id, g.align]), [['g', 'center'], ['h', undefined]])
    })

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

    it('[p8] SVG 內嵌之樣式表逐字相同(內容含 $&、$`、$$ 等取代寫法者亦然)', function() {
        // 另起行程: 樣式表只取一次並留在模組內, 同行程之其他測試可能已取過
        const css = '.a::after{content:"$& $` $\' $$ $1"}'
        const url = (p) => JSON.stringify(new URL(p, import.meta.url).href)
        const r = spawnSync(process.execPath, ['--input-type=module'], {
            windowsHide: true,
            encoding: 'utf8',
            input: `import { captureCalls } from ${url('./tools/engineCalls.mjs')}
                globalThis.fetch = async () => new Response(${JSON.stringify(css)})
                const { out } = await captureCalls({ nodes: [{ id: 'a', label: 'a' }], edges: [] }, 'p8', 'svg')
                process.stdout.write(out, () => process.exit(0))`,
        })
        assert.strictEqual(r.status, 0, r.stderr)
        assert.strictEqual(r.stdout.match(/<style>(.*)\n/)[1], css)
        assert.strictEqual(r.stdout.match(/<g transform/g).length, 1)
    })

    it('[p5] SVG: 標記與 <style> 內之 font-family 改系統中文字型, 文字節點照原樣', async function() {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"><style>.a{font-family: "x";}</style><g font-family="y"><text>font-family: z;</text></g></svg>'
        const out = String((await captureCalls(FIXTURES.vertical, 'p5', 'svg', { svg })).out)
        assert.ok(out.includes('<text>font-family: z;</text>'), '文字節點被改')
        assert.ok(out.includes('.a{font-family:"Microsoft JhengHei","Microsoft YaHei",sans-serif;}'), out)
        assert.match(out, /<g font-family="[^>]*Microsoft JhengHei[^>]*>/)
        assert.ok(!out.includes('="y"'))
    })

    // 引擎所回之邊: 路徑 d 後接標籤; 標籤字級 20 者, 其中心在基線上方 7
    const p5Edge = (d, text, wrap = (s) => s) => `<svg xmlns="http://www.w3.org/2000/svg"><g class="e">${wrap(`<path d="${d}" fill="none" class="connection stroke-B1" style="stroke-width:1.5;"/>`)}${text}</g></svg>`
    const p5Text = (x, y, body = '甲') => `<text x="${x}" y="${y}" class="text fill-N2" style="text-anchor:middle;font-size:20px">${body}</text>`
    const p5Out = async (svg) => String((await captureCalls(FIXTURES.vertical, 'p5', 'svg', { svg })).out)

    it('[p5] SVG: 邊標籤之中心移到所屬曲線上離原位置最近之點', async function() {
        const line = 'M 0 0 L 100 0 L 100 80'
        const curve = 'M 0 0 C 0 100 100 100 100 0' // 中點為 (50, 75)
        const rows = '<tspan x="50" dy="0">甲</tspan><tspan x="50" dy="24">乙</tspan>' // 兩行之中心在首行中心下方 12
        const cut = (s) => `<g mask="url(#d2-1-cg1)">${s}</g>`
        for (const [name, d, text, move, wrap] of [
            ['直線', line, p5Text(50, 27), '0 -20'],
            ['直線之第二段', line, p5Text(130.5, 47), '-30.5 0'],
            ['超出線端者取端點', line, p5Text(90, 117), '10 -30'],
            ['曲線', curve, p5Text(50, 97), '0 -15'],
            ['曲線接直線', `${curve} L 300 0`, p5Text(200, -3), '0 10'],
            ['座標為負', 'M -100 -50 L 0 -50', p5Text(-50, -33), '0 -10'],
            ['多行', line, p5Text(50, 27, rows), '0 -32'],
            ['已在線上', line, p5Text(50, 7), '0 0'],
            ['交叉處留缺口者外包一層', line, p5Text(50, 27), '0 -20', cut],
        ]) {
            const out = await p5Out(p5Edge(d, text, wrap))
            assert.ok(out.includes(text.replace('<text ', `<text transform="translate(${move})" `)), `${name}: ${/<text[^>]*>/.exec(out)}`)
        }
    })

    it('[p5] SVG: 移除標籤下之白底與截斷線之遮罩(連同其引用), 交叉處之缺口與其他內容照原樣', async function() {
        const mask = (id) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="9" height="9"><rect width="9" height="9" fill="white"></rect><rect x="1" fill="black"></rect></mask>`
        const svg = (masks, edge, wash) => `<svg xmlns="http://www.w3.org/2000/svg"><defs>${masks}</defs><g class="e"><g mask="url(#d2-12-cg1)"><path d="M 0 0 L 9 0" class="connection"${edge}/></g>${wash}</g><g class="n"><rect class="shape" width="5"/></g></svg>`
        const out = await p5Out(svg(mask('d2-12') + mask('d2-12-cg1'), ' mask="url(#d2-12)"', '<rect x="1" y="2" width="3" height="4" class="edge-label-wash fill-N7" />'))
        const want = svg(mask('d2-12-cg1'), '', '')
        assert.strictEqual(out.replace(/<style>[\s\S]*?<\/style>/g, ''), want)
        assert.match(out, /\.text\{[^}]*paint-order:stroke;stroke:#ffffff;stroke-width:3\.5px;/)
    })

    it('[p5] 一行之半形字比全形字多 8 個以上之矩形節點指定框寬, 其餘用引擎之框寬', async function() {
        const widthOf = async (label, cls = 'blue') => {
            const { args } = await captureCalls({ nodes: [{ id: 'a', label, cls }], edges: [] }, 'p5', 'svg')
            const w = /\n\s*width: (\d+)\n/.exec(args[0].fs.index)?.[1]
            return w === undefined ? null : Number(w)
        }
        for (const label of ['ABCDEFG', '中ABCDEFGH', '中文字ABCDEFG\n中文', 'ABCD\nEFGH', ' '.repeat(20), '']) assert.strictEqual(await widthOf(label), null, label)
        for (const label of ['ABCDEFGH', '中ABCDEFGHI', '中文\nABCDEFGH', '<b>&amp;', 'ＡABCDEFGHI', '、ABCDEFGHI', '한ABCDEFGHI']) assert.ok(await widthOf(label) > 32, label)
        assert.strictEqual(await widthOf('ABCDEFGHIJKL', 'diamond'), null)
        assert.strictEqual(await widthOf('ABCDEFGHIJKL', 'blueG'), await widthOf('ABCDEFGHIJKL'), '沒有成員之群組同一般節點')
        const { args } = await captureCalls({ nodes: [{ id: 'g', label: 'ABCDEFGHIJKL', cls: 'blueG' }, { id: 'a', label: '甲', group: 'g' }], edges: [] }, 'p5', 'svg')
        assert.ok(!args[0].fs.index.includes('width:'), '有成員之群組依成員定框')
        // 框寬為字寬加 32: 字數加倍者, 字寬亦加倍
        const [one, two] = [await widthOf('ABCDEFGHIJ'), await widthOf('ABCDEFGHIJABCDEFGHIJ')]
        assert.ok(Math.abs((two - 32) - (one - 32) * 2) <= 3, `${one} ${two}`)
    })
})
