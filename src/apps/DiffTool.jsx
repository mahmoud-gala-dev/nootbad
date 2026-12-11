import React from 'react'
import { useApp } from '../ctx.jsx'
import { diffLines, diffSummary, buildDiffAiPrompt, inlineDiff, diffToText } from '../devtools.js'
import { askAI, providerSummary } from '../ai.js'
import { SparkIcon, CopyIcon, CheckIcon, TrashIcon } from '../icons.jsx'

export default function DiffTool() {
  const { lang, openItem } = useApp()
  const ar = lang === 'ar'
  const [a, setA] = React.useState('')
  const [b, setB] = React.useState('')
  const [res, setRes] = React.useState(null)
  const [copied, setCopied] = React.useState(false)
  const [mode, setMode] = React.useState('explain')
  const [question, setQuestion] = React.useState('')
  const [full, setFull] = React.useState(false)
  const [ai, setAi] = React.useState({ status: 'idle' })
  const [ignoreWs, setIgnoreWs] = React.useState(false)
  const prov = providerSummary()

  const compare = () => {
    const r = diffLines(a, b, { ignoreWhitespace: ignoreWs })
    setRes(r)
    setAi({ status: 'idle' })
  }

  // Drop a text file on either side instead of pasting it.
  const dropFile = (e, setter) => {
    e.preventDefault()
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]
    if (!f) return
    const r = new FileReader()
    r.onload = () => { setter(String(r.result || '')); setRes(null) }
    r.readAsText(f)
  }

  const summary = res && res.ok ? diffSummary(res) : ''
  const sent = res && res.ok ? buildDiffAiPrompt({ mode, diffText: summary, a: full ? a : '', b: full ? b : '', question }) : ''

  const ask = async () => {
    if (!prov) { setAi({ status: 'noprovider' }); return }
    if (!res || !res.ok) return
    setAi({ status: 'loading' })
    const out = await askAI(sent, { maxTokens: 900, system: 'انت مراجع كود مصري دقيق ومختصر. رد بالعربي المصري في نقاط.' })
    if (out.ok) setAi({ status: 'ok', text: out.text, provider: out.provider, ms: out.ms })
    else setAi({ status: 'error', error: out.error })
  }

  const copy = async (t) => {
    if (!t) return
    try { await navigator.clipboard.writeText(t); setCopied(true); setTimeout(() => setCopied(false), 1400) } catch (e) {}
  }

  const mono = { fontFamily: 'JetBrains Mono, ui-monospace, monospace', fontSize: 12 }
  const rowStyle = (t) => ({
    background: t === 'add' ? 'rgba(52,211,153,.14)' : t === 'del' ? 'rgba(248,113,113,.14)' : 'transparent',
    color: t === 'add' ? '#6ee7b7' : t === 'del' ? '#fca5a5' : 'var(--text)',
  })

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn primary sm" onClick={compare}>{ar ? 'قارن' : 'Compare'}</button>
        <button className="btn sm" onClick={() => { setA(b); setB(a); setRes(null) }}>{ar ? 'بدّل النصين' : 'swap'}</button>
        <button className={'btn sm' + (ignoreWs ? ' primary' : '')} onClick={() => { setIgnoreWs(!ignoreWs); setRes(null) }}>
          {ar ? 'تجاهل المسافات' : 'ignore spaces'}
        </button>
        <button className="btn sm ghost" onClick={() => { setA(''); setB(''); setRes(null); setAi({ status: 'idle' }) }}><TrashIcon size={12} /> {ar ? 'مسح' : 'clear'}</button>
        {res && res.ok && (
          <span className="small muted">
            {ar ? `${res.stats.added} مضاف · ${res.stats.removed} محذوف · ${res.stats.same} زي ما هو` : `+${res.stats.added} -${res.stats.removed} =${res.stats.same}`}
            {res.identical && (ar ? ' — مفيش فرق' : ' — identical')}
          </span>
        )}
        {res && !res.ok && <span className="small" style={{ color: '#ef4444' }}>{res.error}</span>}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'النسخة القديمة' : 'Old'}</label>
          <textarea className="textarea mono" dir="ltr" rows={10} value={a} aria-label={ar ? 'النص الأول' : 'first text'} onChange={(e) => setA(e.target.value)} style={mono}
            onDrop={(e) => dropFile(e, setA)} onDragOver={(e) => e.preventDefault()} />
        </div>
        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'النسخة الجديدة' : 'New'}</label>
          <textarea className="textarea mono" dir="ltr" rows={10} value={b} aria-label={ar ? 'النص التاني' : 'second text'} onChange={(e) => setB(e.target.value)} style={mono}
            onDrop={(e) => dropFile(e, setB)} onDragOver={(e) => e.preventDefault()} />
        </div>
      </div>

      {res && res.ok && res.rows.length > 0 && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="scroll" style={{ maxHeight: 300, ...mono }} dir="ltr">
            {res.rows.map((r, i) => {
              // An added line that replaces a deleted one gets word-level marks.
              const pair = r.type === 'add' && res.rows[i - 1] && res.rows[i - 1].type === 'del' ? res.rows[i - 1].a : null
              return (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '42px 42px 1fr', ...rowStyle(r.type), padding: '2px 8px', whiteSpace: 'pre-wrap' }}>
                  <span style={{ opacity: .45 }}>{r.na || ''}</span>
                  <span style={{ opacity: .45 }}>{r.nb || ''}</span>
                  <span>
                    {r.type === 'add' ? '+ ' : r.type === 'del' ? '- ' : '  '}
                    {pair !== null && r.type === 'add'
                      ? inlineDiff(pair, r.b).map((seg, k) => (
                        <span key={k} style={seg.t === 'add' ? { background: 'rgba(52,211,153,.35)', borderRadius: 3 } : { opacity: .55 }}>{seg.s}</span>
                      ))
                      : (r.type === 'add' ? r.b : r.a)}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="card" style={{ display: 'grid', gap: 10 }}>
        <div className="row" style={{ gap: 8 }}>
          <span className="icon-glyph g-ai" style={{ width: 26, height: 26, borderRadius: 8 }}><SparkIcon size={14} /></span>
          <b className="grow">{ar ? 'مساعد الفرق' : 'Diff assistant'}</b>
          {prov ? <span className="small muted" dir="ltr">{prov.name}{prov.model ? ' · ' + prov.model : ''}</span> : <span className="small muted">{ar ? 'مفيش مزوّد مفعّل' : 'no provider'}</span>}
        </div>

        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {[['explain', ar ? 'اشرح الفرق' : 'explain'], ['review', ar ? 'راجع كأنه PR' : 'review'], ['fix', ar ? 'اقترح إصلاح' : 'suggest fix']].map(([k, l]) => (
            <button key={k} className={'chip-btn' + (mode === k ? ' on' : '')} onClick={() => setMode(k)}>{l}</button>
          ))}
        </div>

        <input className="input" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={ar ? 'سؤال زيادة (اختياري): ده آمن؟ بيأثر على إيه؟' : 'optional question'} />

        <div className="small muted" style={{ lineHeight: 1.8 }}>
          {ar
            ? 'مفيش حاجة بتتبعت لوحدها. اللي هيتبعت لما تدوس الزرار: الفرق بس (' + (summary ? summary.split('\n').length : 0) + ' سطر) لمزوّد الذكاء المفعّل عندك.'
            : 'Nothing is sent automatically. Pressing the button sends only the changed lines to your active provider.'}
        </div>
        <label className="row small" style={{ gap: 6 }}>
          <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />
          {ar ? 'ابعت النص الكامل كمان (مش الفرق بس)' : 'also send the full texts'}
        </label>

        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button className="btn primary sm" onClick={ask} disabled={!res || !res.ok || ai.status === 'loading' || !prov}>
            <SparkIcon size={13} /> {ai.status === 'loading' ? (ar ? 'بيسأل…' : 'asking…') : (ar ? 'اسأل الذكاء' : 'Ask AI')}
          </button>
          <button className="btn sm" onClick={() => copy(diffToText(res))} disabled={!res || !res.ok}>{copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ الفرق' : 'copy diff'}</button>
          <button className="btn sm" onClick={() => copy(sent)} disabled={!sent}>{copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ اللي هيتبعت' : 'copy payload'}</button>
          {!prov && <button className="btn sm" onClick={() => openItem('ai', null)}>{ar ? 'افتح مفاتيح الذكاء' : 'open AI Console'}</button>}
          <span className="small muted">{sent.length} {ar ? 'حرف' : 'chars'}</span>
        </div>

        {ai.status === 'noprovider' && <div className="small muted">{ar ? 'محتاج مزوّد مفعّل في "مفاتيح الذكاء" الأول.' : 'Configure a provider first.'}</div>}
        {ai.status === 'error' && <div className="small" style={{ color: '#ef4444' }}>{ai.error}</div>}
        {ai.status === 'ok' && (
          <div>
            <div className="ask-answer" style={{ whiteSpace: 'pre-wrap' }}>{ai.text}</div>
            <div className="small muted" dir="ltr">{ai.provider} · {ai.ms}ms</div>
          </div>
        )}
      </div>
    </div>
  )
}
