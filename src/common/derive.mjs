// 正規化後之節點以此鍵記「使用端有沒有給 label」, 供標題與項目分開顯示之產線(p10)判定標題列之文字
//   用 Symbol: 使用端之欄位不會與它同名, 亦不隨資料送進頁面
export const LABEL_GIVEN = Symbol('labelGiven')

// 富節點之 label 衍生: 標題 (項1/項2); 沒有標題者只列項目, 不帶括號
export function deriveLabel(title, items = []) {
    const list = items.join('/')
    if (!title) return list
    return items.length ? `${title} (${list})` : title
}
