// 產圖失敗時之對外錯誤訊息(規則帳本規則 10; R-FC-FAIL-01~06): 帶出原因與公開 CDN 網址, 不帶輸入片段、本機路徑與堆疊
//   頁面以假瀏覽器(經 w-playwright 之 setBrowserTypeForTest)執行: 繪圖庫一律不載入, 頁內腳本以 vm 實跑; 不起真瀏覽器、不連網
//   事件之次序與內容(request → requestfailed／response → console.error → pageerror; 模組之 import() 在 load 之後)同真瀏覽器
import assert from 'assert/strict'
import http from 'http'
import vm from 'vm'
import { EventEmitter } from 'events'
import wpw from 'w-playwright'
import WFlowchart from '../src/WFlowchart.mjs'
import { drawPage } from '../src/common/drawPage.mjs'
import { cdnUrl } from '../src/common/cdn.mjs'
import { cdn, installCdn } from './tools/cdn.mjs'

installCdn()

const NET = 'net::ERR_CONNECTION_RESET'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// 仿 Playwright 之逾時錯誤與請求物件
const timeoutError = (op, ms) => Object.assign(new Error(`page.${op}: Timeout ${ms}ms exceeded.\nCall log:\n  - waiting`), { name: 'TimeoutError' })
const request = (url, errorText, from = null) => ({ url: () => url, failure: () => (errorText ? { errorText } : null), redirectedFrom: () => from })
const response = (req, status, type) => ({ status: () => status, request: () => req, headers: () => (type ? { 'content-type': type } : {}) })
const consoleMsg = (type, text) => ({ type: () => type, text: () => text })

// 任何屬性與呼叫皆可用之替身(頁內腳本所取之 DOM 元素)
const anyEl = new Proxy(function() {}, {
    get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? [][Symbol.iterator] : anyEl),
    apply: () => anyEl,
})

// 以 vm 執行頁面腳本之假頁面; how:
//   'fail'  每個 CDN 請求皆連線失敗
//   'hang'  第一個 CDN 請求懸置
//   函式    請求皆成功, 內嵌腳本於執行前(模組則以其回傳為 import() 之結果)由 how(ctx, page) 備妥環境; 回傳 null 者不執行內嵌腳本
class VmPage extends EventEmitter {

    constructor(how) {
        super()
        this.how = how
        this.urls = []
    }

    context() {
        return { route: async () => {}, on: () => {} }
    }

    load(url) {
        this.urls.push(url)
        const req = request(url, this.how === 'fail' ? NET : '')
        this.emit('request', req)
        if (this.how === 'fail') {
            this.emit('requestfailed', req)
            this.emit('console', consoleMsg('error', `Failed to load resource: ${NET}`))
        }
        else if (this.how !== 'hang') this.emit('requestfinished', req)
    }

