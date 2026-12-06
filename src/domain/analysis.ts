import type { Finding, Item, Parameters, PlotLayout, Result, Tone } from '../core/types'

type Bead = {item: Item; x: number; y: number; diameter: number; channel: number}
type Segment = {beads: Bead[]; length: number}

const clamp = (value: string | number | undefined, fallback: number, min: number, max: number) => {
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback
}

function diagram(segments: Segment[]): PlotLayout {
  const beads = segments.flatMap(segment => segment.beads)
  const left = Math.min(...beads.map(bead => bead.x))
  const top = Math.min(...beads.map(bead => bead.y))
  const width = Math.max(...beads.map(bead => bead.x)) - left + 1
  const height = Math.max(...beads.map(bead => bead.y)) - top + 1
  const point = (bead: Bead): [number, number] => [25 + (bead.x - left) * 45, 25 + (bead.y - top) * 42]
  return {
    width: width * 45 + 8,
    height: height * 42 + 8,
    blocks: beads.map(bead => {
      const [x, y] = point(bead)
      const size = Math.min(26, 9 + bead.diameter * 2)
      return {x: x - size / 2, y: y - size / 2, width: size, height: size, label: bead.item.name.slice(0, 2), tone: 'neutral' as const}
    }),
    paths: segments.filter(segment => segment.beads.length > 1).map((segment, index) => ({
      points: segment.beads.map(point), tone: (index % 2 ? 'warn' : 'good') as Tone,
    })),
  }
}

export function evaluate(items: Item[], parameters: Parameters): Result {
  const grid = clamp(parameters.grid, 6, 2, 30)
  const tail = clamp(parameters.tail, 6, 0, 100)
  const span = clamp(parameters.span, 85, 1, 500)
  const diagonal = parameters.join === '允许斜邻'
  const tagged = items.map(item => ({
    item, x: Math.round(clamp(item.values.x, 1, 1, 50)), y: Math.round(clamp(item.values.y, 1, 1, 50)),
    diameter: clamp(item.values.diameter, 4, 1, 20), channel: clamp(item.values.channel, 4, 0.5, 20),
  }))
  const cells = new Map<string, number>()
  for (const bead of tagged) {
    const key = bead.x + ',' + bead.y
    cells.set(key, 1 + (cells.get(key) ?? 0))
  }
  const suspended: Finding[] = []
  const playable = tagged.filter(bead => {
    const duplicate = cells.get(bead.x + ',' + bead.y)! > 1
    if (!duplicate && bead.channel <= bead.diameter) return true
    suspended.push({id: bead.item.id, title: bead.item.name, detail: duplicate ? '有另一颗珠占同一格，暂停此格。' : '有效孔道比外径还长，请重新确认量尺方向。', tone: 'warn', value: '复核珠位'})
    return false
  }).sort((a, b) => a.y - b.y || (a.y % 2 ? a.x - b.x : b.x - a.x))

  let broken = 0
  let limited = 0
  let current: Segment | undefined
  const segments: Segment[] = []
  for (const bead of playable) {
    const previous = current?.beads.at(-1)
    const single = bead.channel + 2 * tail
    if (single > span) {
      suspended.push({id: bead.item.id, title: bead.item.name, detail: `单珠及线尾就需 ${single.toFixed(1)} mm，超出单段限长。`, value: '需要长料', tone: 'warn'})
      current = undefined
      continue
    }
    if (previous && current) {
      const dx = Math.abs(previous.x - bead.x)
      const dy = Math.abs(previous.y - bead.y)
      const distance = Math.hypot(dx, dy) * grid
      const fits = diagonal ? Math.max(dx, dy) === 1 : dx + dy === 1
      const clear = distance + 0.000001 >= (bead.diameter + previous.diameter) / 2
      const added = bead.channel + Math.max(0, distance - (bead.diameter + previous.diameter) / 2)
      if (fits && clear && current.length + added <= span + 0.000001) {
        current.beads.push(bead)
        current.length += added
        continue
      }
      if (fits && clear) limited += 1
      else broken += 1
    }
    current = {beads: [bead], length: single}
    segments.push(current)
  }

  const total = segments.reduce((sum, segment) => sum + segment.length, 0)
  const segmentFindings: Finding[] = segments.map((segment, index) => ({
    id: 'cord-' + index, title: `线段 ${index + 1} · ${segment.beads.length} 颗`,
    detail: segment.beads.map(bead => bead.item.name).join(' → '),
    value: `${segment.length.toFixed(1)} mm`, tone: 'good',
  }))
  return {
    headline: !items.length ? '请先登记图样珠位' : `共剪 ${segments.length} 段，总线长 ${total.toFixed(1)} mm`,
    summary: `图样或珠体引起 ${broken} 处另起线，单段限长引起 ${limited} 处另起线。${suspended.length ? `另有 ${suspended.length} 颗需要复核。` : ''}`,
    metrics: [
      {label: '有效串入', value: `${segments.reduce((sum, segment) => sum + segment.beads.length, 0)} / ${items.length} 颗`, detail: '停用珠位已排除'},
      {label: '线尾用量', value: `${(segments.length * 2 * tail).toFixed(1)} mm`, detail: '每段两端各计一次'},
      {label: '限长断开', value: String(limited), detail: `单段线长不超过 ${span} mm`},
    ],
    findings: [...segmentFindings, ...suspended],
    plot: {title: '各段孔道、跨距和线尾合计', unit: 'mm', variant: 'range', marks: segments.map((segment, index) => ({label: `线段 ${index + 1}`, value: Number(segment.length.toFixed(1)), limit: span})), ...(segments.length ? {layout: diagram(segments)} : {})},
  }
}
