import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { filterErrors, errorCounts, errorTitle } from '../miniapps.js'
import { PlusIcon, TrashIcon, CopyIcon, CheckIcon, SearchIcon, RefreshIcon, WrenchIcon } from '../icons.jsx'
import { deleteRow } from '../undoBus.js'

const VIEWS = [['all', 'الكل'], ['open', 'معلّق'], ['solved', 'محلول']]

export default function ErrorBank() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [rows, setRows] = React.useState([])
  const [q, setQ] = React.useState('')
  const [view, setView] = React.useState('all')
  const [open, setOpen] = React.useState(null)
  const [form, setForm] = React.useState({ error: '', context: '', solution: '', tags: '' })
  const [adding, setAdding] = React.useState(false)
  const [copied, setCopied] = React.useState('')

  const load = React.useCallback(() => setRows(all('SELECT * FROM error_entries ORDER BY updated_at DESC')), [])
  React.useEffect(() => { load() }, [load])

  const save = (id, patch) => {
    const row = rows.find((r) => r.id === id)
    if (!row) return
    const next = { ...row, ...patch }
    run('UPDATE error_entries SET error = ?, context = ?, solution = ?, tags = ?, solved = ?, uses = ?, updated_at = ? WHERE id = ?',
      [next.error || '', next.context || '', next.solution || '', next.tags || '', next.solved ? 1 : 0, next.uses || 0, nowISO(), id])
    load()
  }

  const add = () => {
    if (!form.error.trim()) return
    run('INSERT INTO error_entries (error, context, solution, tags, solved, uses, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)',
      [form.error.trim(), form.context.trim(), form.solution.trim(), form.tags.trim(), form.solution.trim() ? 1 : 0, 0, nowISO(), nowISO()])
    setForm({ error: '', context: '', solution: '', tags: '' })
    setAdding(false)
    load()
  }

  const del = (id) => { const row = rows.find((r) => r.id === id); if (row) deleteRow('error_entries', row, { refresh: load }) }
  const copy = async (text, id) => {
    try { await navigator.clipboard.writeText(text); setCopied(String(id)); setTimeout(() => setCopied(''), 1400) } catch (e) {}
  }

  const shown = filterErrors(rows, { query: q, view })
  const c = errorCounts(rows)

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 170 }}>
          <span style={{ position: 'absolute', insetInlineStart: 10, top: 9, color: 'var(--muted)' }}><SearchIcon size={15} /></span>
          <input className="input" data-test="bank-search" style={{ paddingInlineStart: 30 }} value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={ar ? 'ابحث في الأخطاء والحلول' : 'search errors and fixes'} />
        </div>
        <button className="btn primary sm" onClick={() => setAdding(!adding)}><PlusIcon size={13} /> {ar ? 'خطأ جديد' : 'new error'}</button>
      </div>

      <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
        {VIEWS.map(([k, label]) => (
          <button key={k} className={'chip' + (view === k ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', opacity: view === k ? 1 : .65 }}
            onClick={() => setView(k)}>{ar ? label : k} ({c[k]})</button>
        ))}
      </div>

      {adding && (
        <div className="card" style={{ display: 'grid', gap: 8 }}>
          <div className="field" style={{ margin: 0 }}>
            <label>{ar ? 'نص الخطأ' : 'error'}</label>
            <textarea className="textarea mono" data-test="bank-error" rows={3} dir="ltr" style={{ fontSize: 12.5 }} value={form.error}
              onChange={(e) => setForm({ ...form, error: e.target.value })} placeholder="TypeError: Cannot read properties of undefined" />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label>{ar ? 'الحل' : 'fix'}</label>
            <textarea className="textarea" data-test="bank-solution" rows={3} value={form.solution}
              onChange={(e) => setForm({ ...form, solution: e.target.value })} placeholder={ar ? 'إيه اللي حلّها؟' : 'what fixed it?'} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div className="field" style={{ margin: 0 }}>
              <label>{ar ? 'السياق' : 'context'}</label>
              <input className="input" value={form.context} onChange={(e) => setForm({ ...form, context: e.target.value })} placeholder={ar ? 'فين حصل' : 'where'} />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label>{ar ? 'تاجات' : 'tags'}</label>
              <input className="input" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="react, vite" />
            </div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn primary sm" onClick={add}><PlusIcon size={12} /> {ar ? 'احفظ' : 'save'}</button>
            <button className="btn sm ghost" onClick={() => setAdding(false)}>{ar ? 'إلغاء' : 'cancel'}</button>
          </div>
        </div>
      )}

      {!rows.length && !adding && <div className="empty"><WrenchIcon size={26} /><span>{ar ? 'مفيش أخطاء مسجلة' : 'No errors saved'}</span><span className="small">{ar ? 'كل خطأ تقابله سجّله مع الحل، وبعدين ابحث بدل ما تفتكر.' : 'Save each error with its fix.'}</span></div>}
      {rows.length > 0 && !shown.length && <div className="empty"><SearchIcon size={22} /><span>{ar ? 'مفيش نتائج' : 'No results'}</span></div>}

      {shown.map((e) => (
        <div key={e.id} className="card" style={{ display: 'grid', gap: 6, borderColor: e.solved ? 'rgba(52,211,153,.4)' : undefined }}>
          <div className="row" style={{ gap: 6 }}>
            <span className="mono grow" dir="ltr" style={{ fontSize: 12.5, color: '#fca5a5', wordBreak: 'break-word' }}>{errorTitle(e, 120)}</span>
            <button className="btn sm" onClick={() => copy(e.solution || '', 'sol' + e.id)}>{copied === 'sol' + e.id ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'الحل' : 'fix'}</button>
            <button className="iconbtn" title={ar ? 'حذف' : 'delete'} onClick={() => del(e.id)}><TrashIcon size={13} /></button>
          </div>
          {open === e.id ? (
            <textarea className="textarea" rows={3} value={e.solution || ''} onChange={(ev) => save(e.id, { solution: ev.target.value })}
              placeholder={ar ? 'الحل' : 'fix'} />
          ) : (
            <div className="small" style={{ whiteSpace: 'pre-wrap', opacity: .9 }} onClick={() => setOpen(e.id)}>{e.solution || (ar ? 'لسه مفيش حل — دوس تكتبه' : 'no fix yet')}</div>
          )}
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {e.context ? <span className="small muted">{e.context}</span> : null}
            {e.tags ? <span className="small muted">· {e.tags}</span> : null}
            <span className="grow" />
            <span className="small muted">{e.uses || 0} {ar ? 'استخدام' : 'uses'}</span>
            <button className="btn sm ghost" onClick={() => save(e.id, { solved: e.solved ? 0 : 1 })}>
              {e.solved ? (ar ? 'محلول ✓' : 'solved') : (ar ? 'معلّق' : 'open')}
            </button>
            <button className="btn sm ghost" onClick={() => save(e.id, { uses: (e.uses || 0) + 1 })}><RefreshIcon size={11} /> {ar ? 'استخدمت الحل' : 'used it'}</button>
            <button className="btn sm ghost" onClick={() => setOpen(open === e.id ? null : e.id)}>{open === e.id ? (ar ? 'تم' : 'done') : (ar ? 'تعديل' : 'edit')}</button>
          </div>
        </div>
      ))}
    </div>
  )
}
