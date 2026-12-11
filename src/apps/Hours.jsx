import React from 'react'
import { useApp } from '../ctx.jsx'
import { hoursBetween, fmtMinutes, hoursCsv } from '../devtools.js'
import { all, run } from '../db.js'
import { PlusIcon, TrashIcon, CopyIcon, CheckIcon, DownloadIcon } from '../icons.jsx'
import { deleteRow } from '../undoBus.js'

const LEGACY = 'nootbad.hours.entries'
const pad = (n) => String(n).padStart(2, '0')
const todayIso = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }

// Hours used to live in localStorage, where neither the backup nor the search
// could see them. Move anything left over into the database once.
function migrateLegacy() {
  try {
    const raw = localStorage.getItem(LEGACY)
    if (!raw) return 0
    const rows = JSON.parse(raw)
    let n = 0
    if (Array.isArray(rows)) {
      for (const r of rows) {
        if (!r || !r.start || !r.end) continue
        run('INSERT INTO work_hours (day,start,finish,brk,minutes,task,created_at) VALUES (?,?,?,?,?,?,?)',
          [todayIso(), String(r.start), String(r.end), Number(r.brk) || 0, Number(r.minutes) || 0, String(r.task || ''), new Date().toISOString()])
        n++
      }
    }
    localStorage.removeItem(LEGACY)
    return n
  } catch (e) { return 0 }
}

export default function Hours() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [day, setDay] = React.useState(todayIso())
  const [start, setStart] = React.useState('09:00')
  const [end, setEnd] = React.useState('17:00')
  const [brk, setBrk] = React.useState('30')
  const [task, setTask] = React.useState('')
  const [list, setList] = React.useState([])
  const [copied, setCopied] = React.useState(false)
  const [err, setErr] = React.useState('')

  const reload = React.useCallback(() => setList(all('SELECT * FROM work_hours ORDER BY day DESC, id DESC')), [])
  React.useEffect(() => { migrateLegacy(); reload() }, [reload])

  const now = hoursBetween(start, end, brk)
  const total = list.reduce((n, e) => n + (e.minutes || 0), 0)

  const add = () => {
    if (!now.ok) { setErr(now.error); return }
    setErr('')
    run('INSERT INTO work_hours (day,start,finish,brk,minutes,task,created_at) VALUES (?,?,?,?,?,?,?)',
      [day, start, end, Number(brk) || 0, now.minutes, task.trim(), new Date().toISOString()])
    setTask('')
    reload()
  }

  const del = (id) => { const row = (list || []).find((r) => r.id === id); if (row) deleteRow('work_hours', row, { refresh: reload }) }
  const clearAll = () => { run('DELETE FROM work_hours'); reload() }

  const report = () => {
    const lines = [ar ? 'ساعات الشغل' : 'Work hours']
    for (const e of list) lines.push(`- ${e.day} · ${e.task || (ar ? 'مهمة' : 'task')}: ${e.start}–${e.finish} (${fmtMinutes(e.minutes)})`)
    lines.push((ar ? 'الإجمالي: ' : 'Total: ') + fmtMinutes(total) + ' = ' + (Math.round((total / 60) * 100) / 100) + (ar ? ' ساعة' : ' h'))
    return lines.join('\n')
  }

  const copy = async () => {
    try { await navigator.clipboard.writeText(report()); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch (e) {}
  }

  const downloadCsv = () => {
    try {
      const url = URL.createObjectURL(new Blob([hoursCsv(list)], { type: 'text/csv;charset=utf-8' }))
      const a = document.createElement('a')
      a.href = url; a.download = 'work-hours.csv'; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
    } catch (e) {}
  }

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'اليوم' : 'Day'}</label>
          <input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </div>
        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'من' : 'From'}</label>
          <input className="input" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'لـ' : 'To'}</label>
          <input className="input" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'استراحة (دقيقة)' : 'Break (min)'}</label>
          <input className="input" type="number" min="0" value={brk} onChange={(e) => setBrk(e.target.value)} />
        </div>
        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'المهمة (اختياري)' : 'Task'}</label>
          <input className="input" value={task} onChange={(e) => setTask(e.target.value)} placeholder={ar ? 'مراجعة كود' : 'code review'} />
        </div>
      </div>

      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="btn primary sm" onClick={add}><PlusIcon size={13} /> {ar ? 'أضف للقائمة' : 'Add'}</button>
        <span className="small muted">
          {now.ok
            ? (ar ? 'النتيجة: ' : 'Result: ') + now.text + (now.decimal === Math.round(now.decimal) ? '' : ' · ' + now.decimal + (ar ? ' ساعة' : ' h'))
            : now.error}
        </span>
        {err && <span className="small" style={{ color: '#ef4444' }}>{err}</span>}
      </div>

      {list.length > 0 && (
        <div className="card" style={{ display: 'grid', gap: 6 }}>
          {list.map((e) => (
            <div key={e.id} className="row" style={{ gap: 8 }}>
              <span className="grow" style={{ fontSize: 13 }}>
                <span className="mono small muted" dir="ltr">{e.day}</span> · {e.task || (ar ? 'مهمة' : 'task')} · <span dir="ltr">{e.start}–{e.finish}</span> · {fmtMinutes(e.minutes)}
              </span>
              <button className="iconbtn" onClick={() => del(e.id)}><TrashIcon size={13} /></button>
            </div>
          ))}
          <div className="row" style={{ borderTop: '1px solid var(--border)', paddingTop: 6 }}>
            <b className="grow">{ar ? 'الإجمالي' : 'Total'}</b>
            <b>{fmtMinutes(total)}</b>
            <span className="small muted" dir="ltr">{Math.round((total / 60) * 100) / 100} h</span>
          </div>
        </div>
      )}

      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn sm" onClick={copy} disabled={!list.length}>{copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ التقرير' : 'copy report'}</button>
        <button className="btn sm" onClick={downloadCsv} disabled={!list.length}><DownloadIcon size={12} /> CSV</button>
        <button className="btn sm ghost" onClick={clearAll} disabled={!list.length}><TrashIcon size={12} /> {ar ? 'امسح الكل' : 'clear'}</button>
      </div>
      <div className="small muted">{ar ? 'الساعات بقت متخزنة في قاعدة البيانات، فبتدخل في النسخة الاحتياطية وفي البحث الشامل.' : 'Hours now live in the database, so backups and search include them.'}</div>
    </div>
  )
}