    async setContent(html) {
        const page = this
        const con = Object.fromEntries(['log', 'warn', 'error'].map((k) => [k, (...a) => page.emit('console', consoleMsg(k === 'warn' ? 'warning' : k, a.join(' ')))]))
        const document = { title: '', fonts: { ready: Promise.resolve() }, body: anyEl, head: anyEl, getElementById: () => anyEl, createElement: () => anyEl, createElementNS: () => anyEl, querySelector: () => anyEl, querySelectorAll: () => [], addEventListener: () => {} }
        const ctx = this.ctx = vm.createContext({ document, console: con, setTimeout, clearTimeout, requestAnimationFrame: setImmediate, getComputedStyle: () => anyEl, CanvasRenderingContext2D: class {} })
        ctx.window = vm.runInContext('globalThis', ctx)
        const lib = typeof this.how === 'function' ? this.how(ctx, this) : undefined
        ctx.__import = async (url) => {
            this.load(url)
            if (this.how === 'hang') await new Promise(() => {})
            if (this.how === 'fail') throw new TypeError(`Failed to fetch dynamically imported module: ${url}`)
            return { default: lib }
        }
        const markup = html.replace(/<!--[\s\S]*?-->/g, '')
        for (const m of markup.matchAll(/<link[^>]*href="([^"]+)"[^>]*>|<script([^>]*)>([\s\S]*?)<\/script>/g)) {
            const url = m[1] ?? /src="([^"]+)"/.exec(m[2])?.[1]
            if (url) {
                this.load(url)
                if (this.how === 'hang') throw timeoutError('setContent', 30000)
            }
            else if (lib === null) continue
            else if (/module/.test(m[2])) vm.runInContext(`(async () => {${m[3].replace(/\bimport\(/g, '__import(')}\n})()`, ctx) // 不等: load 先於頂層 await 完成
            else {
                try {
                    vm.runInContext(m[3], ctx)
                }
                catch (err) {
                    this.emit('pageerror', err)
                }
            }
        }
    }

    async waitForFunction(fn, arg, { timeout }) {
        for (let i = 0; i < 20; i++) {
            if (await this.evaluate(fn)) return
            await new Promise((resolve) => setImmediate(resolve))
        }
        throw timeoutError('waitForFunction', timeout)
    }

    async evaluate(fn, arg) {
        return typeof fn === 'string' ? vm.runInContext(fn, this.ctx) : vm.runInContext(`(${fn})`, this.ctx)(arg)
    }

    async title() {
        return this.ctx.document.title
    }

    async waitForTimeout() {}
}

const DATA = { nodes: [{ id: 'a', label: '機密標籤甲' }, { id: 'b', label: '機密標籤乙' }], edges: [{ from: 'a', to: 'b', label: '機密連線' }] }

// 以假頁面經統一入口產圖, 回傳 { page, closed, message }
async function failOf(how, mode, output) {
    const page = new VmPage(how)
    let closed = 0
    const browser = {
        newContext: async () => page.context(),
        newPage: async () => page,
        contexts: () => [],
        on: () => {},
        close: async () => {
            closed++
        },
    }
    const restore = wpw.setBrowserTypeForTest({ launch: async () => browser })
    try {
        const err = await WFlowchart(DATA, { mode, output }).then(() => assert.fail(`${mode} ${output} 應失敗`), (e) => e)
        return { page, closed, message: err.message }
    }
    finally {
        restore()
    }
}

// 各瀏覽器產線之全部產圖路徑(p9 只支援 png; p5 不用瀏覽器)
const SITES = ['p1', 'p2', 'p3', 'p4', 'p6', 'p7', 'p8', 'p9', 'p10'].flatMap((mode) => (mode === 'p9' ? ['png'] : ['png', 'svg']).map((output) => [mode, output]))

function assertClean(message) {
    assert.doesNotMatch(message, /機密|\n|\bat\b.*:\d+|file:|[A-Za-z]:[\\/](?!\/)|Call log/, message)
}

