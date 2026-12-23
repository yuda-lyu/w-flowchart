// 寫進頁面 inline script 之資料一律經本函數(規則帳本規則 7):
//   JSON.stringify 後把 < 與 U+2028/U+2029 改為反斜線 u 跳脫, 使 </script> 不能提前結束 script
const UNSAFE = new RegExp('[<' + String.fromCharCode(0x2028, 0x2029) + ']', 'g')

export function toScript(v) {
    return JSON.stringify(v).replace(UNSAFE, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
}
