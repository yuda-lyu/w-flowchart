// 嵌入頁面之資料(規則帳本規則 7): 寫進 inline script 本體之插值一律為 toScript(...); 以原始碼掃描守住, 掃描器另以正反例自測
/* eslint-disable no-template-curly-in-string -- 掃描器自測之字串樣本本就含 ${ */
import assert from 'assert'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { dirname, resolve, join, relative } from 'path'
import { toScript } from '../src/common/toScript.mjs'

const __dir = dirname(fileURLToPath(import.meta.url))
const SRC = resolve(__dir, '..', 'src')

// 去掉整行註解與「空白+//+空白」起首之行尾註解(頁面網址之 https:// 前無空白, 不受影響)
const stripComments = (txt) => txt.split('\n').map((l) => (/^\s*\/\//.test(l) ? '' : l.replace(/\s\/\/\s.*$/, ''))).join('\n')

// 自 start(指向 `${` 之後)起依大括號深度取出插值運算式
function readExpr(s, start) {
    let depth = 1
    let i = start
    for (; i < s.length && depth; i++) {
        if (s[i] === '{') depth++
        else if (s[i] === '}') depth--
    }
    return { expr: s.slice(start, i - 1).trim(), end: i }
}

// 運算式整個為一次 toScript(...) 呼叫(括號配對至末尾)
function isToScript(expr) {
    if (!expr.startsWith('toScript(')) return false
    let depth = 0
    for (let i = 'toScript'.length; i < expr.length; i++) {
        if (expr[i] === '(') depth++
        else if (expr[i] === ')' && --depth === 0) return i === expr.length - 1
    }
    return false
}

// 回傳違規清單: ① (僅 .mjs: Node 端會求值之樣板)inline script 本體內未跳脫之 ${...} 不是 toScript(...) 者
//              ② 以字串串接組 script 本體者  ③ 以 addScriptTag/addInitScript 注入者
function scan(source, { html = false } = {}) {
    const txt = stripComments(source)
    const bad = []
    for (const m of (html ? [] : txt.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))) {
        const re = /(?<!\\)\$\{/g
        for (let i = re.exec(m[1]); i; i = re.exec(m[1])) {
            const { expr, end } = readExpr(m[1], i.index + 2)
            if (!isToScript(expr)) bad.push('interpolation: ' + expr)
            re.lastIndex = end // 運算式內之巢狀 ${} 屬同一次求值, 不另計
        }
    }
    for (const m of txt.matchAll(/<script\b[^>]*>['"`]\s*\+/g)) bad.push('concat: ' + m[0])
    for (const m of txt.matchAll(/\b(addScriptTag|addInitScript)\b/g)) bad.push('inject: ' + m[0])
    return bad
}

function listSources(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = join(dir, e.name)
        return e.isDirectory() ? listSources(p) : (/\.(mjs|html)$/.test(e.name) ? [p] : [])
    })
}

describe('嵌入頁面之資料一律經 toScript', function() {

    it('toScript: 結果不含 < 與 U+2028/U+2029, 且可還原為原值', function() {
        const v = { a: '</script><img src=x onerror=alert(1)>', b: 'x' + String.fromCharCode(0x2028) + 'y' + String.fromCharCode(0x2029), c: ['<', 1, true, null] }
        const s = toScript(v)
        assert.ok(!s.includes('<'))
        assert.ok(!s.includes(String.fromCharCode(0x2028)) && !s.includes(String.fromCharCode(0x2029)))
        assert.deepStrictEqual(JSON.parse(s), v)
    })

    it('掃描器自測: 違規寫法被抓出', function() {
        assert.strictEqual(scan('const h = `<script>var a = ${JSON.stringify(x)}</script>`').length, 1)
        assert.strictEqual(scan('const h = `<script type="module">\n  import(\'${url}\')\n</script>`').length, 1)
        assert.strictEqual(scan('const h = `<script>a=${x};b=${toScript(y)}</script>`').length, 1)
        assert.strictEqual(scan('const h = "<script>" + code + "</script>"').length, 1)
        assert.strictEqual(scan('await page.addScriptTag({ content: code })').length, 1)
        assert.strictEqual(scan('const h = `<script>a=${toScript(x) + y}</script>`').length, 1)
        assert.strictEqual(scan('const h = `<script>a=${toScript(x)}${toScript(`p ${q}`)}${q}</script>`').length, 1)
    })

    it('掃描器自測: 合法寫法不誤報', function() {
        assert.deepStrictEqual(scan('const h = `<script>var a = ${toScript(x)}</script><script src="${url}"></script>`'), [])
        assert.deepStrictEqual(scan('// 註解提到 <script> 不算\nconst h = `${cdnScript(\'g6\')}<script>var a=1</script>` // 行尾 <script> 註解'), [])
        assert.deepStrictEqual(scan('const h = `<script>var t = \\${z}</script>`'), []) // 原始碼中跳脫之 \${ 由頁面求值, Node 端不插值
        assert.deepStrictEqual(scan('<script>const s = `${n}`</script>', { html: true }), []) // 靜態 HTML 檔之 ${} 由頁面求值, Node 端不插值
    })

    it('p9 之 HTML 模板於 Node 端只以 cdnScript/cdnStyle 置換佔位, 不插入資料', function() {
        const txt = fs.readFileSync(resolve(SRC, 'p9', 'gen.mjs'), 'utf8')
        const reps = [...txt.matchAll(/\.replace\(('[^']*'), \(\) => (\w+)\('[^']*'\)\)/g)]
        assert.strictEqual(reps.length, 5)
        assert.strictEqual((txt.match(/\.replace\(/g) || []).length, 5, '出現置換以外之 .replace( 寫法')
        for (const r of reps) assert.ok(['cdnScript', 'cdnStyle'].includes(r[2]), r[2])
    })

    it('src 全部檔案無違規(且確實掃到含 inline script 之產線)', function() {
        const files = listSources(SRC)
        const withInline = []
        const bad = []
        for (const f of files) {
            const txt = fs.readFileSync(f, 'utf8')
            if (/<script\b[^>]*>\s*\n/.test(stripComments(txt))) withInline.push(relative(SRC, f).replace(/\\/g, '/'))
            for (const b of scan(txt, { html: f.endsWith('.html') })) bad.push(relative(SRC, f) + ' ' + b)
        }
        assert.deepStrictEqual(bad, [])
        // 站點全集: 有 inline script 本體之檔(p1,p2,p3,p4,p6,p7,p8,p10,p9/page9.html)
        assert.deepStrictEqual(withInline.sort(), ['p1/gen.mjs', 'p10/gen.mjs', 'p2/gen.mjs', 'p3/gen.mjs', 'p4/gen.mjs', 'p6/gen.mjs', 'p7/gen.mjs', 'p8/gen.mjs', 'p9/page9.html'])
    })

})
