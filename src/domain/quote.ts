import type { CutBatch, QuoteOrder, QuoteState, Refund, SpoolPurchase } from '../core/types'

/** 整轴规格：10 米 / 30 元，只可整轴购买。 */
export const SPOOL_METERS = 10
export const SPOOL_CENTS = 3000

export const seedQuote = (): QuoteState => ({
  orders: [
    {
      id: 'order-first', name: '首客拼线单', note: '同色棉线 4 米；已确认，要求当天开剪，希望少垫线钱。',
      meters: 4, status: 'open', paidCents: 0, refundedCents: 0,
    },
    {
      id: 'order-second', name: '二客拼线单', note: '同色棉线 4 米；尚未确认，付款前可以撤单。',
      meters: 4, status: 'open', paidCents: 0, refundedCents: 0,
    },
  ],
  purchases: [],
  refunds: [],
  cutting: [],
})

export function yuan(cents: number) {
  return '¥' + (cents / 100).toFixed(2)
}

export function activeOrders(quote: QuoteState): QuoteOrder[] {
  return quote.orders.filter(order => order.status !== 'cancelled')
}

export function spoolsBought(quote: QuoteState): number {
  return quote.purchases.reduce((sum, purchase) => sum + purchase.spools, 0)
}

export function metersBought(quote: QuoteState): number {
  return spoolsBought(quote) * SPOOL_METERS
}

export function purchaseSpend(quote: QuoteState): number {
  return quote.purchases.reduce((sum, purchase) => sum + purchase.priceCents, 0)
}

export function moneyReceived(quote: QuoteState): number {
  return quote.orders.reduce((sum, order) => sum + order.paidCents, 0)
}

export function moneyRefunded(quote: QuoteState): number {
  return quote.orders.reduce((sum, order) => sum + order.refundedCents, 0)
}

/** 当前有效订单需要的整轴数；两单 4+4 米合计 8 米，只需要一轴。 */
export function spoolsNeeded(quote: QuoteState): number {
  const meters = activeOrders(quote).reduce((sum, order) => sum + order.meters, 0)
  return meters > 0 ? Math.ceil(meters / SPOOL_METERS) : 0
}

/** 有效订单均分整轴价。两单都有效时每单 15 元；只剩一单时该单承担整轴。 */
export function shareCents(quote: QuoteState): number {
  const count = activeOrders(quote).length
  return count ? Math.round(SPOOL_CENTS / count) : 0
}

export function fundingGapCents(quote: QuoteState): number {
  if (spoolsBought(quote) >= spoolsNeeded(quote)) return 0
  return Math.max(0, SPOOL_CENTS - moneyReceived(quote))
}

export type OrderQuote = {
  order: QuoteOrder
  shareCents: number
  dueCents: number
  fundingGapCents: number
  funded: boolean
  canCut: boolean
  cutAt?: string
  stage: 'unpaid' | 'partial' | 'ready' | 'cut' | 'cancelled'
}

export function cutTime(quote: QuoteState, orderId: string): string | undefined {
  return quote.cutting.find(batch => batch.orderIds.includes(orderId))?.at
}

export function orderQuote(quote: QuoteState, orderId: string): OrderQuote | undefined {
  const order = quote.orders.find(item => item.id === orderId)
  if (!order) return undefined
  const share = shareCents(quote)
  const funded = spoolsBought(quote) >= spoolsNeeded(quote) && spoolsNeeded(quote) > 0
  const othersPaid = activeOrders(quote)
    .filter(item => item.id !== order.id)
    .reduce((sum, item) => sum + item.paidCents, 0)
  const target = Math.max(share, SPOOL_CENTS - othersPaid)
  const due = order.status === 'cancelled' ? 0 : Math.max(0, target - order.paidCents)
  const canCut = order.status === 'paid' && funded && order.paidCents >= share && !cutTime(quote, order.id)
  const stage: OrderQuote['stage'] = order.status === 'cancelled'
    ? 'cancelled'
    : cutTime(quote, order.id)
      ? 'cut'
      : canCut
        ? 'ready'
        : order.paidCents > 0
          ? 'partial'
          : 'unpaid'
  return {
    order,
    shareCents: share,
    dueCents: due,
    fundingGapCents: fundingGapCents(quote),
    funded,
    canCut,
    cutAt: cutTime(quote, order.id),
    stage,
  }
}

