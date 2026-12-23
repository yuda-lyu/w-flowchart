// 引擎識別字(mermaid / D2): 一律加前綴避開保留字(end/click/style/label 等), 非英數改底線;
//   淨化後同名者以序號區隔, 避免節點被合併。僅影響 DSL 內部識別(顯示文字仍用 label)
export function createQid() {
    const used = new Set()
    const map = new Map()
    return (id) => {
        let q = map.get(id)
        if (q !== undefined) return q
        const base = 'n_' + id.replace(/[^A-Za-z0-9_]/g, '_')
        q = base
        for (let k = 2; used.has(q); k++) q = `${base}_${k}`
        used.add(q)
        map.set(id, q)
        return q
    }
}
