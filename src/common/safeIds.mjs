// cytoscape、G6、dagre(graphlib)、JointJS 以節點 id 作一般物件之鍵: 與 Object.prototype 成員同名(constructor、toString、__proto__ 等)
//   或 'length'(被當成類陣列)之 id 使引擎失敗。交給這些引擎前改名(僅此類 id; 其餘原樣, 顯示文字不受影響)
const risky = (id) => id in Object.prototype || id === 'length'

export function safeIds(data) {
    const used = new Set(data.nodes.map((n) => n.id))
    const alias = new Map()
    let k = 0
    for (const { id } of data.nodes) {
        if (!risky(id)) continue
        let a = `id_${k++}`
        while (used.has(a)) a = `id_${k++}`
        alias.set(id, a)
    }
    if (alias.size === 0) return data
    const of = (id) => alias.get(id) ?? id
    return {
        ...data,
        nodes: data.nodes.map((n) => (n.group === undefined ? { ...n, id: of(n.id) } : { ...n, id: of(n.id), group: of(n.group) })),
        edges: data.edges.map((e) => ({ ...e, from: of(e.from), to: of(e.to) })),
    }
}
