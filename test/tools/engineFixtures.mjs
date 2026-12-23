// 「交給引擎之資料」比對用之輸入。rich 不含須跳脫之字元(其資料與改前碼逐字相同, p2 菱形加引號與 p3 佔位字除外);
//   special 含各引擎須跳脫之字元; vertical 驗 dir 'BT'/'RL' 之取捨
export const FIXTURES = {
    rich: {
        dir: 'LR',
        nodes: [
            { id: 'g', label: '群組甲', cls: 'blueG' },
            { id: 'h', label: '子群', cls: 'greenG2', group: 'g' },
            { id: 1, label: '數字識別', cls: 'green', group: 'h' },
            { id: 'constructor', title: '服務', items: ['甲', 2], cls: 'orange', group: 'g' },
            { id: 'd', label: '判斷?', cls: 'diamond' },
            { id: 'x y', label: '', cls: 'unknown' },
            { id: 'toString', label: '自訂群組', cls: 'zzzG' },
            { id: 'x-y', label: '淨化同名甲', cls: 'red' },
            { id: 'x.y', label: '淨化同名乙', cls: 'done' },
            { id: 'empty', cls: 'purple' },
            { id: 'length', label: '長度', group: null },
        ],
        edges: [
            { from: 1, to: 'constructor', label: '呼叫' },
            { from: 'constructor', to: 'd' },
            { from: 'd', to: '1', kind: 'dashed', label: '退回' },
            { from: 'd', to: 'x y' },
            { from: 'x y', to: 'x-y' },
            { from: 'x-y', to: 'x.y', label: 5 },
            { from: 'g', to: 'd', label: '群組出邊' },
            { from: 'd', to: 'length' },
            { from: 'toString', to: 'h' },
            { from: 'x.y', to: 'x.y' },
            { from: 'length', to: 'empty' },
        ],
    },
    special: {
        nodes: [
            { id: 'a', label: 'a"b#c&d<e>f`g\\h', cls: 'blue' },
            { id: 'G', label: '[x]|y;z', cls: 'greenG' },
            { id: 'b', label: '%%c $$d :e# fa:fa-x <br>\n2', cls: 'diamond', group: 'G' },
            // eslint-disable-next-line no-template-curly-in-string -- 標籤本身含 ${ }
            { id: 'c', label: '$x ${y} {z} (w)\n第二行', cls: 'orange' },
            { id: 'e', label: '<開頭', cls: 'red' },
            { id: 'f', label: '# 井', cls: 'blue' },
            { id: 'same1', label: '同名', cls: 'blue' },
            { id: 'same2', label: '同名', cls: 'blue' },
            { id: 'blank', label: '  ', cls: 'blue' },
        ],
        edges: [
            { from: 'a', to: 'b', label: '"q"|[r];' },
            { from: 'b', to: 'c', label: '</script>' },
            { from: 'c', to: 'e' },
            { from: 'e', to: 'f', label: '#\\' },
            { from: 'f', to: 'same1' },
            { from: 'same1', to: 'same2' },
            { from: 'same2', to: 'blank' },
        ],
    },
    vertical: {
        dir: 'BT',
        nodes: [{ id: 'p', label: '上', cls: 'blue' }, { id: 'q', label: '下', cls: 'blue' }],
        edges: [{ from: 'p', to: 'q' }],
    },
    reverse: {
        dir: 'RL',
        nodes: [{ id: 'p', label: '右', cls: 'blue' }, { id: 'q', label: '左', cls: 'blue' }],
        edges: [{ from: 'p', to: 'q' }],
    },
}
