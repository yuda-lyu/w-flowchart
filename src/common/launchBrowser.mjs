// 本套件唯一之瀏覽器啟動點: p1~p10 各產線之渲染一律經此啟動, 不直接依賴 playwright / playwright-core
//   經 w-playwright 啟動 headless shell(無頭之預設), 其於每次啟動合併出恰一串 --disable-features(含守門功能 AutofillAiWalletPrivatePasses),
//   使 Windows 上 Chromium 系瀏覽器每啟動一個新根行程時不再以錯誤密碼替目前使用者呼叫 LogonUser(10 分鐘內 10 次即鎖帳號)
//   不自動安裝受管瀏覽器: 缺檔時 reject 之 Error 帶 code 'E_BROWSER_MISSING', 取得方式(wpw.ensureChromium())見 README
import wpw from 'w-playwright'

// 各瀏覽器之主行程識別碼: 卡住後即取不到, 故於啟動後隨即取得
const pids = new WeakMap()

async function launchBrowser() {
    const browser = await wpw.launchChromium({ headless: true })
    pids.set(browser, await wpw.getBrowserPid(browser))
    return browser
}

// 關閉 launchBrowser() 所得之瀏覽器, 置於各產線之 finally: 不拋錯(圖已取得或已失敗, 關閉之成敗不改變其結果)且有時限(10 秒內關不掉者結束其行程)
async function closeBrowser(browser) {
    await wpw.closeBrowser(browser, { pid: pids.get(browser) })
}

export default launchBrowser
export { closeBrowser }
