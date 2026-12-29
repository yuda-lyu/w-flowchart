// 頁面繪圖之共用流程(規則帳本規則 10): 開頁 → 載入產線之 HTML → 等頁內繪圖函式就緒 → draw(page); 任一步失敗皆以同一寫法拋錯
//   訊息: `<label> render failed: <原因> | CDN load failed: <網址> (<timed out / net 錯誤碼 / HTTP 狀態 / content type text/html>) | <頁面錯誤>`
//   只含原因與公開 CDN 網址: 各筆只取第一行(其後為堆疊, 或語法錯誤所附之輸入片段)並限長度; 不附原錯誤
//   成功時不輸出, 回傳 draw 之結果
import genPm from 'wsemi/src/genPm.mjs'
import maskDiagText from 'wsemi/src/maskDiagText.mjs'
import { isCdnUrl, cdnFailText, isHtmlType } from './cdn.mjs'

const MAX_ITEMS = 3 // 載入失敗與頁面錯誤各取前幾筆
const MAX_LEN = 200 // 單筆之長度上限

// 第一行, 去掉 Playwright 之操作名前綴(如 page.evaluate: )
const brief = (s) => maskDiagText(String(s).trim().split('\n')[0].replace(/^(page|browser)\.\w+: /, ''), [], { oneline: true, maxLen: MAX_LEN })

// 去重後取前幾筆
const pick = (list) => [...new Set(list)].slice(0, MAX_ITEMS)

// 請求所屬之 CDN 網址: 被轉址者取轉址前之網址; 非本表之網址回空字串
function cdnUrlOf(req) {
    let url = ''
    for (let r = req; r; r = r.redirectedFrom()) if (isCdnUrl(r.url())) url = r.url()
    return url
}

// 整張圖之上限(毫秒): 頁內程式與 document.fonts.ready 沒有自己之上限, 不設則引擎卡住時不會結束也不關瀏覽器
//   取 10 分鐘: 全套測試最慢之案例約 28 秒; 3000 個節點之圖依產線由數秒至數分鐘, 不可使原本畫得出者失敗
const DRAW_LIMIT = 600000

const timeoutErr = (ms) => Object.assign(new Error(`Timeout ${ms}ms exceeded.`), { name: 'TimeoutError' }) // 寫法同 Playwright 之逾時

// browser: 由呼叫端開關; pageOpt: browser.newPage 之選項
// html: 頁面; fn: 頁內繪圖函式名(window[fn]), 未就緒即失敗
// ready: 頁內就緒條件(未給則 load 後即視為就緒); timeout: 等候就緒之上限, 亦為單一 CDN 請求之上限(毫秒)
// limit: 自開頁至 draw 完成之上限(毫秒; 各產線用預設值)
export async function drawPage(browser, { label, html, fn, ready, timeout, pageOpt, limit = DRAW_LIMIT }, draw) {
    const errs = []
    const fails = []

    // CDN 請求: 失敗者記下網址與原因; 逾時未完成者使整個流程失敗
    //   繪圖中才由 import() 載入之模組(p2)沒有其他等候上限, 不設則連線懸置時不會結束
    const open = new Map() // 尚未完成之請求 → 計時器
    const stalled = genPm()
    const whole = setTimeout(() => stalled.reject(timeoutErr(limit)), limit).unref()
    const settle = (req, why) => {
        if (!open.has(req)) return
        clearTimeout(open.get(req))
        open.delete(req)
        if (why) fails.push(cdnFailText(cdnUrlOf(req), why))
    }
    const watch = (page) => {
        page.on('pageerror', (e) => errs.push(brief(e.message)))
        page.on('console', (m) => {
            if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errs.push(brief(m.text())) // 載入失敗由下列請求事件記(含網址)
        })
        page.on('request', (req) => {
            if (!cdnUrlOf(req)) return
            open.set(req, setTimeout(() => stalled.reject(timeoutErr(timeout)), timeout).unref())
        })
        page.on('response', (res) => {
            if (res.status() >= 400) settle(res.request(), `HTTP ${res.status()}`)
            // 本表只有腳本與樣式表: 得到網頁者為代理或登入頁所插入
            else if (isHtmlType(res.headers()['content-type'])) settle(res.request(), 'content type text/html')
        })
        page.on('requestfailed', (req) => settle(req, req.failure()?.errorText || 'request failed'))
        page.on('requestfinished', (req) => settle(req))
    }

    const run = async () => {
        const page = await browser.newPage(pageOpt)
        watch(page)
        await page.setContent(html, { waitUntil: 'load' })
        const late = ready ? await page.waitForFunction(ready, null, { timeout }).then(() => null, (err) => err) : null
        if (!(await page.evaluate(`typeof window.${fn} === 'function'`))) {
            const setupErr = await page.evaluate(() => window.__setupErr)
            throw setupErr ? new Error(setupErr) : late ?? new Error('page setup failed')
        }
        return await draw(page)
    }

    try {
        return await Promise.race([run(), stalled]) // 較晚之拒絕由 race 接住, 不成為未處理之拒絕
    }
    catch (err) {
        const late = err.name === 'TimeoutError' ? [...open.keys()].map((req) => cdnFailText(cdnUrlOf(req), 'timed out')) : [] // 造成逾時者先列
        const parts = [brief(err.message) || 'unknown error', ...pick([...late, ...fails]), ...pick(errs)]
        throw new Error(`${label} render failed: ${[...new Set(parts)].filter(Boolean).join(' | ')}`)
    }
    finally {
        clearTimeout(whole)
        open.forEach((timer) => clearTimeout(timer))
        open.clear()
    }
}
