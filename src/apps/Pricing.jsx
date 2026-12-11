import React from 'react'
import { useApp } from '../ctx.jsx'
import { priceQuote, quoteLines, money } from '../pricing.js'
import { one, run } from '../db.js'
import { CopyIcon, CheckIcon, CalcIcon } from '../icons.jsx'

const KEY = 'pricing_last'

const load = () => {
  try {
    const row = one("SELECT value FROM settings WHERE key = ?", [KEY])
    return row && row.value ? JSON.parse(row.value) : {}
  } catch (e) { return {} }
}

export default function Pricing() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const saved = React.useMemo(load, [])
  const [hours, setHours] = React.useState(saved.hours != null ? String(saved.hours) : '10')
  const [rate, setRate] = React.useState(saved.rate != null ? String(saved.rate) : '150')
  const [fixed, setFixed] = React.useState(saved.fixed != null ? String(saved.fixed) : '')
  const [extras, setExtras] = React.useState(saved.extras != null ? String(saved.extras) : '0')
  const [commission, setCommission] = React.useState(saved.commission != null ? String(saved.commission) : '20')
  const [tax, setTax] = React.useState(saved.tax != null ? String(saved.tax) : '0')
  const [margin, setMargin] = React.useState(saved.margin != null ? String(saved.margin) : '20')
  const [currency, setCurrency] = React.useState(saved.currency || 'EGP')
  const [copied, setCopied] = React.useState(false)

  const q = priceQuote({ hours, rate, fixed, extras, commission, tax, margin })
  const lines = q.ok ? quoteLines(q, { currency, lang }) : ''

  React.useEffect(() => {
    try {
      run("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
        [KEY, JSON.stringify({ hours, rate, fixed, extras, commission, tax, margin, currency })])
    } catch (e) {}
  }, [hours, rate, fixed, extras, commission, tax, margin, currency])

  const copy = async () => {
    try { await navigator.clipboard.writeText(lines); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch (e) {}
  }

  const F = ({ label, value, set, hint, ltr }) => (
    <div className="field" style={{ margin: 0 }}>
      <label>{label}</label>
      <input className="input" inputMode="decimal" dir={ltr ? 'ltr' : undefined} value={value} onChange={(e) => set(e.target.value)} />
      {hint && <div className="small muted" style={{ marginTop: 4 }}>{hint}</div>}
    </div>
  )

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
      <div className="row" style={{ gap: 8 }}>
        <span className="icon-glyph g-price" style={{ width: 26, height: 26, borderRadius: 8 }}><CalcIcon size={14} /></span>
        <span className="grow small muted">{ar ? 'كل الأرقام بإيدك — مفيش عمولة أو ضريبة أو دولار بيتجابوا لوحدهم' : 'all numbers are yours, nothing is fetched'}</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        <F label={ar ? 'ساعات الشغل' : 'Hours'} value={hours} set={setHours} ltr />
        <F label={ar ? 'سعر ساعتك' : 'Your rate'} value={rate} set={setRate} ltr />
        <F label={ar ? 'أو مبلغ ثابت للمشروع (اختياري)' : 'or fixed project price'} value={fixed} set={setFixed} ltr hint={ar ? 'لو مكتوب، بيحل محل الساعات × السعر' : 'replaces hours × rate'} />
        <F label={ar ? 'مصاريف زيادة' : 'Extras'} value={extras} set={setExtras} ltr />
        <F label={ar ? 'هامش الربح %' : 'Margin %'} value={margin} set={setMargin} ltr />
        <F label={ar ? 'عمولة المنصة %' : 'Platform fee %'} value={commission} set={setCommission} ltr hint={ar ? 'زي عمولة خمسات أو مستقل' : 'e.g. the marketplace cut'} />
        <F label={ar ? 'ضريبة %' : 'Tax %'} value={tax} set={setTax} ltr />
        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'العملة' : 'Currency'}</label>
          <input className="input" value={currency} onChange={(e) => setCurrency(e.target.value)} />
        </div>
      </div>

      {!q.ok && <div className="small" style={{ color: '#ef4444' }}>{q.error}</div>}

      {q.ok && (
        <div className="card" style={{ display: 'grid', gap: 8 }}>
          <div className="row" style={{ alignItems: 'baseline' }}>
            <span className="grow">{ar ? 'السعر اللي تقوله للعميل' : 'Client price'}</span>
            <b style={{ fontSize: 22 }} dir="ltr">{money(q.price, { currency })}</b>
          </div>
          <div className="row small muted"><span className="grow">{ar ? 'التكلفة (وقتك + مصاريف)' : 'Cost'}</span><span dir="ltr">{money(q.cost, { currency })}</span></div>
          <div className="row small muted"><span className="grow">{ar ? 'عمولة المنصة' : 'Platform fee'} ({q.commission}%)</span><span dir="ltr">{money(q.fee, { currency })}</span></div>
          <div className="row small muted"><span className="grow">{ar ? 'الضريبة' : 'Tax'} ({q.tax}%)</span><span dir="ltr">{money(q.taxes, { currency })}</span></div>
          <div className="row" style={{ borderTop: '1px solid var(--border)', paddingTop: 6 }}>
            <b className="grow">{ar ? 'الصافي في جيبك' : 'Net to you'}</b>
            <b dir="ltr">{money(q.net, { currency })}</b>
          </div>
          {q.hours > 0 && (
            <div className="row small muted"><span className="grow">{ar ? 'الصافي للساعة' : 'Net per hour'}</span><span dir="ltr">{money(q.perHour, { currency })}</span></div>
          )}
        </div>
      )}

      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn primary sm" onClick={copy} disabled={!q.ok}>{copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ عرض السعر' : 'copy quote'}</button>
        <span className="small muted">{ar ? 'الأرقام بتتخزن محليًا عشان ترجع تلاقيها.' : 'Inputs are saved locally.'}</span>
      </div>

      {q.ok && <textarea className="textarea mono" rows={7} readOnly value={lines} aria-label={lang === 'ar' ? 'ملخص العرض' : 'quote summary'} style={{ fontSize: 12.5 }} />}
    </div>
  )
}
