// 有成員之群組 id(輸入須經 normalize: group 必指向群組節點)
//   沒有成員之群組不是容器: 多數引擎不接受空容器(不畫框, 或作邊端點時失敗), 各產線改以一般節點承載, 配色仍依其 cls
export const containerIds = (nodes) => new Set(nodes.map((n) => n.group).filter(Boolean))
