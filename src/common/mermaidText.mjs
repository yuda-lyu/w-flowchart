// mermaid(p1/p2)字面顯示之跳脫: 用於 ["…"]、{"…"}、subgraph 標題、|"…"| 邊標籤(呼叫端一律加引號)
//   引號/井號/&/角括號/反引號與反斜線以實體寫法(mermaid 會把 #nn; 還原為 &#nn;; 字面 \n 否則被當換行);
//   另三種僅在出現時跳脫: %%(指令/註解)、$$(KaTeX)、「:…#」(classDef/style 行之分號剝除)與 fa:(圖示)
const ENTITY = { '"': '#34;', '#': '#35;', '&': '#38;', '<': '#60;', '>': '#62;', '`': '#96;', '\\': '#92;' }

export function mermaidText(s) {
    if (s === '') return ' ' // mermaid 不接受空字串 [""](解析失敗), 以一個空白代之(畫面同為空白)
    let t = s.replace(/["#&<>`\\]/g, (c) => ENTITY[c])
    if (t.includes('%%')) t = t.replaceAll('%', '#37;')
    if (t.includes('$$')) t = t.replaceAll('$', '#36;')
    if (/:\S*#|fa[bklrsd]?:fa-/.test(t)) t = t.replaceAll(':', '#58;')
    return t
}
