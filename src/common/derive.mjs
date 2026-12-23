// 富節點之 label 衍生: 標題 (項1/項2)
export function deriveLabel(title, items) {
    return title + (items && items.length ? ' (' + items.join('/') + ')' : '')
}