/** 付款时按已收总额购买所需整轴；已有整轴覆盖时绝不重复购买。 */
export function acquireSpools(quote: QuoteState, at = new Date().toISOString()): QuoteState {
  const needed = spoolsNeeded(quote)
  const owned = spoolsBought(quote)
  if (owned >= needed) return quote
  const available = Math.max(0, moneyReceived(quote) - purchaseSpend(quote))
  const affordable = Math.floor(available / SPOOL_CENTS)
  if (affordable <= 0) return quote
  const spools = Math.min(needed - owned, affordable)
  const purchase: SpoolPurchase = {
    id: 'spool-' + (quote.purchases.length + 1),
    at,
    spools,
    priceCents: spools * SPOOL_CENTS,
    meters: spools * SPOOL_METERS,
    orderIds: activeOrders(quote).filter(order => order.paidCents > 0).map(order => order.id),
  }
  return { ...quote, purchases: [...quote.purchases, purchase] }
}

/** 两单都付清后，每单只承担均分价，多收部分生成退回原单的退款任务。 */
export function settleRefunds(quote: QuoteState, at = new Date().toISOString()): QuoteState {
  const active = activeOrders(quote)
  if (!active.length || !active.every(order => order.status === 'paid')) return quote
  if (spoolsBought(quote) < spoolsNeeded(quote)) return quote
  const share = shareCents(quote)
  const refunds = [...quote.refunds]
  for (const order of active) {
    const excess = order.paidCents - share
    if (excess <= 0 || refunds.some(refund => refund.orderId === order.id)) continue
    refunds.push({
      id: 'refund-' + order.id,
      orderId: order.id,
      amountCents: excess,
      status: 'due',
      attempts: 0,
      createdAt: at,
      updatedAt: at,
    })
  }
  return { ...quote, refunds }
}

export type PaymentInput = { orderId: string; amountCents: number }

export function applyPayments(quote: QuoteState, payments: PaymentInput[], at = new Date().toISOString()) {
  if (!payments.length) return { quote, error: '请填写收款金额。' }
  for (const payment of payments) {
    const order = quote.orders.find(item => item.id === payment.orderId)
    if (!order) return { quote, error: '拼线单不存在。' }
    if (order.status === 'cancelled') return { quote, error: order.name + ' 已撤单，不能收款。' }
    if (!Number.isInteger(payment.amountCents) || payment.amountCents <= 0) {
      return { quote, error: '收款金额需要是大于 0 的整数（以分为单位）。' }
    }
    const info = orderQuote(quote, order.id)
    if (info && payment.amountCents > info.dueCents) {
      return { quote, error: order.name + ' 此刻最多应收 ' + yuan(info.dueCents) + '，超出部分不应收取。' }
    }
  }
  let next: QuoteState = {
    ...quote,
    orders: quote.orders.map(order => {
      const payment = payments.find(item => item.orderId === order.id)
      if (!payment) return order
      const paidCents = order.paidCents + payment.amountCents
      const share = shareCents(quote)
      return {
        ...order,
        paidCents,
        status: order.status === 'paid' || paidCents >= share ? 'paid' : 'open',
        paidAt: order.paidAt ?? at,
      }
    }),
  }
  next = acquireSpools(next, at)
  next = settleRefunds(next, at)
  return { quote: next, error: '' }
}

export function applyPayment(quote: QuoteState, orderId: string, amountCents: number, at?: string) {
  return applyPayments(quote, [{ orderId, amountCents }], at)
}