describe('產圖失敗之訊息: 各產線(R-FC-FAIL-01、R-FC-FAIL-02)', function() {
    let mark

    before(async function() {
        this.timeout(cdn.hookTimeoutMs)
        await cdn.ensure()
        mark = cdn.violationMark()
    })

    after(function() {
        cdn.assertNoViolation(mark)
    })

    for (const [mode, output] of SITES) {
        it(`R-FC-FAIL-01 ${mode} ${output}: CDN 連線失敗時, 訊息寫明載入失敗與網址(前三筆)、頁面之錯誤`, async function() {
            const { page, closed, message } = await failOf('fail', mode, output)
            const parts = message.split(' | ')
            const urls = page.urls.slice(0, 3)
            assert.ok(urls.length > 0 && urls.every((u) => u.startsWith('https://cdn.jsdelivr.net/npm/')))
            assert.match(parts[0], new RegExp(`^${mode} render failed: \\S`))
            assert.deepEqual(parts.filter((s) => s.startsWith('CDN load failed: ')), urls.map((u) => `CDN load failed: ${u} (${NET})`))
            assert.match(message, /is not defined|Cannot (read|destructure) propert|Failed to fetch dynamically imported module/, '頁面之錯誤: ' + message) // 繪圖庫未定義, 或模組匯入失敗
            if (mode === 'p2' || mode === 'p9') assert.match(parts[0], /Failed to fetch|Cannot destructure/, '頁內回報之準備失敗原因')
            assert.doesNotMatch(message, /is not a function|Failed to load resource/)
            assertClean(message)
            assert.equal(closed, 1, '瀏覽器應關閉一次')
        })

        it(`R-FC-FAIL-01 ${mode} ${output}: CDN 連線懸置時, 訊息寫明逾時與網址`, async function() {
            const { page, closed, message } = await failOf('hang', mode, output)
            const ms = mode === 'p2' ? 90000 : 30000 // p2 之模組在 load 之後才匯入: 為等候就緒之上限; 其餘為載入頁面之上限
            assert.equal(page.urls.length, 1)
            assert.equal(message, `${mode} render failed: Timeout ${ms}ms exceeded. | CDN load failed: ${page.urls[0]} (timed out)`)
            assert.equal(closed, 1, '瀏覽器應關閉一次')
        })
    }

    // 繪圖庫於渲染時拋出之錯誤: 第二行起為輸入片段
    const parseErr = 'Parse error on line 2:\n...a["機密標籤甲"]\n---^\nExpecting X'

    for (const output of ['png', 'svg']) {
        it(`R-FC-FAIL-02 p1 ${output}: mermaid 渲染失敗時, 訊息為其原因`, async function() {
            const { closed, message } = await failOf((ctx) => {
                ctx.mermaid = { initialize: () => {}, render: () => Promise.reject(new Error(parseErr)) }
            }, 'p1', output)
            assert.equal(message, 'p1 render failed: Parse error on line 2:')
            assert.equal(closed, 1)
        })

        it(`R-FC-FAIL-02 p2 ${output}: mermaid 渲染失敗時, 訊息為其原因`, async function() {
            const { message } = await failOf(() => ({ registerLayoutLoaders: () => {}, initialize: () => {}, render: () => Promise.reject(new Error(parseErr)) }), 'p2', output)
            assert.equal(message, 'p2 render failed: Parse error on line 2:')
        })
    }

    // 頁內已就緒, names 所列之函式改為 fn, 其餘成功
    const DRAWS = ['renderFig', 'renderFigSvg', 'renderAndDetect']
    const SNAPS = ['snap', 'snapSvg']
    const stubbed = (names, fn) => (ctx) => {
        for (const k of [...DRAWS, ...SNAPS]) ctx[k] = names.includes(k) ? () => fn(ctx) : async () => ({ ok: true })
        ctx.__ready = ctx.__readySvg = true
        ctx.document.title = 'READY'
        return null
    }

    // 頁內繪圖函式回報失敗, 其間繪圖庫另寫了 console.error
    const reporting = (names) => stubbed(names, async (ctx) => {
        ctx.console.error('引擎之錯誤說明\n    at draw (lib.js:1:2)')
        return { ok: false, err: 'Error: 版面計算失敗\n    at layout (lib.js:3:4)' }
    })
    const EXPECT = 'render failed: Error: 版面計算失敗 | 引擎之錯誤說明'

    for (const [mode, output] of SITES.filter(([m]) => m !== 'p1' && m !== 'p2')) {
        it(`R-FC-FAIL-02 ${mode} ${output}: 頁內繪圖失敗時, 訊息為其原因與頁面之錯誤, 各取第一行`, async function() {
            const { closed, message } = await failOf(reporting(DRAWS), mode, output)
            assert.equal(message, `${mode} ${EXPECT}`)
            assert.equal(closed, 1)
        })
    }

    for (const output of ['png', 'svg']) {
        it(`R-FC-FAIL-02 p6 ${output}: 擷取畫面失敗時同上`, async function() {
            const { message } = await failOf(reporting(SNAPS), 'p6', output)
            assert.equal(message, `p6 ${EXPECT}`)
        })
    }

    // 頁內函式不返回: 整張圖之上限 10 分鐘改以 30 毫秒到期, 其餘計時器照舊
    const hanging = async (names, mode, output) => {
        const kept = globalThis.setTimeout
        let whole = 0
        globalThis.setTimeout = (fn, ms, ...a) => {
            if (ms !== 600000) return kept(fn, ms, ...a)
            whole++
            return kept(fn, 30, ...a)
        }
        try {
            return { ...await failOf(stubbed(names, () => new Promise(() => {})), mode, output), whole }
        }
        finally {
            globalThis.setTimeout = kept
        }
    }

    for (const [mode, output] of SITES) {
        it(`R-FC-FAIL-06 ${mode} ${output}: 頁內繪圖函式不返回時, 於上限以固定訊息結束並關閉瀏覽器`, async function() {
            const { closed, message, whole } = await hanging(DRAWS, mode, output)
            const ms = mode === 'p1' ? 30000 : 600000 // p1 不等繪圖函式返回, 以等候完成之上限為準; 其餘為整張圖之上限
            assert.equal(message, `${mode} render failed: Timeout ${ms}ms exceeded.`)
            assert.deepEqual([closed, whole], [1, 1], '瀏覽器應關閉一次, 整張圖只設一個上限')
        })
    }

    for (const output of ['png', 'svg']) {
        it(`R-FC-FAIL-06 p6 ${output}: 擷取畫面不返回時同上`, async function() {
            const { closed, message } = await hanging(SNAPS, 'p6', output)
            assert.deepEqual([message, closed], ['p6 render failed: Timeout 600000ms exceeded.', 1])
        })
    }

})

