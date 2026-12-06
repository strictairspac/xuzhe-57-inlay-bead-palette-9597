<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta, rowTime } from '../core/workspace'
import {
  SPOOL_CENTS, SPOOL_METERS,
  activeOrders, metersBought, moneyReceived, moneyRefunded, orderQuote,
  purchaseSpend, shareCents, spoolsBought, spoolsNeeded, yuan,
} from '../domain/quote'
import { useWorkspace, workspace } from '../store'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const error = ref('')
const notice = ref('')

const quote = computed(() => app.state.quote)
const first = computed(() => orderQuote(quote.value, 'order-first'))
const second = computed(() => orderQuote(quote.value, 'order-second'))
const refunds = computed(() => quote.value.refunds.map(refund => ({
  ...refund,
  orderName: quote.value.orders.find(order => order.id === refund.orderId)?.name ?? refund.orderId,
})))
const bought = computed(() => spoolsBought(quote.value))
const needed = computed(() => spoolsNeeded(quote.value))
const received = computed(() => moneyReceived(quote.value))
const refunded = computed(() => moneyRefunded(quote.value))
const spend = computed(() => purchaseSpend(quote.value))
const share = computed(() => shareCents(quote.value))
const active = computed(() => activeOrders(quote.value))
const bothOpen = computed(() => active.value.length === 2 &&
  quote.value.orders.every(order => order.status === 'open' && order.paidCents === 0))
const bothPaid = computed(() => active.value.length > 0 && active.value.every(order => order.status === 'paid'))
const settledText = computed(() => active.value.length === 2 ? '两单已付清' : active.value.length === 1 ? '已付清' : '已撤单')
const shareLabel = computed(() => active.value.length === 2 ? '两单付清后每单' : '仅存一单，该单承担')
const balance = computed(() => received.value - spend.value - refunded.value)
const headLine = computed(() => {
  const mine = first.value
  if (!mine) return ''
  if (mine.cutAt) return '首客这一单已于 ' + rowTime(mine.cutAt) + ' 开剪。'
  if (mine.canCut) return '首客已付清且整轴款已到，此刻即可开剪。'
  const gap = mine.fundingGapCents
  if (gap <= 0) return '整轴已买下，首客补付 ' + yuan(mine.dueCents) + ' 后即可开剪。'
  return '首客此刻应付 ' + yuan(mine.dueCents) + '，凑够整轴款（还差 ' + yuan(gap) + '），到账后当天即可开剪。'
})
const secondOpen = computed(() => second.value?.order.status === 'open' && (second.value?.order.paidCents ?? 0) === 0)
const firstDueNote = computed(() => {
  const mine = first.value
  const other = second.value
  if (!mine) return ''
  if (mine.order.status === 'cancelled') return '该单已撤单'
  if (mine.canCut || mine.cutAt) return mine.cutAt ? '已开剪并已付清' : '已付清，可开剪'
  if (mine.dueCents === 0) return '已收够本单分摊价'
  if (other?.order.status === 'cancelled') return '二客已撤单，整轴由首客承担'
  if (other?.order.status === 'paid') return '二客已付 ' + yuan(other.order.paidCents) + '，首客补足余款即可'
  return '二客未定，需由首客先凑够整轴'
})

function run(action: () => string, success: string) {
  error.value = ''
  notice.value = ''
  const message = action()
  if (message) error.value = message
  else notice.value = success
}

function payFirst() {
  if (!first.value) return
  const amount = first.value.dueCents
  run(() => workspace.pay('order-first', amount), `首客已付 ${yuan(amount)}。`)
}
function paySecond() {
  if (!second.value) return
  const amount = second.value.dueCents
  run(() => workspace.pay('order-second', amount), `二客已付 ${yuan(amount)}。`)
}
function payTogether() {
  run(() => workspace.payMany([
    { orderId: 'order-first', amountCents: SPOOL_CENTS / 2 },
    { orderId: 'order-second', amountCents: SPOOL_CENTS / 2 },
  ]), `两笔款同时到账，各付 ${yuan(SPOOL_CENTS / 2)}，只购入一轴。`)
}
function cancelSecond() {
  run(() => workspace.cancel('order-second'), '二客未付款，已撤单。')
}
function cutFirst() {
  run(() => workspace.cut('order-first'), '首客这一单已开剪。')
}
function cutSecond() {
  run(() => workspace.cut('order-second'), '二客这一单已开剪。')
}
function refundFail(id: string) {
  run(() => workspace.refund(id, true), '退款通道已中断，款项未退，可稍后重试。')
}
function refundSucceed(id: string) {
  run(() => workspace.refund(id, false), '退款已完成，金额只退回一次。')
}

