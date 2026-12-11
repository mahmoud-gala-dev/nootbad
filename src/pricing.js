// Freelance pricing: every number here comes from the user. No live platform
// fees, no tax tables, no exchange rates. Pure so it can be tested.

const num = (v) => {
  const n = Number(String(v == null ? '' : v).replace(/,/g, '.'))
  return Number.isFinite(n) ? n : 0
}
const pct = (v) => Math.min(95, Math.max(0, num(v))) / 100

export function roundUpTo(n, step = 5) {
  const s = Math.max(1, num(step))
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.ceil(n / s) * s
}

// The platform takes its cut of the client price and tax comes off it too, so
// the price has to be grossed up until what is left covers cost plus margin.
export function priceQuote({ hours = 0, rate = 0, fixed = 0, extras = 0, commission = 0, tax = 0, margin = 0, round = 0 } = {}) {
  const h = Math.max(0, num(hours))
  const r = Math.max(0, num(rate))
  const fx = Math.max(0, num(fixed))
  const ex = Math.max(0, num(extras))
  const cost = (fx > 0 ? fx : h * r) + ex
  if (cost <= 0) return { ok: false, error: 'اكتب الساعات وسعر الساعة، أو مبلغ المشروع' }
  const c = pct(commission)
  const t = pct(tax)
  const m = Math.max(0, num(margin)) / 100
  const keep = 1 - c - t
  if (keep <= 0.05) return { ok: false, error: 'العمولة والضريبة مع بعض سايبين صفر من السعر' }
  const target = cost * (1 + m)
  const raw = target / keep
  const price = num(round) > 0 ? roundUpTo(raw, round) : raw
  const fee = price * c
  const taxes = price * t
  const net = price - fee - taxes
  return {
    ok: true,
    cost, target, price, fee, taxes, net,
    profit: net - cost,
    perHour: h > 0 ? net / h : 0,
    hours: h,
    commission: c * 100,
    tax: t * 100,
    margin: m * 100,
  }
}

export function money(n, { currency = 'EGP', digits = 0 } = {}) {
  const v = Number(n) || 0
  const s = v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return currency ? s + ' ' + currency : s
}

export function quoteLines(q, { currency = 'EGP', lang = 'ar' } = {}) {
  if (!q || !q.ok) return ''
  const ar = lang === 'ar'
  const L = []
  L.push(ar ? 'عرض سعر' : 'Quote')
  L.push((ar ? 'التكلفة: ' : 'Cost: ') + money(q.cost, { currency }))
  if (q.hours) L.push((ar ? 'الوقت: ' : 'Time: ') + q.hours + (ar ? ' ساعة' : ' h'))
  L.push((ar ? 'سعر العميل: ' : 'Client price: ') + money(q.price, { currency }))
  if (q.commission) L.push((ar ? 'عمولة المنصة (' : 'Platform fee (') + q.commission + '%): ' + money(q.fee, { currency }))
  if (q.tax) L.push((ar ? 'الضريبة (' : 'Tax (') + q.tax + '%): ' + money(q.taxes, { currency }))
  L.push((ar ? 'الصافي: ' : 'Net: ') + money(q.net, { currency }))
  if (q.hours) L.push((ar ? 'الصافي للساعة: ' : 'Net per hour: ') + money(q.perHour, { currency }))
  return L.join('\n')
}
