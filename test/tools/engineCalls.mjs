// 以假瀏覽器(經 w-playwright 之 setBrowserTypeForTest)與 D2 之替身, 記下各產線交給引擎之資料; 不起真瀏覽器
import wpw from 'w-playwright'
import { D2 } from '@d2lang/d2'
import WFlowchart from '../../src/WFlowchart.mjs'

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" width="100%" height="100%"><g transform="x"></g></svg>'

// 頁內函式不執行: 依其原始碼回各產線渲染流程所需之假結果(svg 可由呼叫端指定, 以驗回傳前之後處理)
function fakeResult(src, arg, svg) {
    if (src.includes('__setupErr')) return undefined
    if (/innerHTML|outerHTML/.test(src)) return svg
    if (src.includes('__svg')) return arg === 'svg' ? svg : 'UE5H'
    return { ok: true, t: 'READY', w: 100, h: 50, collisions: 0, details: [], png: 'data:image/png;base64,UE5H', svg }
}

function fakeBrowser(calls, svg, opt) {
    const context = { route: async () => {}, on: () => {} }
    // 頁面操作延後一拍才完成; 前一步未完成即開始下一步者記入 overlap
    let pending = 0
    const step = async (run) => {
        if (pending > 0) calls.overlap++
        pending++
        await new Promise((resolve) => setImmediate(resolve))
        pending--
        return run()
    }
    const page = {
        context: () => context,
        on: () => {},
        setContent: (html) => step(() => {
            calls.html.push(html)
        }),
        waitForFunction: (fn, arg, o) => step(() => {
            calls.waits.push({ arg, timeout: o?.timeout })
        }),
        waitForTimeout: () => step(() => {}),
        title: async () => 'DONE',
        evaluate: (fn, arg) => {
            calls.fns.push({ fn, arg })
            if (arg !== undefined) calls.args.push(arg)
            return step(() => fakeResult(String(fn), arg, svg))
        },
        locator: () => ({ screenshot: async () => Buffer.from('PNG') }),
        $: async () => ({ screenshot: async () => Buffer.from('PNG') }),
        $eval: async () => svg,
    }
    return {
        newContext: async () => context,
        newPage: opt.newPage ?? (async () => page),
        contexts: () => [],
        on: () => {},
        close: opt.close ?? (async () => {}),
    }
}

// opt: { svg: 引擎所回之 SVG, newPage、close: 取代假瀏覽器之同名函數 }
// 回傳 { args: 依序交給頁面(或 D2)之資料, html: 依序 setContent 之 HTML, fns: 依序之 evaluate 呼叫, waits: 依序之 waitForFunction 之 { arg, timeout }, overlap: 未等前一步完成之次數, out: WFlowchart 之回傳 }
export async function captureCalls(input, mode, output, opt = {}) {
    const svg = opt.svg ?? SVG
    const calls = { args: [], html: [], fns: [], waits: [], overlap: 0 }
    const restoreType = wpw.setBrowserTypeForTest({ launch: async () => fakeBrowser(calls, svg, opt) })
    const { compile, render } = D2.prototype
    D2.prototype.compile = async function(req) {
        calls.args.push(req)
        return { diagram: {}, renderOptions: {} }
    }
    D2.prototype.render = async function() {
        return svg
    }
    try {
        calls.out = await WFlowchart(input, { mode, output })
    }
    finally {
        restoreType()
        D2.prototype.compile = compile
        D2.prototype.render = render
    }
    return calls
}

// 各產線須比對之輸出格式(p6 之 png 與 svg 路徑交給頁面之資料不同; p9 只支援 png)
export const OUTPUTS = {
    p1: ['svg'],
    p2: ['svg'],
    p3: ['svg'],
    p4: ['svg'],
    p5: ['svg'],
    p6: ['png', 'svg'],
    p7: ['svg'],
    p8: ['svg'],
    p9: ['png'],
    p10: ['svg'],
}
