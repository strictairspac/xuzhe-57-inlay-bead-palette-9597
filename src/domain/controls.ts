import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {key: 'grid', label: '图样格中心距', type: 'number', unit: 'mm', min: 2, max: 30, step: 0.1},
  {key: 'join', label: '跨行斜邻', type: 'select', options: ['只连正交邻位', '允许斜邻']},
  {key: 'tail', label: '每端打结留线', type: 'number', unit: 'mm', min: 0, max: 100, step: 0.5},
  {key: 'span', label: '单段可用线长', type: 'number', unit: 'mm', min: 1, max: 500, step: 1},
]

export const scenarios: Scenario[] = [
  {name: '常规直连', description: '只穿相邻格，跨行斜邻处另起。', values: {grid: 6, join: '只连正交邻位', tail: 6, span: 85}},
  {name: '红绳余料', description: '仍按正交承接，将成品适配每段仅 30 毫米的红绳余料。', values: {grid: 6, join: '只连正交邻位', tail: 6, span: 30}},
  {name: '斜角收线', description: '可由左下斜接，测试整纹能否从同一条长线收束。', values: {grid: 6, join: '允许斜邻', tail: 6, span: 85}},
]
