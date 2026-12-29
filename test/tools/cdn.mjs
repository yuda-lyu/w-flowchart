// 測試不連 CDN 之橋接檔(規則帳本規則 3): 以共用庫 w-package-tools-e2e 之 createCdnLocal 建立本行程唯一之實例 cdn, 測試檔一律自此檔取用
//   cdn.ensure()                          取得點(各測試檔之 before; 掛 this.timeout(cdn.hookTimeoutMs))
//   cdn.violationMark() / cdn.assertNoViolation(mark)   自標記起無清單外之外部請求
//   cdn.isRouted(target)                  斷言沒有漏接
//   installCdn()                          接線, 由共用庫之 cdn.install 處理(本行程只裝一次, 重複呼叫回傳同一還原函數; 呼叫還原函數則撤回兩者, 之後再呼叫即重裝):
//                                         ①w-playwright 之啟動後鉤子: 對每個最終回傳給呼叫端之 browser 掛路由
//                                           (本套件之單一啟動出口 src/common/launchBrowser.mjs 與測試端之直接啟動皆經此; 與 setBrowserTypeForTest 之替換正交, 測試檔之替身內不必自包路由;
//                                            接線只在此處; 替身若回傳非 Playwright 物件則啟動 reject E_LAUNCH_HOOK, 以假物件驗接線者須先還原);
//                                         ②Node 端 fetch 之補丁(p8 之 cdnFetchText)
//   清單 test/tools/cdn.manifest.json 由 test/tools/cdn.roots.mjs(即 src/common/cdn.mjs 之 PKG 表)經共用庫之 tools/genCdnManifest.mjs 產生; 快取 test/_cache/cdn(不入版控、不入包)
//   離線: 環境變數 W_CDN_OFFLINE=1(快取缺檔不連網, 直接 E_CDN_OFFLINE_MISSING)
import path from 'path'
import { fileURLToPath } from 'url'
import wpw from 'w-playwright'
import createCdnLocal from 'w-package-tools-e2e/src/createCdnLocal.mjs'

const __dir = path.dirname(fileURLToPath(import.meta.url))

export const MANIFEST_PATH = path.resolve(__dir, 'cdn.manifest.json')
export const CACHE_DIR = path.resolve(__dir, '..', '_cache', 'cdn') // 以檔案位置定位(不隨 process.cwd()), 使各 mocha worker 與子行程共用同一資料夾

// allowLoopback: false —— 本套件之頁面皆為 setContent、不連本機伺服器, 回送位址之請求亦視為外部請求(預設拒絕, 不放行)
export const cdn = createCdnLocal({ manifest: MANIFEST_PATH, cacheDir: CACHE_DIR, allowLoopback: false })

export function installCdn() {
    return cdn.install({ wpw, patchFetch: true })
}