function stageTone(stage: string) {
  return stage === 'ready' || stage === 'cut' ? 'good' : stage === 'cancelled' ? 'warn' : 'neutral'
}
function stageText(stage: string) {
  return ({ unpaid: '待付款', partial: '部分到账', ready: '可开剪', cut: '已开剪', cancelled: '已撤单' } as Record<string, string>)[stage] ?? stage
}
function cutWhen(info: ReturnType<typeof orderQuote>) {
  if (!info) return ''
  if (info.cutAt) return '已于 ' + rowTime(info.cutAt) + ' 开剪。'
  if (info.order.status === 'cancelled') return '已撤单，无需开剪。'
  if (info.canCut) return '款项已够买整轴，此刻即可开剪。'
  if (!info.funded) {
    if (info.dueCents > 0) {
      return `付 ¥${(info.dueCents / 100).toFixed(2)} 到账后当天即可开剪；整轴款还差 ¥${(info.fundingGapCents / 100).toFixed(2)}。`
    }
    return `整轴款还差 ¥${(info.fundingGapCents / 100).toFixed(2)}，暂不能开剪。`
  }
  return `整轴已买下，补付本单余款 ¥${(info.dueCents / 100).toFixed(2)} 后即可开剪。`
}
function refundTone(status: string) {
  return status === 'done' ? 'good' : status === 'interrupted' ? 'warn' : 'neutral'
}
function refundText(status: string) {
  return ({ due: '待退款', interrupted: '中断待重试', done: '已退款' } as Record<string, string>)[status] ?? status
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[4]" hint="两张拼线单共用同色线：每单四米，整轴十米三十元，只能整轴购买。">
      <StatusPill :tone="bothPaid ? 'good' : 'neutral'">{{ bothPaid ? settledText : '收款进行中' }}</StatusPill>
    </SectionHead>

    <section class="panel quote-brief" data-testid="quote-summary">
      <h2>报价结论</h2>
      <p class="quote-lead">{{ headLine }}</p>
      <dl class="metrics">
        <div class="metric" data-testid="first-due"><dt>首客此刻应付</dt><dd><strong>{{ yuan(first?.dueCents ?? 0) }}</strong><small>{{ firstDueNote }}</small></dd></div>
        <div class="metric"><dt>整轴单价</dt><dd><strong>{{ yuan(SPOOL_CENTS) }}</strong><small>{{ SPOOL_METERS }} 米一轴，不拆零</small></dd></div>
        <div class="metric"><dt>已收款</dt><dd><strong>{{ yuan(received) }}</strong><small>其中已退 {{ yuan(refunded) }}</small></dd></div>
        <div class="metric"><dt>{{ shareLabel }}</dt><dd><strong>{{ yuan(share) }}</strong><small>多收部分退回原单</small></dd></div>
      </dl>
      <ul class="quote-points">
        <li v-if="secondOpen"><strong>少垫线钱：</strong>首客单独先付 {{ yuan(SPOOL_CENTS) }} 可当天开剪；若等二客同时到账，两笔各 {{ yuan(SPOOL_CENTS / 2) }} 即可，但开剪要等两笔到齐。</li>
        <li v-else-if="active.length === 2"><strong>少垫线钱：</strong>首客先付 {{ yuan(SPOOL_CENTS) }} 买下整轴即可当天开剪，多收部分在两单付清后退回原单。</li>
        <li v-else><strong>少垫线钱：</strong>二客未定或已撤单，首客先付 {{ yuan(SPOOL_CENTS) }} 买下整轴即可当天开剪，此后不再退回。</li>
        <li><strong>退款口径：</strong>{{ active.length === 2 ? '两单都付清后每单只承担 ' + yuan(share) + '，多收的金额按原单退回。' : '只余一单时由该单承担整轴 ' + yuan(SPOOL_CENTS) + '。' }}</li>
      </ul>
    </section>

    <div class="quote-grid">
      <section v-if="first" class="panel quote-card" data-testid="order-first">
        <div class="quote-head">
          <h2>{{ first.order.name }}</h2>
          <StatusPill :tone="stageTone(first.stage)">{{ stageText(first.stage) }}</StatusPill>
        </div>
        <p>{{ first.order.note }}</p>
        <dl class="quote-facts">
          <div><dt>需线</dt><dd>{{ first.order.meters }} 米</dd></div>
          <div><dt>分摊价</dt><dd>{{ yuan(first.shareCents) }}</dd></div>
          <div><dt>已收</dt><dd>{{ yuan(first.order.paidCents) }}</dd></div>
          <div><dt>已退</dt><dd>{{ yuan(first.order.refundedCents) }}</dd></div>
          <div><dt>此刻应付</dt><dd>{{ yuan(first.dueCents) }}</dd></div>
          <div><dt>何时能剪</dt><dd>{{ cutWhen(first) }}</dd></div>
        </dl>
        <p v-if="first.order.status === 'paid' && first.order.paidCents > first.shareCents && !first.order.refundedCents" class="quote-hint">
          二客付清后，原单将退回 {{ yuan(first.order.paidCents - first.shareCents) }}，实际只出 {{ yuan(first.shareCents) }}。
        </p>
        <div class="actions action-row">
          <AppButton v-if="first.dueCents > 0" primary :disabled="app.state.role === 'reader'" @click="payFirst">
            收首客款 {{ yuan(first.dueCents) }}
          </AppButton>
          <AppButton v-if="!first.cutAt && first.order.status !== 'cancelled'" :disabled="!first.canCut || app.state.role === 'reader'" @click="cutFirst">
            开剪首客四米
          </AppButton>
          <span v-if="first.cutAt" class="muted">开剪时间 {{ rowTime(first.cutAt) }}</span>
        </div>
      </section>

      <section v-if="second" class="panel quote-card" data-testid="order-second">
        <div class="quote-head">
          <h2>{{ second.order.name }}</h2>
          <StatusPill :tone="stageTone(second.stage)">{{ stageText(second.stage) }}</StatusPill>
        </div>
        <p>{{ second.order.note }}</p>
        <dl class="quote-facts">
          <div><dt>需线</dt><dd>{{ second.order.meters }} 米</dd></div>
          <div><dt>分摊价</dt><dd>{{ yuan(second.shareCents) }}</dd></div>
          <div><dt>已收</dt><dd>{{ yuan(second.order.paidCents) }}</dd></div>
          <div><dt>已退</dt><dd>{{ yuan(second.order.refundedCents) }}</dd></div>
          <div><dt>此刻应付</dt><dd>{{ yuan(second.dueCents) }}</dd></div>
          <div><dt>何时能剪</dt><dd>{{ cutWhen(second) }}</dd></div>
        </dl>
        <p v-if="second.order.status === 'open'" class="quote-hint">二客付款前可以撤单；首客已垫整轴时，二客只需补 {{ yuan(share) }}。</p>
        <div class="actions action-row">
          <AppButton v-if="second.dueCents > 0" primary :disabled="app.state.role === 'reader'" @click="paySecond">
            收二客款 {{ yuan(second.dueCents) }}
          </AppButton>
          <AppButton v-if="second.order.status === 'open' && second.order.paidCents === 0" :disabled="app.state.role === 'reader'" @click="cancelSecond">
            二客撤单
          </AppButton>
          <AppButton v-if="!second.cutAt && second.order.status !== 'cancelled'" :disabled="!second.canCut || app.state.role === 'reader'" @click="cutSecond">
            开剪二客四米
          </AppButton>
        </div>
      </section>

      <section class="panel quote-card" data-testid="spool-panel">
        <h2>整轴与开剪</h2>
        <dl class="quote-facts">
          <div><dt>已购整轴</dt><dd>{{ bought }} 轴 / {{ metersBought(quote) }} 米</dd></div>
          <div><dt>当前需轴</dt><dd>{{ needed }} 轴（{{ activeOrders(quote).reduce((sum, order) => sum + order.meters, 0) }} 米）</dd></div>
          <div><dt>购轴占用</dt><dd>{{ yuan(spend) }}</dd></div>
          <div><dt>已收净余款</dt><dd>{{ yuan(balance) }}</dd></div>
        </dl>
        <p class="quote-hint">两笔款同批到账也只购一轴：四米加四米共八米，落在十米一轴之内。</p>
        <div class="actions action-row">
          <AppButton v-if="bothOpen" primary :disabled="app.state.role === 'reader'" @click="payTogether">
            二客确认，两笔同时到账（各 {{ yuan(SPOOL_CENTS / 2) }}）
          </AppButton>
        </div>
      </section>

      <section class="panel quote-card" data-testid="refund-panel">
        <h2>退回原单</h2>
        <p v-if="!refunds.length" class="quote-hint">{{ active.length === 2 ? '暂无需退款的任务。两单付清后，多收金额会在这里按原单生成退款。' : '暂无需退款的任务。' }}</p>
        <ul v-else class="refund-list">
          <li v-for="refund in refunds" :key="refund.id" class="refund-row">
            <div>
              <h3>{{ refund.orderName }} · {{ yuan(refund.amountCents) }}</h3>
              <p>{{ refundText(refund.status) }}<span v-if="refund.attempts"> · 已尝试 {{ refund.attempts }} 次</span><span v-if="refund.lastError"> · {{ refund.lastError }}</span></p>
              <small v-if="refund.status === 'done' && refund.completedAt">完成于 {{ rowTime(refund.completedAt) }}</small>
            </div>
            <StatusPill :tone="refundTone(refund.status)">{{ refundText(refund.status) }}</StatusPill>
            <div class="actions">
              <AppButton v-if="refund.status === 'due'" :disabled="app.state.role === 'reader'" @click="refundSucceed(refund.id)">发起退款</AppButton>
              <AppButton v-if="refund.status === 'due'" :disabled="app.state.role === 'reader'" @click="refundFail(refund.id)">模拟通道中断</AppButton>
              <AppButton v-if="refund.status === 'interrupted'" primary :disabled="app.state.role === 'reader'" @click="refundSucceed(refund.id)">重试退款</AppButton>
            </div>
          </li>
        </ul>
      </section>
    </div>

    <section class="panel quote-log">
      <h2>开剪记录</h2>
      <p v-if="!quote.cutting.length" class="quote-hint">首客付款后即可开剪；开剪前已收的款必须够买整轴。</p>
      <ol v-else class="inline-list">
        <li v-for="batch in quote.cutting" :key="batch.id">
          {{ rowTime(batch.at) }} · 开剪 {{ batch.orderIds.map(id => quote.orders.find(order => order.id === id)?.name).join('、') }} · 当时已购 {{ batch.spools }} 轴
        </li>
      </ol>
    </section>

    <p v-if="notice" class="notice" role="status" data-testid="quote-notice">{{ notice }}</p>
    <p v-if="error" class="feedback" role="alert" data-testid="quote-error">{{ error }}</p>
  </main>
</template>

<style scoped>
.quote-points { margin: 18px 0 0; padding-left: 20px; display: grid; gap: 7px; color: var(--muted); }
.quote-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin-top: 20px; }
.quote-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.quote-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; background: var(--line); border: 1px solid var(--line); margin: 14px 0; }
.quote-facts > div { background: var(--panel); padding: 9px 11px; }
.quote-facts dt { font-size: 12px; color: var(--muted); }
.quote-facts dd { margin: 2px 0 0; font: 600 14px var(--code); font-variant-numeric: tabular-nums; }
.quote-lead { font-size: 15px; color: var(--fg); font-weight: 600; margin-bottom: 0; }
.quote-brief .metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.quote-hint { font-size: 13px; margin-bottom: 0; }
.refund-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
.refund-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; border-top: 1px solid var(--line); padding-top: 10px; }
.refund-row h3 { margin-bottom: 2px; }
.refund-row p { margin-bottom: 0; font-size: 13px; }
.refund-row .actions { flex-wrap: nowrap; }
.quote-log { margin-top: 20px; }
.notice { margin: 14px 0 0; color: var(--good); font-size: 14px; }
@media (max-width: 980px) { .quote-brief .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 720px) { .quote-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
