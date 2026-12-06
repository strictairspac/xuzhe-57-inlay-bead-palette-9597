import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {key: 'x', label: '图样列号', type: 'number', min: 1, max: 50, step: 1},
  {key: 'y', label: '图样行号', type: 'number', min: 1, max: 50, step: 1},
  {key: 'diameter', label: '珠体外径', type: 'number', unit: 'mm', min: 1, max: 20, step: 0.1},
  {key: 'channel', label: '居中有效穿线孔长', type: 'number', unit: 'mm', min: 0.5, max: 20, step: 0.1},
]

export const seedRecords: Item[] = [
  {id: 'B11', name: '胭脂起首', group: '首行', values: {x: 1, y: 1, diameter: 4, channel: 3.6}, note: '起首用磨砂粉色珠。'},
  {id: 'B12', name: '浅金侧珠', group: '首行', values: {x: 2, y: 1, diameter: 5, channel: 4.5}, note: '表面反光较浅，用于纹边。'},
  {id: 'B13', name: '暖白空心珠', group: '首行', values: {x: 3, y: 1, diameter: 4, channel: 3.2}, note: '孔道两端较宽，量内侧中心。'},
  {id: 'B14', name: '橙釉转角', group: '首行', values: {x: 4, y: 1, diameter: 5, channel: 4.6}, note: '转角处以下一行的第四珠承接。'},
  {id: 'B24', name: '蓝灰续行珠', group: '中行', values: {x: 4, y: 2, diameter: 4.5, channel: 3.8}, note: '蛇形回穿的第一珠。'},
  {id: 'B23', name: '赤陶中心珠', group: '中行', values: {x: 3, y: 2, diameter: 5, channel: 4.2}, note: '图案主色，孔长略短。'},
  {id: 'B22', name: '苔绿补位珠', group: '中行', values: {x: 2, y: 2, diameter: 4.2, channel: 3.7}, note: '第一列按设计留空。'},
  {id: 'B31', name: '烟白下摆珠', group: '下行', values: {x: 1, y: 3, diameter: 4.1, channel: 3.6}, note: '与中行尾珠是斜邻。'},
  {id: 'B32', name: '墨线收尾珠', group: '下行', values: {x: 2, y: 3, diameter: 4.9, channel: 4.2}, note: '末端留结头，交给收线台。'},
]