describe('產圖失敗之訊息: drawPage(R-FC-FAIL-03、R-FC-FAIL-04)', function() {
    const A = cdnUrl('dagre')
    const B = cdnUrl('joint')
    const HANG = new Promise(() => {})

    // 假頁面: 各步之行為由 steps 指定, 未指定者成功; fn 是否已定義由 steps.fn
    function setup(steps = {}) {
        const page = new EventEmitter()
        const log = []
        Object.assign(page, {
            setContent: async (html, opt) => {
                log.push(['setContent', html, opt])
                await steps.load?.(page)
            },
            waitForFunction: async (fn, arg, opt) => {
                log.push(['wait', fn, arg, opt])
                await steps.ready?.(page)
            },
            evaluate: async (fn) => (typeof fn === 'string' ? steps.fn ?? true : steps.setupErr),
        })
        const browser = {
            newPage: async (opt) => {
                log.push(['newPage', opt])
                return page
            },
        }
        return { browser, page, log }
    }
    const READY = () => true
    const OPT = { label: 'pX', html: '<p>', fn: 'renderFig', ready: READY, timeout: 5000, pageOpt: { deviceScaleFactor: 2 } }
    const messageOf = async (steps, draw = async () => assert.fail('不應進到繪圖'), opt = {}) => {
        const { browser } = setup(steps)
        const err = await drawPage(browser, { ...OPT, ...opt }, draw).then(() => assert.fail('應失敗'), (e) => e)
        assert.equal(err.cause, undefined, '不附原錯誤')
        return err.message
    }
    const failing = (page, url, errorText = NET) => {
        const req = request(url, errorText)
        page.emit('request', req)
        page.emit('requestfailed', req)
    }

    it('R-FC-FAIL-04 成功時回傳 draw 之結果且不輸出; 頁面錯誤與非必要資源之載入失敗不影響結果', async function() {
        const out = []
        const kept = Object.fromEntries(['log', 'warn', 'error', 'info'].map((k) => [k, console[k]]))
        const { browser, page, log } = setup({
            load: (p) => {
                failing(p, A)
                p.emit('pageerror', new Error('x'))
                p.emit('console', consoleMsg('error', 'y'))
            },
        })
        let r
        for (const k of Object.keys(kept)) console[k] = (...a) => out.push(a)
        try {
            r = await drawPage(browser, OPT, async (p) => [p === page, 'result'])
        }
        finally {
            Object.assign(console, kept)
        }
        assert.deepEqual(r, [true, 'result'])
        assert.deepEqual(out, [])
        assert.deepEqual(log, [['newPage', { deviceScaleFactor: 2 }], ['setContent', '<p>', { waitUntil: 'load' }], ['wait', READY, null, { timeout: 5000 }]])
    })

    it('R-FC-FAIL-03 HTTP 錯誤狀態寫明狀態碼, 同一請求只記一筆', async function() {
        const msg = await messageOf({
            fn: false,
            load: (p) => {
                const req = request(A, 'net::ERR_ABORTED')
                p.emit('request', req)
                p.emit('response', response(req, 404, 'text/html'))
                p.emit('requestfailed', req)
            },
        })
        assert.equal(msg, `pX render failed: page setup failed | CDN load failed: ${A} (HTTP 404)`)
    })

    it('R-FC-FAIL-03 開頁失敗: 同一寫法, 只取第一行(其後為瀏覽器之啟動紀錄)', async function() {
        const browser = {
            newPage: async () => {
                throw new Error('browser.newPage: Target page, context or browser has been closed\nBrowser logs:\n\n<launching> C:/private/chrome.exe --user-data-dir=C:/private/x')
            },
        }
        const err = await drawPage(browser, OPT, async () => assert.fail('不應進到繪圖')).then(() => assert.fail('應失敗'), (e) => e)
        assert.equal(err.message, 'pX render failed: Target page, context or browser has been closed')
        assert.equal(err.cause, undefined)
    })

    it('R-FC-FAIL-03 CDN 網址回網頁而非腳本或樣式表: 寫明內容型別與網址, 同一請求只記一筆', async function() {
        const load = (type) => (p) => {
            const req = request(A)
            p.emit('request', req)
            p.emit('response', response(req, 200, type))
            p.emit('requestfinished', req)
        }
        assert.equal(await messageOf({ fn: false, load: load('text/html; charset=utf-8') }), `pX render failed: page setup failed | CDN load failed: ${A} (content type text/html)`)
        for (const type of ['application/javascript', 'text/css; charset=utf-8', 'text/plain', undefined]) {
            assert.equal(await messageOf({ fn: false, load: load(type) }), 'pX render failed: page setup failed', String(type))
        }
    })

    it('R-FC-FAIL-03 被轉址至他站後才失敗或懸置: 列轉址前之 CDN 網址, 不列他站網址', async function() {
        const redirect = (p, errorText) => {
            const first = request(A)
            p.emit('request', first)
            p.emit('response', response(first, 302))
            p.emit('requestfinished', first)
            const next = request('https://example.invalid/login', errorText, first)
            p.emit('request', next)
            return next
        }
        assert.equal(await messageOf({ fn: false, load: (p) => p.emit('requestfailed', redirect(p, NET)) }), `pX render failed: page setup failed | CDN load failed: ${A} (${NET})`)
        assert.equal(await messageOf({
            load: (p) => {
                redirect(p)
                throw timeoutError('setContent', 30000)
            },
        }), `pX render failed: Timeout 30000ms exceeded. | CDN load failed: ${A} (timed out)`)
    })

    it('R-FC-FAIL-03 三筆失敗後另有懸置者: 造成逾時之網址先列, 不因只取前三筆而遺漏', async function() {
        const msg = await messageOf({
            load: (p) => {
                for (const key of ['dagre', 'g6', 'elkjs']) failing(p, cdnUrl(key))
                p.emit('request', request(B))
                throw timeoutError('setContent', 30000)
            },
        })
        assert.equal(msg, `pX render failed: Timeout 30000ms exceeded. | CDN load failed: ${B} (timed out) | ${['dagre', 'g6'].map((k) => `CDN load failed: ${cdnUrl(k)} (${NET})`).join(' | ')}`)
    })

    it('R-FC-FAIL-03 先去重再取前三筆: 重複之頁面錯誤與載入失敗不擠掉其後不同者', async function() {
        const msg = await messageOf({}, async (p) => {
            for (let i = 0; i < 3; i++) {
                failing(p, A)
                p.emit('pageerror', new Error('同一句\n    at x:' + i))
            }
            failing(p, B)
            p.emit('pageerror', new Error('真因'))
            throw new Error('原因')
        })
        assert.equal(msg, `pX render failed: 原因 | CDN load failed: ${A} (${NET}) | CDN load failed: ${B} (${NET}) | 同一句 | 真因`)
    })

    it('R-FC-FAIL-06 整張圖有上限: 開頁、載入、就緒、取繪圖函式與繪圖任一步懸置, 皆以同一寫法之逾時訊息結束', async function() {
        const limit = 40
        const steps = {
            開頁: [{}, undefined, (browser) => Object.assign(browser, { newPage: () => HANG })],
            載入: [{ load: () => HANG }],
            就緒: [{ ready: () => HANG }],
            取繪圖函式: [{ fn: HANG }],
            繪圖: [{}, () => HANG],
        }
        for (const [name, [step, draw = async () => assert.fail('不應進到繪圖'), patch = () => {}]] of Object.entries(steps)) {
            const { browser } = setup(step)
            patch(browser)
            const err = await drawPage(browser, { ...OPT, limit }, draw).then(() => assert.fail('應失敗'), (e) => e)
            assert.equal(err.message, `pX render failed: Timeout ${limit}ms exceeded.`, name)
        }
    })

    it('R-FC-FAIL-06 整張圖之上限預設 10 分鐘(現行最慢案例之 3 倍以上), 成功與失敗後皆清除', async function() {
        const kept = [globalThis.setTimeout, globalThis.clearTimeout]
        const asked = new Map()
        globalThis.setTimeout = (fn, ms) => {
            const t = kept[0](fn, ms)
            asked.set(t, ms)
            return t
        }
        globalThis.clearTimeout = (t) => {
            asked.delete(t)
            kept[1](t)
        }
        try {
            const seen = []
            const { browser } = setup({ load: () => seen.push(...asked.values()) })
            assert.equal(await drawPage(browser, OPT, async () => 'ok'), 'ok')
            assert.deepEqual([seen, asked.size], [[600000], 0])
            await messageOf({}, async () => {
                throw new Error('原因')
            })
            assert.equal(asked.size, 0)
        }
        finally {
            [globalThis.setTimeout, globalThis.clearTimeout] = kept
        }
    })

    it('R-FC-FAIL-04 結束時清除尚未完成之請求之計時器(成功與失敗皆然)', async function() {
        const kept = [globalThis.setTimeout, globalThis.clearTimeout]
        const alive = new Set()
        globalThis.setTimeout = (...a) => {
            const t = kept[0](...a)
            alive.add(t)
            return t
        }
        globalThis.clearTimeout = (t) => {
            alive.delete(t)
            kept[1](t)
        }
        try {
            const hang = (p) => {
                p.emit('request', request(A))
                p.emit('request', request(B))
                assert.equal(alive.size, 3, '對照: 尚未完成時各有一個計時器, 另有整張圖之上限')
            }
            const { browser } = setup({ load: hang })
            assert.equal(await drawPage(browser, OPT, async () => 'ok'), 'ok')
            assert.equal(alive.size, 0, '成功後')
            await messageOf({ load: hang }, async () => {
                throw new Error('原因')
            })
            assert.equal(alive.size, 0, '失敗後')
        }
        finally {
            [globalThis.setTimeout, globalThis.clearTimeout] = kept
        }
    })

    it('R-FC-FAIL-03 逾時: 只列尚未完成之 CDN 請求(已完成者與非 CDN 網址不列)', async function() {
        const msg = await messageOf({
            load: (p) => {
                const done = request(A)
                p.emit('request', done)
                p.emit('response', response(done, 200, 'application/javascript; charset=utf-8'))
                p.emit('requestfinished', done)
                p.emit('request', request('https://example.invalid/x.js'))
                failing(p, 'https://example.invalid/y.js')
                p.emit('request', request(B))
                throw timeoutError('setContent', 30000)
            },
        })
        assert.equal(msg, `pX render failed: Timeout 30000ms exceeded. | CDN load failed: ${B} (timed out)`)
    })

    it('R-FC-FAIL-03 非逾時之失敗不把尚未完成之請求列為逾時', async function() {
        assert.equal(await messageOf({ load: (p) => p.emit('request', request(B)) }, async () => {
            throw new Error('原因')
        }), 'pX render failed: 原因')
    })

    it('R-FC-FAIL-03 就緒條件逾時而繪圖函式未定義: 寫明逾時; 頁內回報之準備失敗優先', async function() {
        const ready = () => {
            throw timeoutError('waitForFunction', 5000)
        }
        assert.equal(await messageOf({ fn: false, ready }), 'pX render failed: Timeout 5000ms exceeded.')
        assert.equal(await messageOf({ fn: false, ready, setupErr: '準備失敗\n    at x' }), 'pX render failed: 準備失敗')
    })

    it('R-FC-FAIL-03 就緒條件逾時而繪圖函式已定義者照常繪圖', async function() {
        const { browser } = setup({
            ready: () => {
                throw timeoutError('waitForFunction', 5000)
            },
        })
        assert.equal(await drawPage(browser, OPT, async () => 'ok'), 'ok')
    })

    it('R-FC-FAIL-03 繪圖中才載入之模組懸置: 以同一上限結束, 寫明逾時與網址', async function() {
        const msg = await messageOf({}, (p) => {
            p.emit('request', request(B))
            return HANG
        }, { timeout: 30 })
        assert.equal(msg, `pX render failed: Timeout 30ms exceeded. | CDN load failed: ${B} (timed out)`)
    })

    it('R-FC-FAIL-04 繪圖中才載入之模組於上限內完成者照常成功', async function() {
        const { browser } = setup()
        const r = await drawPage(browser, OPT, async (p) => {
            const req = request(B)
            p.emit('request', req)
            await sleep(50)
            p.emit('requestfinished', req)
            return 'ok'
        })
        assert.equal(r, 'ok')
    })

    it('R-FC-FAIL-04 繪圖久於上限而請求已完成者照常成功; 成功後仍未完成之請求不成為未處理之拒絕', async function() {
        const rejected = []
        const onRejected = (err) => rejected.push(err)
        process.on('unhandledRejection', onRejected)
        try {
            const { browser } = setup()
            const r = await drawPage(browser, { ...OPT, timeout: 20 }, async (p) => {
                const req = request(A)
                p.emit('request', req)
                p.emit('requestfinished', req)
                await sleep(60)
                p.emit('request', request(B))
                return 'ok'
            })
            assert.equal(r, 'ok')
            await sleep(60)
            assert.deepEqual(rejected, [])
        }
        finally {
            process.off('unhandledRejection', onRejected)
        }
    })

    it('R-FC-FAIL-03 頁面錯誤與載入失敗各取前三筆, 相同者只列一次, 每筆只取第一行並限長度; 載入失敗之 console 訊息不重複列', async function() {
        const long = 'z'.repeat(5000)
        const msg = await messageOf({}, async (p) => {
            for (const key of ['dagre', 'joint', 'g6', 'elkjs']) failing(p, cdnUrl(key))
            p.emit('console', consoleMsg('error', 'Failed to load resource: ' + NET))
            p.emit('console', consoleMsg('warning', '警告'))
            p.emit('pageerror', new Error('錯誤一\n    at x (C:/private/a.mjs:1:2)'))
            p.emit('console', consoleMsg('error', '錯誤一'))
            p.emit('pageerror', new Error(long))
            p.emit('pageerror', new Error('第三筆'))
            p.emit('pageerror', new Error('第四筆'))
            throw new Error('page.evaluate: TypeError: 原因\n    at y (C:/private/b.mjs:3:4)')
        })
        const parts = msg.split(' | ')
        assert.deepEqual(parts.slice(0, 5), ['pX render failed: TypeError: 原因', ...['dagre', 'joint', 'g6'].map((k) => `CDN load failed: ${cdnUrl(k)} (${NET})`), '錯誤一'])
        assert.equal(parts.length, 7)
        assert.equal(parts[6], '第三筆')
        assert.match(parts[5], /^z{100,}/)
        assert.ok(parts[5].length < 260, '單筆限長: ' + parts[5].length)
        assertClean(msg)
    })

    it('R-FC-FAIL-03 沒有說明之錯誤仍有原因', async function() {
        assert.equal(await messageOf({}, async () => {
            throw new Error('')
        }), 'pX render failed: unknown error')
    })

})

