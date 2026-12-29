// 富節點之 label 衍生: 標題 (項1/項2); 沒有標題者只列項目, 不帶括號
export function deriveLabel(title, items = []) {
    const list = items.join('/')
    if (!title) return list
    return items.length ? `${title} (${list})` : title
}
