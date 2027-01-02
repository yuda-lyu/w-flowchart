// 關閉瀏覽器(規則帳本 R-FC-FAIL-07): 關閉之成敗不改變產圖之結果, 且有時限
//   各產線以假瀏覽器驗(不起真瀏覽器); 關不掉者結束其行程一案用真瀏覽器
import assert from 'assert/strict'
import launchBrowser, { closeBrowser } from '../src/common/launchBrowser.mjs'
import { captureCalls } from './tools/engineCalls.mjs'
import { FIXTURES } from './tools/engineFixtures.mjs'
import { cdn, installCdn } from './tools/cdn.mjs'

installCdn()

// 各瀏覽器產線之全部產圖路徑(p9 只支援 png; p5 不用瀏覽器)
const SITES = ['p1', 'p2', 'p3', 'p4', 'p6', 'p7', 'p8', 'p9', 'p10'].flatMap((mode) => (mode === 'p9' ? ['png'] : ['png', 'svg']).map((output) => [mode, output]))

// 執行 run, 期間關閉之時限(10 秒)改為 30 毫秒; 其餘計時器照舊
async function withShortLimit(run) {
    const kept = globalThis.setTimeout
    globalThis.setTimeout = (fn, ms, ...a) => kept(fn, ms === 10000 ? 30 : ms, ...a)
    try {
        return await run()
    }
    finally {
        globalThis.setTimeout = kept
    }
}

describe('關閉瀏覽器(R-FC-FAIL-07)', function() {

    let mark = null

    before(async function() {
        this.timeout(cdn.hookTimeoutMs)
        await cdn.ensure()
        mark = cdn.violationMark()
    })

    after(function() {
        if (mark) cdn.assertNoViolation(mark)
    })

    const draw = (mode, output, opt) => captureCalls(FIXTURES.vertical, mode, output, opt)
    const newPage = async () => {
        throw new Error('browser.newPage: 開頁失敗')
    }

    for (const [mode, output] of SITES) {
        it(`${mode} ${output}: 關閉失敗時, 取得之圖照常回傳, 開頁失敗者為開頁之錯誤; 各關閉一次`, async function() {
            let n = 0
            const close = async () => {
                n++
                throw new Error('browser.close: 關閉失敗')
            }
            let isClosed = false
            const slowClose = async () => {
                await new Promise((resolve) => setTimeout(resolve, 30))
                isClosed = true
            }
            const want = await draw(mode, output, { close: slowClose })
            assert.ok(want.out?.length > 0)
            assert.ok(isClosed, '回傳圖時瀏覽器已關閉')
            const got = await draw(mode, output, { close })
            assert.deepEqual([String(got.out), n], [String(want.out), 1])
            await assert.rejects(() => draw(mode, output, { close, newPage }), { message: `${mode} render failed: 開頁失敗` })
            assert.equal(n, 2)
        })

        it(`${mode} ${output}: 關閉不返回時於時限結束, 結果同上`, async function() {
            await withShortLimit(async () => {
                const close = () => new Promise(() => {})
                assert.ok((await draw(mode, output, { close })).out?.length > 0)
                await assert.rejects(() => draw(mode, output, { close, newPage }), { message: `${mode} render failed: 開頁失敗` })
            })
        }).timeout(20000)
    }

    it('真瀏覽器關不掉時結束其行程', async function() {
        const browser = await launchBrowser()
        const close = browser.close.bind(browser)
        browser.close = () => new Promise(() => {})
        try {
            await withShortLimit(() => closeBrowser(browser))
            assert.equal(browser.isConnected(), false)
        }
        finally {
            await close()
        }
    })

})
