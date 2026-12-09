import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, one, run, nowISO } from '../db.js'
import { fmtShort, fmtTime } from '../fmt.js'
import { PlusIcon, TrashIcon, SearchIcon, PinIcon, CheckIcon, TagIcon, NotepadIcon } from '../icons.jsx'

const parseTags = (s) => s.split(',').map((x) => x.trim()).filter(Boolean)

export default function Notepad() {
  const { t } = useApp()
  const [notes, setNotes] = React.useState([])
  const [activeId, setActiveId] = React.useState(null)
  const [draft, setDraft] = React.useState({ title: '', body: '', tags: '' })
  const [q, setQ] = React.useState('')
  const [tagFilter, setTagFilter] = React.useState('')
  const [flash, setFlash] = React.useState(false)
  const skipSave = React.useRef(true)

  const load = React.useCallback((keepId) => {
    const rows = all('SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC')
    setNotes(rows)
    if (keepId) {
      const found = rows.find((r) => r.id === keepId)
      if (found) {
        skipSave.current = true
        setActiveId(found.id)
        setDraft({ title: found.title, body: found.body, tags: found.tags })
      }
    }
    return rows
  }, [])

  React.useEffect(() => {
    const rows = load()
    if (rows.length) {
      skipSave.current = true
      setActiveId(rows[0].id)
      setDraft({ title: rows[0].title, body: rows[0].body, tags: rows[0].tags })
    }
  }, [load])

  React.useEffect(() => {
    if (!activeId) return
    if (skipSave.current) { skipSave.current = false; return }
    const timer = setTimeout(() => {
      run('UPDATE notes SET title = ?, body = ?, tags = ?, updated_at = ? WHERE id = ?',
        [draft.title, draft.body, draft.tags, nowISO(), activeId])
      setNotes(all('SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC'))
      setFlash(true)
      setTimeout(() => setFlash(false), 1100)
    }, 550)
    return () => clearTimeout(timer)
  }, [draft, activeId])

  const createNote = () => {
    const ts = nowISO()
    run('INSERT INTO notes (title, body, tags, pinned, created_at, updated_at) VALUES (?,?,?,0,?,?)', ['', '', '', ts, ts])
    const rows = all('SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC')
    load(rows[0].id)
  }

  const removeNote = (id) => {
    if (!confirm(t('confirmDelete'))) return
    run('DELETE FROM notes WHERE id = ?', [id])
    const rows = all('SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC')
    setNotes(rows)
    if (rows.length) {
      skipSave.current = true
      setActiveId(rows[0].id)
      setDraft({ title: rows[0].title, body: rows[0].body, tags: rows[0].tags })
    } else {
      setActiveId(null)
      setDraft({ title: '', body: '', tags: '' })
    }
  }

  const togglePin = () => {
    if (!activeId) return
    const cur = one('SELECT pinned FROM notes WHERE id = ?', [activeId])
    run('UPDATE notes SET pinned = ? WHERE id = ?', [cur.pinned ? 0 : 1, activeId])
    setNotes(all('SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC'))
  }

  const allTags = React.useMemo(() => {
    const set = new Set()
    notes.forEach((n) => parseTags(n.tags).forEach((x) => set.add(x)))
    return [...set]
  }, [notes])

  const filtered = notes.filter((n) => {
    const okQ = !q || (n.title + ' ' + n.body + ' ' + n.tags).toLowerCase().includes(q.toLowerCase())
    const okTag = !tagFilter || parseTags(n.tags).includes(tagFilter)
    return okQ && okTag
  })

  const words = draft.body.trim() ? draft.body.trim().split(/\s+/).length : 0
  const active = notes.find((n) => n.id === activeId)

  return (
    <>
      <div className="sidebar">
        <div className="pad" style={{ paddingBottom: 8 }}>
          <div className="row" style={{ marginBottom: 8 }}>
            <div className="grow" style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', insetInlineStart: 9, top: 9, color: 'var(--muted)' }}><SearchIcon size={15} /></span>
              <input className="input" style={{ paddingInlineStart: 30 }} placeholder={t('searchNotes')}
                value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <button className="btn primary sm" onClick={createNote} title={t('new')}><PlusIcon size={14} /></button>
          </div>
          {allTags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              <button className={'chip' + (tagFilter === '' ? '' : ' tag')} style={{ cursor: 'pointer', border: 0 }}
                onClick={() => setTagFilter('')}>{t('all')}</button>
              {allTags.slice(0, 8).map((tg) => (
                <button key={tg} className="chip tag" style={{ cursor: 'pointer', border: 0, opacity: tagFilter === tg ? 1 : 0.6 }}
                  onClick={() => setTagFilter(tagFilter === tg ? '' : tg)}>#{tg}</button>
              ))}
            </div>
          )}
        </div>
        <div className="note-list grow scroll">
          {filtered.length === 0 && <div className="empty" style={{ padding: '24px 12px' }}><NotepadIcon size={26} /><span>{t('noNotes')}</span></div>}
          {filtered.map((n) => (
            <button key={n.id} className={'note-item' + (n.id === activeId ? ' active' : '')}
              onClick={() => { skipSave.current = true; setActiveId(n.id); setDraft({ title: n.title, body: n.body, tags: n.tags }) }}>
              <span className="row" style={{ gap: 5 }}>
                {n.pinned ? <span style={{ color: 'var(--accent)' }}><PinIcon size={12} /></span> : null}
                <span className="t grow">{n.title || t('untitled')}</span>
              </span>
              <span className="p">{n.body.slice(0, 46) || '—'}</span>
              <span className="p mono" style={{ fontSize: 10.5 }}><span dir="ltr">{fmtShort(n.updated_at)}</span></span>
            </button>
          ))}
        </div>
        <div className="pad small muted" style={{ borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between' }}>
          <span>{notes.length} {t('items')}</span>
          <span>{notes.filter((n) => n.pinned).length} {t('pinned')}</span>
        </div>
      </div>

      <div className="editor">
        {activeId ? (
          <>
            <div className="editor-head">
              <input className="title-input" placeholder={t('title')} value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <button className="iconbtn" title={active && active.pinned ? t('unpin') : t('pin')}
                onClick={togglePin} style={active && active.pinned ? { color: 'var(--accent)', borderColor: 'rgba(79,140,255,.5)' } : undefined}>
                <PinIcon size={15} />
              </button>
              <button className="iconbtn" title={t('delete')} onClick={() => removeNote(activeId)}><TrashIcon size={15} /></button>
            </div>
            <div className="tagrow">
              <span className="muted" style={{ display: 'flex', alignItems: 'center' }}><TagIcon size={14} /></span>
              {parseTags(draft.tags).map((tg) => <span key={tg} className="chip tag">#{tg}</span>)}
              <input className="tag-input" placeholder={t('tags')} value={draft.tags}
                onChange={(e) => setDraft({ ...draft, tags: e.target.value })} />
            </div>
            <textarea value={draft.body} placeholder={t('body')} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
            <div className="statusbar">
              <span className="mono">{words} {t('words')}</span>
              <span className="mono">{draft.body.length} {t('chars')}</span>
              <span className="grow" />
              {flash ? <span className="ok-msg"><CheckIcon size={13} /> {t('saved')}</span>
                     : <span>{t('saved')} · <span dir="ltr">{fmtTime(active ? active.updated_at : Date.now())}</span></span>}
            </div>
          </>
        ) : (
          <div className="empty grow" style={{ alignContent: 'center' }}>
            <NotepadIcon size={34} />
            <span>{t('noNotes')}</span>
            <button className="btn primary sm" onClick={createNote}><PlusIcon size={14} /> {t('new')}</button>
          </div>
        )}
      </div>
    </>
  )
}