describe('產圖失敗之訊息: cdnFetchText(R-FC-FAIL-05)', function() {
    const URL_CSS = cdnUrl('xyflow-css')
    const timeoutOf = AbortSignal.timeout
    let server
    let cdnFetchText
    let limits // 依序要求之時限
    let handler
    let asked // 依序要求之網址
    let hangs // 該案之伺服器不會完成回應

    before(async function() {
        // 另載一份模組: 快取不與其他測試共用
        cdnFetchText = (await import('../src/common/cdn.mjs?renderFail')).cdnFetchText
        server = http.createServer((req, res) => handler(req, res))
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
        // 對 CDN 之請求改送本機伺服器(不連網); 橋接檔之 fetch 補丁拒絕回送位址, 故先還原、測完重裝
        installCdn()()
        const native = globalThis.fetch
        globalThis.fetch = (url, opt) => {
            asked.push(url)
            return native(`http://127.0.0.1:${server.address().port}/`, opt)
        }
        AbortSignal.timeout = (ms) => {
            limits.push(ms)
            return timeoutOf.call(AbortSignal, hangs ? 60 : ms) // 只有等逾時之案縮短; 其餘縮短則整機忙時正常之回應也會逾時
        }
        this.restore = () => {
            globalThis.fetch = native
            AbortSignal.timeout = timeoutOf
            installCdn()
        }
    })

    beforeEach(function() {
        limits = []
        asked = []
        hangs = false
    })

    after(async function() {
        this.restore()
        server.closeAllConnections()
        await new Promise((resolve) => server.close(resolve))
    })

    const messageOf = () => cdnFetchText('xyflow-css').then(() => assert.fail('應失敗'), (e) => e.message)

    it('R-FC-FAIL-05 連線後無回應: 以 30 秒為限, 訊息寫明逾時與網址', async function() {
        hangs = true
        handler = () => {}
        assert.equal(await messageOf(), `CDN load failed: ${URL_CSS} (timed out after 30000 ms)`)
        assert.deepEqual([limits, asked], [[30000], [URL_CSS]])
    })

    it('R-FC-FAIL-05 內容傳到一半停住: 同一時限亦涵蓋', async function() {
        hangs = true
        handler = (req, res) => {
            res.writeHead(200, { 'content-length': '100' })
            res.write('half')
        }
        assert.equal(await messageOf(), `CDN load failed: ${URL_CSS} (timed out after 30000 ms)`)
    })

    it('R-FC-FAIL-05 HTTP 錯誤狀態與連線中斷: 寫明原因與網址', async function() {
        handler = (req, res) => {
            res.writeHead(503)
            res.end('busy')
        }
        assert.equal(await messageOf(), `CDN load failed: ${URL_CSS} (HTTP 503)`)
        handler = (req) => req.socket.destroy()
        assert.match(await messageOf(), /^CDN load failed: \S+ \([A-Z_]+\)$/)
    })

    it('R-FC-FAIL-05 狀態 200 而內容為網頁(代理或登入頁): 寫明內容型別與網址, 不當成樣式表使用', async function() {
        for (const type of ['text/html', 'text/html; charset=utf-8', 'TEXT/HTML']) {
            handler = (req, res) => {
                res.writeHead(200, { 'content-type': type })
                res.end('<html>登入</html>')
            }
            assert.equal(await messageOf(), `CDN load failed: ${URL_CSS} (content type text/html)`, type)
        }
    })

    it('R-FC-FAIL-05 失敗不留快取: 之後取得內容, 再取不重抓', async function() {
        handler = (req, res) => res.end('body{}')
        assert.equal(await cdnFetchText('xyflow-css'), 'body{}')
        assert.equal(await cdnFetchText('xyflow-css'), 'body{}')
        assert.equal(asked.length, 1)
    })

})
