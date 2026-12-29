// 佔位用之單一字元: 自私用區(U+E000 起)取第一個不在 text 內者(固定用某一字元者, 輸入恰含該字元時會被一併換掉)
export function freeChar(text) {
    let code = 0xE000
    while (text.includes(String.fromCharCode(code))) code++
    return String.fromCharCode(code)
}
