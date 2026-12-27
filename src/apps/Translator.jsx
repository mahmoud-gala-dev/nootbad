import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { searchGlossary, exactTerm, glossaryCount } from '../glossary.js'
import { askAI, providerSummary } from '../ai.js'
import { SearchIcon, PlusIcon, TrashIcon, CopyIcon, CheckIcon, SparkIcon } from '../icons.jsx'

export default function Translator() {
  const { lang, openItem } = useApp()
  const ar = lang === 'ar'
  const [q, setQ] = React.useState('')
  const [custom, setCustom] = React.useState([])
  const [adding, setAdding] = React.useState(false)
  const [form, setForm] = React.useState({ en: '', ar: '', note: '' })
  const [copied, setCopied] = React.useState('')
  const [full, setFull] = React.useState('')
  const [translated, setTranslated] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [note, setNote] = React.useState('')
  const provider = React.useMemo(() => { try { return providerSummary() } catch (e) { return null } }, [])

  const load = React.useCallback(() => {
    try { setCustom(all('SELECT * FROM glossary_terms ORDER BY id DESC')) } catch (e) { setCustom([]) }
  }, [])
  React.useEffect(() => { load() }, [load])

  const hits = React.useMemo(() => searchGlossary(q, { custom }), [q, custom])
  const exact = React.useMemo(() => exactTerm(q, custom), [q, custom])

  const copy = async (text, tag) => {
    try { await navigator.clipboard.writeText(text); setCopied(tag); setTimeout(() => setCopied(''), 1300) } catch (e) {}
  }

  const addTerm = () => {
    if (!form.en.trim() || !form.ar.trim()) return
    run('INSERT INTO glossary_terms (en, ar, note, created_at) VALUES (?,?,?,?)', [form.en.trim(), form.ar.trim(), form.note.trim(), nowISO()])
    setForm({ en: '', ar: '', note: '' })
    setAdding(false)
    load()
  }

  const translateFull = async () => {
    const text = full.trim()
    if (!text) return
    setBusy(true); setNote('')
    try {
      const res = await askAI((ar ? 'ترجم النص ده للعربي (أو للإنجليزي لو هو عربي)، وسيب الكود والمصطلحات التقنية زي ما هي:\n\n' : 'Translate this text to English (or Arabic if it is English), keep code and technical terms as they are:\n\n') + text, { maxTokens: 900 })
      if (res.ok) setTranslated(res.text)
      else { setTranslated(''); setNote(res.error || (ar ? 'الترجمة فشلت' : 'translation failed')) }
    } catch (e) {
      setNote(ar ? 'الترجمة فشلت: ' : 'failed: ' + (e.message || ''))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
      <div className="row" style={{ gap: 6 }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <span style={{ position: 'absolute', insetInlineStart: 10, top: 9, color: 'var(--muted)' }}><SearchIcon size={15} /></span>
          <input autoFocus className="input" data-test="tr-input" style={{ paddingInlineStart: 30 }} value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={ar ? 'اكتب مصطلح عربي أو إنجليزي — القاموس شغال أوفلاين' : 'type an Arabic or English term — works offline'} aria-label={ar ? 'ابحث عن مصطلح' : 'term'} />
        </div>
        <button className="btn sm" onClick={() => setAdding(!adding)}><PlusIcon size={12} /> {ar ? 'مصطلح خاص' : 'own term'}</button>
      </div>

      {adding && (
        <div className="card" style={{ display: 'grid', gap: 6 }}>
          <div className="row" style={{ gap: 6 }}>
            <input className="input mono" dir="ltr" placeholder="term (en)" value={form.en} onChange={(e) => setForm({ ...form, en: e.target.value })} />
            <input className="input" placeholder="المصطلح بالعربي" value={form.ar} onChange={(e) => setForm({ ...form, ar: e.target.value })} />
          </div>
          <input className="input" placeholder={ar ? 'شرح قصير (اختياري)' : 'note (optional)'} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          <div className="row" style={{ gap: 6 }}>
            <button className="btn primary sm" onClick={addTerm}>{ar ? 'احفظ' : 'save'}</button>
            <button className="btn sm ghost" onClick={() => setAdding(false)}>{ar ? 'إلغاء' : 'cancel'}</button>
          </div>
        </div>
      )}

      {exact && (
        <div className="card" data-test="tr-exact" style={{ display: 'grid', gap: 4 }}>
          <div className="row" style={{ gap: 8 }}>
            <b className="mono" dir="ltr" style={{ fontSize: 16 }}>{exact.en}</b>
            <span className="muted">↔</span>
            <b style={{ fontSize: 16 }}>{exact.ar}</b>
            <span className="grow" />
            <button className="btn sm" onClick={() => copy(exact.ar + ' — ' + exact.en, 'exact')}>{copied === 'exact' ? <CheckIcon size={12} /> : <CopyIcon size={12} />}</button>
          </div>
          {exact.note && <div className="small muted">{exact.note}</div>}
        </div>
      )}

      <div style={{ display: 'grid', gap: 6 }}>
        {(q.trim() ? hits : []).map((h) => (
          <div key={h.en + h.ar} className="card" style={{ display: 'grid', gap: 2, padding: '7px 10px' }}>
            <div className="row" style={{ gap: 8 }}>
              <span className="mono grow" dir="ltr" style={{ fontSize: 13 }}>{h.en}</span>
              <span style={{ fontSize: 13 }}>{h.ar}</span>
            </div>
            {h.note && <div className="small muted">{h.note}</div>}
          </div>
        ))}
        {q.trim() && !hits.length && (
          <div className="empty"><SearchIcon size={22} /><span>{ar ? 'المصطلح ده مش في القاموس — ضيفه من "مصطلح خاص"' : 'not in the dictionary — add it as your own term'}</span></div>
        )}
        {!q.trim() && <div className="small muted">{glossaryCount()} {ar ? 'مصطلح تقني جاهز، شغال من غير إنترنت.' : 'technical terms, available offline.'}</div>}
      </div>

      {custom.length > 0 && (
        <div style={{ display: 'grid', gap: 4 }}>
          <b className="small">{ar ? 'مصطلحاتك' : 'your terms'}</b>
          {custom.map((c) => (
            <div key={c.id} className="row" style={{ gap: 8 }}>
              <span className="mono small grow" dir="ltr">{c.en}</span>
              <span className="small">{c.ar}</span>
              <button className="iconbtn" aria-label={ar ? 'احذف' : 'delete'} onClick={() => { run('DELETE FROM glossary_terms WHERE id = ?', [c.id]); load() }}><TrashIcon size={12} /></button>
            </div>
          ))}
        </div>
      )}

      <div className="card" style={{ display: 'grid', gap: 6 }}>
        <b className="small">{ar ? 'ترجمة نص كامل (اختياري — بيحتاج مزوّد في AI Console)' : 'full text translation (optional, needs a provider in AI Console)'}</b>
        <textarea className="textarea" rows={3} value={full} onChange={(e) => setFull(e.target.value)} placeholder={ar ? 'الصق نص إنجليزي أو عربي' : 'paste text'} />
        <div className="row" style={{ gap: 6 }}>
          <button className="btn primary sm" onClick={translateFull} disabled={busy || !full.trim()}><SparkIcon size={12} /> {busy ? (ar ? 'بيترجم…' : 'translating…') : (ar ? 'ترجم' : 'translate')}</button>
          {provider
            ? <span className="small muted">{provider.name}{provider.model ? ' · ' + provider.model : ''}</span>
            : <button className="btn sm" data-test="tr-open-keys" onClick={() => openItem('ai')}>{ar ? 'مفيش مفتاح — افتح مفاتيح الذكاء' : 'no key — open the keys screen'}</button>}
        </div>
        {note && <div className="small" style={{ color: '#fca5a5' }}>{note}</div>}
        {translated && (
          <div style={{ display: 'grid', gap: 4 }}>
            <div className="small" style={{ whiteSpace: 'pre-wrap' }}>{translated}</div>
            <button className="btn sm" onClick={() => copy(translated, 'tr')}>{copied === 'tr' ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ' : 'copy'}</button>
          </div>
        )}
      </div>
    </div>
  )
}
