import React from 'react'
import { useApp } from '../ctx.jsx'
import { hoursBetween, fmtMinutes } from '../devtools.js'
import { PlusIcon, TrashIcon, CopyIcon, CheckIcon } from '../icons.jsx'

const KEY = 'nootbad.hours.entries'

export default function Hours() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [start, setStart] = React.useState('09:00')
  const [end, setEnd] = React.useState('17:00')
  const [brk, setBrk] = React.useState('30')
  const [task, setTask] = React.useState('')
  const [list, setList] = React.useState(() => {
    try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : [] } catch (e) { return [] }
  })
  const [copied, setCopied] = React.useState(false)
  const [err, setErr] = React.useState('')

  React.useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(list)) } catch (e) {} }, [list])

  const now = hoursBetween(start, end, brk)
  const total = list.reduce((n, e) => n + (e.minutes || 0), 0)

  const add = () => {
    if (!now.ok) { setErr(now.error); return }
    setErr('')
    setList([...list, { id: Date.now(), start, end, brk: Number(brk) || 0, minutes: now.minutes, task: task.trim() }])
    setTask('')
  }

  const report = () => {
    const lines = [ar ? 'ساعات الشغل' : 'Work hours']
    for (const e of list) lines.push(`- ${e.task || (ar ? 'مهمة' : 'task')}: ${e.start}–${e.end} (${fmtMinutes(e.minutes)})`)
    lines.push((ar ? 'الإجمالي: ' : 'Total: ') + fmtMinutes(total) + ' = ' + (Math.round((total / 60) * 100) / 100) + (ar ? ' ساعة' : ' h'))
    return lines.join('\n')
  }

  const copy = async () => {
    try { await navigator.clipboard.writeText(report()); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch (e) {}
  }

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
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
                {e.task || (ar ? 'مهمة' : 'task')} · <span dir="ltr">{e.start}–{e.end}</span> · {fmtMinutes(e.minutes)}
              </span>
              <button className="iconbtn" onClick={() => setList(list.filter((x) => x.id !== e.id))}><TrashIcon size={13} /></button>
            </div>
          ))}
          <div className="row" style={{ borderTop: '1px solid var(--border)', paddingTop: 6 }}>
            <b className="grow">{ar ? 'الإجمالي' : 'Total'}</b>
            <b>{fmtMinutes(total)}</b>
            <span className="small muted" dir="ltr">{Math.round((total / 60) * 100) / 100} h</span>
          </div>
        </div>
      )}

      <div className="row" style={{ gap: 6 }}>
        <button className="btn sm" onClick={copy} disabled={!list.length}>{copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ تقرير اليوم' : 'copy report'}</button>
        <button className="btn sm ghost" onClick={() => setList([])} disabled={!list.length}><TrashIcon size={12} /> {ar ? 'امسح الكل' : 'clear'}</button>
      </div>
    </div>
  )
}
