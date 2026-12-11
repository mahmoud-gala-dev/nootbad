import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { fmtShort } from '../fmt.js'
import { PlusIcon, TrashIcon, RefreshIcon } from '../icons.jsx'
import { deleteRow } from '../undoBus.js'

const PRESETS = [
  { name: 'سبحان الله', target: 33 },
  { name: 'الحمد لله', target: 33 },
  { name: 'الله أكبر', target: 34 },
  { name: 'لا إله إلا الله', target: 100 },
  { name: 'أستغفر الله', target: 100 },
  { name: 'لا حول ولا قوة إلا بالله', target: 100 },
]

export default function Dhikr() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [rows, setRows] = React.useState([])
  const [activeId, setActiveId] = React.useState(null)

  const load = () => { const rows = all('SELECT * FROM dhikr ORDER BY updated_at DESC'); setRows(rows); return rows }
  React.useEffect(() => {
    const existing = all('SELECT id FROM dhikr')
    if (!existing.length) {
      for (const p of PRESETS) run('INSERT INTO dhikr (name, count, target, updated_at) VALUES (?,?,?,?)', [p.name, 0, p.target, nowISO()])
    }
    const r = load()
    if (r.length) setActiveId(r[0].id)
  }, [])

  const active = rows.find((r) => r.id === activeId) || rows[0]

  const tap = (n = 1) => {
    if (!active) return
    run('UPDATE dhikr SET count = MAX(0, count + ?), updated_at = ? WHERE id = ?', [n, nowISO(), active.id])
    const rows = load()
    const now = rows.find((r) => r.id === active.id)
    if (now && now.count === now.target && navigator.vibrate) { try { navigator.vibrate(60) } catch (e) {} }
  }

  const reset = (row) => { if (row) { run('UPDATE dhikr SET count = 0, updated_at = ? WHERE id = ?', [nowISO(), row.id]); load() } }
  const add = () => {
    const name = prompt(ar ? 'اسم الذكر' : 'Dhikr name')
    if (!name) return
    run('INSERT INTO dhikr (name, count, target, updated_at) VALUES (?,?,?,?)', [name.trim(), 0, 33, nowISO()])
    const r = load(); setActiveId(r[0].id)
  }
  const del = (row) => { if (!confirm(ar ? 'حذف الذكر؟' : 'Delete?')) return; deleteRow('dhikr', row, { refresh: load }) }

  const pct = active ? Math.min(100, Math.round(((active.count || 0) / (active.target || 33)) * 100)) : 0

  return (
    <div className="pane grow" style={{ display: 'grid', gridTemplateColumns: '1fr 260px', minHeight: 0 }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 16 }}>
        <div className="dhikr-name">{active ? active.name : (ar ? 'اختار ذكر' : 'pick a dhikr')}</div>
        <button className="dhikr-tap" onClick={() => tap(1)} onContextMenu={(e) => { e.preventDefault(); tap(-1) }}>
          <span className="dhikr-count" dir="ltr">{active ? active.count : 0}</span>
          <span className="small muted">{ar ? 'من ' : 'of '}<span dir="ltr">{active ? active.target : 33}</span></span>
          <span className="dhikr-hint">{ar ? 'اضغط للتسبيح · كليك يمين ينقص' : 'tap to count'}</span>
        </button>
        <div className="dhikr-bar"><span style={{ width: pct + '%' }} /></div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" onClick={() => reset(active)}><RefreshIcon size={14} /> {ar ? 'تصفير' : 'Reset'}</button>
          <button className="btn" onClick={() => tap(10)}>+10</button>
          <button className="btn primary" onClick={() => tap(33)}>+33</button>
        </div>
      </div>
      <div style={{ borderInlineStart: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className="pad" style={{ borderBottom: '1px solid var(--border)' }}>
          <button className="btn sm" style={{ width: '100%', justifyContent: 'center' }} onClick={add}><PlusIcon size={13} /> {ar ? 'ذكر جديد' : 'New dhikr'}</button>
        </div>
        <div className="grow scroll">
          {rows.map((r) => (
            <div key={r.id} className={'note-row' + (active && r.id === active.id ? ' active' : '')} onClick={() => setActiveId(r.id)}>
              <div className="nm">{r.name}</div>
              <div className="small muted"><span dir="ltr">{r.count}</span> / <span dir="ltr">{r.target}</span> · {fmtShort(r.updated_at)}</div>
              <button className="iconbtn" style={{ position: 'absolute', insetInlineEnd: 6, top: 8 }} onClick={(e) => { e.stopPropagation(); del(r) }}><TrashIcon size={13} /></button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
