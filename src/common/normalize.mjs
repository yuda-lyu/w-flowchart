// 輸入之唯一檢查與正規化處(規則帳本規則 5): WFlowchart 於載入引擎前呼叫一次, 各產線只收本檔之輸出, 不再自行補預設或判斷缺漏
//   回傳全新之 { dir, nodes, edges }(不改動呼叫端物件); 失敗拋固定訊息(不含給入之值, 可含陣列索引)
import isPlainObj from 'wsemi/src/isPlainObj.mjs'
import iseobj from 'wsemi/src/iseobj.mjs'
import isarr from 'wsemi/src/isarr.mjs'
import isarr1 from 'wsemi/src/isarr1.mjs'
import { PALETTE, isGroupCls } from './palette.mjs'
import { deriveLabel, LABEL_GIVEN } from './derive.mjs'

// 引擎支援 BT/RL 之產線; 其餘(p3、p10)僅 TB/LR
const MODES_ALL_DIR = ['p1', 'p2', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9']

function fail(path, msg) {
    throw new Error(`invalid ${path}: ${msg}`)
}

// 識別字: 非空字串或有限數, 一律轉字串(1 與 '1' 為同一 id)
function readId(v, path) {
    if (typeof v === 'string' && v !== '') return v
    if (typeof v === 'number' && Number.isFinite(v)) return String(v)
    return fail(path, 'must be a non-empty string or a finite number')
}

// 顯示文字: 未給(undefined/null)回 undefined, 字串原樣, 有限數轉字串
function readText(v, path) {
    if (v === undefined || v === null) return undefined
    if (typeof v === 'string') return v
    if (typeof v === 'number' && Number.isFinite(v)) return String(v)
    return fail(path, 'must be a string or a finite number')
}

// 色票鍵以 Object.hasOwn 查; 未給或不在色票者改固定之合法類別名(外觀由各產線之預設色決定), 以 G/G2 結尾者仍為群組
//   使用端字串不得進入引擎語法
function readCls(cls) {
    if (typeof cls !== 'string') return 'clsOther'
    if (Object.hasOwn(PALETTE, cls)) return cls
    const m = /G2?$/.exec(cls)
    return m ? 'clsOther' + m[0] : 'clsOther'
}

function readNode(nd, i) {
    const p = `inp.nodes[${i}]`
    if (!isPlainObj(nd)) fail(p, 'must be a plain object')
    const out = { ...nd }
    out.id = readId(nd.id, `${p}.id`)
    if (nd.group === undefined || nd.group === null) delete out.group
    else out.group = readId(nd.group, `${p}.group`)
    const title = readText(nd.title, `${p}.title`)
    if (title === undefined) delete out.title
    else out.title = title
    if (isarr(nd.items)) out.items = Array.from(nd.items, (it, j) => readText(it, `${p}.items[${j}]`) ?? '') //Array.from 一併填補稀疏陣列之空位
    else delete out.items
    const label = readText(nd.label, `${p}.label`)
    out.label = label ?? deriveLabel(title, out.items)
    out[LABEL_GIVEN] = nd[LABEL_GIVEN] ?? label !== undefined //已正規化者沿用原判定(其 label 必有值)
    out.cls = readCls(nd.cls)
    return out
}

function readEdge(ed, i, byId) {
    const p = `inp.edges[${i}]`
    if (!isPlainObj(ed)) fail(p, 'must be a plain object')
    const out = { ...ed }
    for (const k of ['from', 'to']) {
        out[k] = readId(ed[k], `${p}.${k}`)
        if (!byId.has(out[k])) fail(`${p}.${k}`, 'must be the id of a node')
    }
    out.label = readText(ed.label, `${p}.label`) ?? ''
    return out
}

export function normalizeInput(inp, mode) {
    if (!isPlainObj(inp) || !iseobj(inp)) fail('inp', 'must be an object with nodes and edges')
    if (!isarr1(inp.nodes)) fail('inp.nodes', 'must be a non-empty array') //只看長度(isearr 另要求首項非空, [{}] 會被說成空陣列); 各項由 readNode 檢查
    if (!isarr(inp.edges)) fail('inp.edges', 'must be an array')

    const nodes = Array.from(inp.nodes, readNode)
    const byId = new Map()
    nodes.forEach((n, i) => {
        if (byId.has(n.id)) fail(`inp.nodes[${i}].id`, 'must be unique')
        byId.set(n.id, n)
    })
    nodes.forEach((n, i) => {
        if (n.group === undefined) return
        const g = byId.get(n.group)
        if (!g || !isGroupCls(g.cls)) fail(`inp.nodes[${i}].group`, 'must be the id of a group node')
    })
    // 群組包含不得成環(含自己包含自己): 沿父鏈走回自己者即在環上
    nodes.forEach((n, i) => {
        const seen = new Set()
        for (let c = n.group; c !== undefined && !seen.has(c); c = byId.get(c).group) {
            if (c === n.id) fail(`inp.nodes[${i}].group`, 'must not form a containment cycle')
            seen.add(c)
        }
    })
    const edges = Array.from(inp.edges, (ed, i) => readEdge(ed, i, byId))

    const dirs = MODES_ALL_DIR.includes(mode) ? ['TB', 'LR', 'BT', 'RL'] : ['TB', 'LR']
    return { dir: dirs.includes(inp.dir) ? inp.dir : 'TB', nodes, edges }
}
