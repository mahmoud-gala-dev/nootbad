import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { filterIdeas, ideaCounts, ideasToMarkdown, ideasToCsv, ideasToTrellisBackup } from '../miniapps.js'
import { PlusIcon, TrashIcon, CopyIcon, CheckIcon, DownloadIcon, SearchIcon, SparkIcon } from '../icons.jsx'
import { deleteRow } from '../undoBus.js'

const STATUS = [['new', 'جديد'], ['done', 'منجز'], ['later', 'مؤجل']]
const NEXT = { new: 'done', done: 'later', later: 'new' }

const download = (name, text, type = 'application/json') => {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }))
    const a = document.createElement('a')
    a.href = name && url ? url : url
    a.download = name; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  } catch (e) {}
}

export default function Ideas() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [rows, setRows] = React.useState([])
  const [text, setText] = React.useState('')
  const [kind, setKind] = React.useState('idea')
  const [status, setStatus] = React.useState('all')
  const [q, setQ] = React.useState('')
  const [note, setNote] = React.useState('')

  const load = React.useCallback(() => setRows(all('SELECT * FROM ideas ORDER BY created_at DESC')), [])
  React.useEffect(() => { load() }, [load])

  const add = () => {
    const t = text.trim()
    if (!t) return
    run('INSERT INTO ideas (text, kind, status, tags, created_at) VALUES (?,?,?,?,?)', [t, kind, 'new', '', nowISO()])
    setText(''); setNote(ar ? 'اتضافت' : 'added'); setTimeout(() => setNote(''), 1200)
    load()
  }
  const cycle = (row) => { run('UPDATE ideas SET status = ? WHERE id = ?', [NEXT[row.status] || 'new', row.id]); load() }
  const del = (id) => { const row = rows.find((r) => r.id === id); if (row) deleteRow('ideas', row, { refresh: load }) }

  const shown = filterIdeas(rows, { query: q, status })
  const c = ideaCounts(rows)

  const copyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(ideasToMarkdown(shown))
      setNote(ar ? 'اتنسخت كقائمة' : 'copied'); setTimeout(() => setNote(''), 1400)
    } catch (e) {}
  }

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
      <div className="row" style={{ gap: 6 }}>
        <input className="input grow" data-test="idea-input" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') add() }}
          placeholder={ar ? 'أي فكرة أو مهمة جت في دماغك — اكتبها بسرعة' : 'capture an idea or task'} />
        <div className="seg">
          {[['idea', ar ? 'فكرة' : 'idea'], ['task', ar ? 'مهمة' : 'task']].map(([k, l]) => (
            <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>
          ))}
        </div>
        <button className="btn primary sm" data-test="idea-add" onClick={add}><PlusIcon size={13} /> {ar ? 'التقط' : 'add'}</button>
      </div>

      <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
        <button className={'chip' + (status === 'all' ? '' : ' tag')} style={{ border: 0, cursor: 'pointer' }} onClick={() => setStatus('all')}>{ar ? 'الكل' : 'all'} ({c.all})</button>
        {STATUS.map(([k, l]) => (
          <button key={k} className={'chip' + (status === k ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', opacity: status === k ? 1 : .7 }}
            onClick={() => setStatus(k)}>{ar ? l : k} ({c[k]})</button>
        ))}
        <span className="row" style={{ position: 'relative', marginInlineStart: 'auto' }}>
          <input className="input" style={{ width: 150, padding: '3px 8px', fontSize: 12 }} value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={ar ? 'بحث' : 'search'} />
        </span>
      </div>

      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn sm" onClick={copyMarkdown} disabled={!shown.length}><CopyIcon size={12} /> {ar ? 'انسخ كقائمة' : 'copy as list'}</button>
        <button className="btn sm" onClick={() => download('ideas.csv', ideasToCsv(shown), 'text/csv;charset=utf-8')} disabled={!shown.length}>
          <DownloadIcon size={12} /> CSV {ar ? 'للداشبورد' : 'for dashboard'}
        </button>
        <button className="btn sm" onClick={() => download('trellis-ideas.json', JSON.stringify(ideasToTrellisBackup(shown), null, 2))} disabled={!shown.length}>
          <DownloadIcon size={12} /> Task Trellis JSON
        </button>
        {note && <span className="small" style={{ color: 'var(--ok)' }}><CheckIcon size={12} /> {note}</span>}
        <span className="grow" />
        <span className="small muted">{ar ? 'التصدير بياخد المفلتر اللي قدامك' : 'export uses the filtered list'}</span>
      </div>

      {!rows.length && <div className="empty"><SparkIcon size={26} /><span>{ar ? 'الصندوق فاضي' : 'Empty inbox'}</span><span className="small">{ar ? 'أي حاجة تيجي في بالك وانت شغال، التقطها هنا في ثانية.' : 'Capture anything in a second.'}</span></div>}

      {shown.map((i) => (
        <div key={i.id} className="card" style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <button className="iconbtn" title={ar ? 'غيّر الحالة' : 'status'} onClick={() => cycle(i)}>
            {i.status === 'done' ? <CheckIcon size={13} /> : <span style={{ width: 13, height: 13, border: '1px solid var(--border-strong)', borderRadius: 4, display: 'inline-block' }} />}
          </button>
          <div className="grow" style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, textDecoration: i.status === 'done' ? 'line-through' : 'none', opacity: i.status === 'done' ? .6 : 1 }}>{i.text}</div>
            <div className="small muted" style={{ marginTop: 2 }}>
              {i.kind === 'task' ? (ar ? 'مهمة' : 'task') : (ar ? 'فكرة' : 'idea')} · {i.status === 'new' ? (ar ? 'جديد' : 'new') : i.status === 'done' ? (ar ? 'منجز' : 'done') : (ar ? 'مؤجل' : 'later')}
            </div>
          </div>
          <button className="iconbtn" title={ar ? 'احذف' : 'delete'} aria-label={ar ? 'احذف الفكرة' : 'delete idea'} onClick={() => del(i.id)}><TrashIcon size={13} /></button>
        </div>
      ))}
    </div>
  )
}
