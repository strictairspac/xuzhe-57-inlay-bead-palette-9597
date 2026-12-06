export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }

export type QuoteOrderStatus = 'open' | 'paid' | 'cancelled'
export type QuoteOrder = {
  id: string
  name: string
  note: string
  meters: number
  status: QuoteOrderStatus
  paidCents: number
  refundedCents: number
  paidAt?: string
  cancelledAt?: string
}
export type SpoolPurchase = { id: string; at: string; spools: number; priceCents: number; meters: number; orderIds: string[] }
export type RefundStatus = 'due' | 'interrupted' | 'done'
export type Refund = { id: string; orderId: string; amountCents: number; status: RefundStatus; attempts: number; createdAt: string; updatedAt: string; completedAt?: string; lastError?: string }
export type State = { items: Item[]; runs: Snapshot[]; handoffs: Handoff[]; role: Role; quote: QuoteState }
export type QuoteState = { orders: QuoteOrder[]; purchases: SpoolPurchase[]; refunds: Refund[]; cutting: CutBatch[] }
export type CutBatch = { id: string; at: string; spools: number; orderIds: string[] }