/** 只有尚未收到任何款项的订单可以撤单。 */
export function cancelOrder(quote: QuoteState, orderId: string, at = new Date().toISOString()) {
  const order = quote.orders.find(item => item.id === orderId)
  if (!order) return { quote, error: '拼线单不存在。' }
  if (order.status === 'cancelled') return { quote, error: order.name + ' 已经撤单。' }
  if (order.paidCents > 0) return { quote, error: '已经收款的订单不能撤单；如需退出请走退款。' }
  if (order.status === 'paid') return { quote, error: '已经付款的订单不能撤单。' }
  let next: QuoteState = {
    ...quote,
    orders: quote.orders.map(item => item.id === orderId ? { ...item, status: 'cancelled' as const, cancelledAt: at } : item),
  }
  next = settleRefunds(next)
  return { quote: next, error: '' }
}

/** 开剪前必须已收到足够买下整轴的款，且该单已付清其分摊价。 */
export function cutOrder(quote: QuoteState, orderId: string, at = new Date().toISOString()) {
  const quoteInfo = orderQuote(quote, orderId)
  if (!quoteInfo) return { quote, error: '拼线单不存在。' }
  const order = quoteInfo.order
  if (order.status === 'cancelled') return { quote, error: '该单已撤单，无需开剪。' }
  if (cutTime(quote, orderId)) return { quote, error: '该单已经开剪。' }
  if (!quoteInfo.funded) {
    return { quote, error: `已收 ${yuan(moneyReceived(quote))}，还差 ${yuan(quoteInfo.fundingGapCents)} 才够买整轴，不能开剪。` }
  }
  if (order.status !== 'paid' || order.paidCents < quoteInfo.shareCents) {
    return { quote, error: '该单尚未付清分摊价，不能开剪。' }
  }
  const cutMeters = quote.orders
    .filter(item => quote.cutting.some(batch => batch.orderIds.includes(item.id)))
    .reduce((sum, item) => sum + item.meters, 0)
  if (cutMeters + order.meters > metersBought(quote)) {
    return { quote, error: '现存整轴米数不足，无法再剪这四米。' }
  }
  const batch: CutBatch = { id: 'cut-' + (quote.cutting.length + 1), at, spools: spoolsBought(quote), orderIds: [orderId] }
  return { quote: { ...quote, cutting: [...quote.cutting, batch] }, error: '' }
}

/** 退款完成时按退款单金额封顶入账，重复调用不会重复退钱。 */
export function applyRefund(quote: QuoteState, refundId: string, fail: boolean, at = new Date().toISOString()) {
  const refund = quote.refunds.find(item => item.id === refundId)
  if (!refund) return { quote, error: '退款任务不存在。' }
  if (refund.status === 'done') return { quote, error: '' }
  const attempts = refund.attempts + 1
  if (fail) {
    const updated: Refund = {
      ...refund, status: 'interrupted', attempts, updatedAt: at,
      lastError: '退款通道中断，款项尚未退回；可重试恢复。',
    }
    return {
      quote: { ...quote, refunds: quote.refunds.map(item => item.id === refundId ? updated : item) },
      error: '',
    }
  }
  const completed: Refund = {
    ...refund, status: 'done', attempts, updatedAt: at, completedAt: at, lastError: undefined,
  }
  return {
    quote: {
      ...quote,
      refunds: quote.refunds.map(item => item.id === refundId ? completed : item),
      orders: quote.orders.map(order => order.id === refund.orderId
        ? { ...order, refundedCents: Math.max(order.refundedCents, Math.min(refund.amountCents, order.paidCents)) }
        : order),
    },
    error: '',
  }
}

export function normalizeQuote(value: unknown): QuoteState {
  const candidate = value as QuoteState | undefined
  if (!candidate || !Array.isArray(candidate.orders) || !Array.isArray(candidate.purchases) ||
    !Array.isArray(candidate.refunds) || !Array.isArray(candidate.cutting)) {
    return seedQuote()
  }
  return {
    orders: candidate.orders.map(order => ({
      ...order,
      meters: Number(order.meters) || 0,
      paidCents: Number(order.paidCents) || 0,
      refundedCents: Number(order.refundedCents) || 0,
      status: ['open', 'paid', 'cancelled'].includes(order.status) ? order.status : 'open',
    })) as QuoteOrder[],
    purchases: candidate.purchases,
    refunds: candidate.refunds,
    cutting: candidate.cutting,
  }
}
