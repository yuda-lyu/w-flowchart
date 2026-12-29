// 頁內取出之 SVG 於單獨開啟時所缺者(嵌入原頁面時照常顯示, 故看不出來)

// outerHTML 不寫出 foreignObject 內 div 之命名空間: 單獨開啟(以 XML 解析)則該段文字整個不見
const RE = /(<foreignObject\b[^>]*>)<div\b(?![^>]*\sxmlns=)/g

export const withHtmlNs = (svg) => svg.replace(RE, '$1<div xmlns="http://www.w3.org/1999/xhtml"')

// 字型由頁面樣式繼承而來者: 寫到根元素, 否則依開啟端之預設字型顯示
//   用屬性而非 <style>: 只影響圖內沒有自帶字型之文字, 嵌入網頁時亦不影響該頁
export const withRootFont = (svg, font) => svg.replace('<svg', () => `<svg font-family="${font}"`)
