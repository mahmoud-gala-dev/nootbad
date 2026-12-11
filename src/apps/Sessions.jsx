import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, one, run, nowISO } from '../db.js'
import { PlusIcon, TrashIcon, DownloadIcon, CopyIcon, CheckIcon, ClockIcon } from '../icons.jsx'

const KINDS = [
  { kind: 'note', key: 'sessNotes' },
  { kind: 'media', key: 'sessRecordings' },
  { kind: 'link', key: 'sessLinks' },
]

export default function Sessions() {
  const { t, lang, pending, clearPending } = useApp()
  const [list, setList] = React.useState([])
  const [activeId, setActiveId] = React.useState(null)
  const [items, setItems] = React.useState([])
  const [title, setTitle] = React.useState('')
  const [picker, setPicker] = React.useState('')
  const [copied, setCopied] = React.useState(false)

  const load = () => {
    const rows = all('SELECT * FROM sessions ORDER BY id DESC')
    setList(rows)
    return rows
  }

  const loadItems = (sid) => {
    const rows = all('SELECT * FROM session_items WHERE session_id = ? ORDER BY id', [sid])
    setItems(rows)
    return rows
  }

  React.useEffect(() => {
    const rows = load()
    if (rows.length && !activeId) setActiveId(rows[0].id)
  }, [])

  React.useEffect(() => {
    if (pending && pending.appId === 'sessions' && pending.item && pending.item.id) {
      setActiveId(pending.item.id)
      clearPending()
    }
  }, [pending, clearPending])

  React.useEffect(() => {
    if (activeId) loadItems(activeId)
  }, [activeId])

  const create = () => {
    const name = title.trim() || (lang === 'ar' ? 'جلسة ' + new Date().toLocaleDateString('ar-EG') : 'Session ' + new Date().toLocaleDateString('en-GB'))
    run('INSERT INTO sessions (title, created_at) VALUES (?, ?)', [name, nowISO()])
    setTitle('')
    const rows = load()
    if (rows.length) setActiveId(rows[0].id)
  }

  const remove = (id) => {
    run('DELETE FROM session_items WHERE id = ?', [id])
    loadItems(activeId)
  }

  const addItem = (kind, id) => {
    if (!activeId || !id) return
    const dup = items.some((i) => i.kind === kind && i.item_id === Number(id))
    if (!dup) run('INSERT INTO session_items (session_id, kind, item_id) VALUES (?, ?, ?)', [activeId, kind, Number(id)])
    loadItems(activeId)
    setPicker('')
  }

  const session = activeId ? one('SELECT * FROM sessions WHERE id = ?', [activeId]) : null

  const resolve = (it) => {
    if (it.kind === 'note') return one('SELECT * FROM notes WHERE id = ?', [it.item_id])
    if (it.kind === 'media') return one('SELECT * FROM media WHERE id = ?', [it.item_id])
    return one('SELECT * FROM links WHERE id = ?', [it.item_id])
  }

  const report = () => {
    if (!session) return ''
    const L = []
    L.push('# ' + session.title)
    L.push('')
    L.push((lang === 'ar' ? 'التاريخ: ' : 'Date: ') + new Date(session.created_at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB'))
    L.push('')
    const byKind = (k) => items.filter((i) => i.kind === k).map(resolve).filter(Boolean)
    const notes = byKind('note')
    const medias = byKind('media')
    const links = byKind('link')
    if (notes.length) {
      L.push('## ' + t('sessNotes'))
      notes.forEach((n) => { L.push('### ' + (n.title || '—')); L.push(n.body || ''); L.push('') })
    }
    if (medias.length) {
      L.push('## ' + t('sessRecordings'))
      medias.forEach((m) => {
        L.push('- **' + (m.name || m.kind) + '**' + (m.duration ? ' · ' + Math.round(m.duration) + 's' : ''))
        if (m.transcript) { L.push(''); L.push('  ' + String(m.transcript).replace(/\n/g, '\n  ')); L.push('') }
        if (m.summary) { L.push('  > ' + String(m.summary).replace(/\n/g, ' ')); L.push('') }
        if (m.ocr) { L.push('  ' + t('ocrText') + ': ' + String(m.ocr).replace(/\n/g, ' ')); L.push('') }
        if (m.note) { L.push('  ' + m.note); L.push('') }
      })
    }
    if (links.length) {
      L.push('## ' + t('sessLinks'))
      links.forEach((l) => { L.push('- [' + (l.title || l.url) + '](' + l.url + ')' + (l.note ? ' — ' + l.note : '')) })
      L.push('')
    }
    return L.join('\n')
  }

  const exportMd = () => {
    const text = report()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
    a.download = (session ? session.title : 'session').replace(/[\\/:*?"<>|]+/g, '-') + '.md'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }

  const copyReport = async () => {
    await navigator.clipboard.writeText(report())
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const pickList = () => {
    if (picker === 'note') return all('SELECT id, title FROM notes ORDER BY id DESC LIMIT 60')
    if (picker === 'media') return all('SELECT id, name, kind FROM media ORDER BY id DESC LIMIT 60')
    if (picker === 'link') return all('SELECT id, title, url FROM links ORDER BY id DESC LIMIT 60')
    return []
  }

  const label = (row) => {
    if (picker === 'note') return row.title || '#' + row.id
    if (picker === 'media') return '[' + row.kind + '] ' + (row.name || '#' + row.id)
    return row.title || row.url
  }

  return (
    <div className="pane grow" style={{ display: 'grid', gridTemplateColumns: '260px 1fr', minHeight: 0 }}>
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, borderInlineEnd: '1px solid var(--border)' }}>
        <div className="pad" style={{ borderBottom: '1px solid var(--border)', display: 'grid', gap: 6 }}>
          <button className="btn primary" style={{ justifyContent: 'center' }} onClick={create}><PlusIcon size={14} /> {t('sessNew')}</button>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder={t('sessNewPh')} onKeyDown={(e) => { if (e.key === 'Enter') create() }} />
        </div>
        <div className="grow scroll">
          {list.length === 0 && <div className="empty small">{t('sessEmpty')}</div>}
          {list.map((s) => (
            <div key={s.id} className={'note-row' + (s.id === activeId ? ' active' : '')} onClick={() => setActiveId(s.id)}>
              <div className="nm">{s.title}</div>
              <div className="small muted" dir="ltr">{new Date(s.created_at).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB')} · {all('SELECT id FROM session_items WHERE session_id = ?', [s.id]).length}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grow" style={{ display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0 }}>
        {!session && <div className="empty"><ClockIcon size={28} /><span>{t('sessPick')}</span></div>}
        {session && (
          <>
            <div className="pad row" style={{ borderBottom: '1px solid var(--border)' }}>
              <b className="grow" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{session.title}</b>
              <button className="btn sm" onClick={copyReport}>{copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />} {t('copy')}</button>
              <button className="btn sm primary" onClick={exportMd}><DownloadIcon size={14} /> {t('sessExport')}</button>
            </div>
            <div className="pad row" style={{ borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
              <select className="select" style={{ maxWidth: 170 }} value={picker} onChange={(e) => setPicker(e.target.value)}>
                <option value="">{t('sessAddWhat')}</option>
                <option value="note">{t('sessNotes')}</option>
                <option value="media">{t('sessRecordings')}</option>
                <option value="link">{t('sessLinks')}</option>
              </select>
              {picker && (
                <select className="select grow" style={{ maxWidth: 300 }} defaultValue="" onChange={(e) => addItem(picker, e.target.value)}>
                  <option value="">{t('sessChoose')}</option>
                  {pickList().map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
                </select>
              )}
              <span className="small muted grow" style={{ textAlign: 'end' }}>{t('sessHint')}</span>
            </div>
            <div className="grow scroll pad" style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
              {items.length === 0 && <div className="empty small">{t('sessNoItems')}</div>}
              {items.map((it) => {
                const row = resolve(it)
                if (!row) return null
                const isNote = it.kind === 'note'
                const isMedia = it.kind === 'media'
                return (
                  <div className="form-card" key={it.id} style={{ display: 'grid', gap: 6 }}>
                    <div className="row">
                      <b className="grow" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {isNote ? (row.title || t('untitled')) : isMedia ? '[' + row.kind + '] ' + (row.name || '#' + row.id) : (row.title || row.url)}
                      </b>
                      <span className="chip small">{isNote ? t('sessNotes') : isMedia ? t('sessRecordings') : t('sessLinks')}</span>
                      <button className="iconbtn" onClick={() => remove(it.id)}><TrashIcon size={14} /></button>
                    </div>
                    {isNote && <div className="small" style={{ whiteSpace: 'pre-wrap', maxHeight: 150, overflow: 'auto' }}>{(row.body || '').slice(0, 600)}</div>}
                    {isMedia && (
                      <div className="small muted">
                        {row.duration ? Math.round(row.duration) + 's · ' : ''}
                        {row.transcript ? row.transcript.slice(0, 200) : row.ocr ? row.ocr.slice(0, 200) : row.note ? row.note.slice(0, 200) : t('sessNoText')}
                      </div>
                    )}
                    {it.kind === 'link' && <a className="small" href={row.url} target="_blank" rel="noreferrer" dir="ltr">{row.url}</a>}
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
