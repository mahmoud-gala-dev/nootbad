import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, one, run, nowISO } from '../db.js'
import { renderMarkdown, toggleTaskLine } from '../md.js'
import { fmtShort, fmtTime } from '../fmt.js'
import { useContextMenu } from '../ctxmenu.jsx'
import { saveRevision, listRevisions, restoreRevision } from '../revisions.js'
import { PlusIcon, TrashIcon, SearchIcon, PinIcon, CheckIcon, TagIcon, NotepadIcon, CloseIcon, ClockIcon } from '../icons.jsx'
import { deleteRow } from '../undoBus.js'
import VirtualList from '../components/VirtualList.jsx'

const parseTags = (s) => s.split(',').map((x) => x.trim()).filter(Boolean)
const ORDER = 'ORDER BY pinned DESC, updated_at DESC'

export default function Notepad() {
  const { t, pending, clearPending, lang } = useApp()
  const [notes, setNotes] = React.useState([])
  const [activeId, setActiveId] = React.useState(null)
  const [draft, setDraft] = React.useState({ title: '', body: '', tags: '', folder: '', reminder_at: '' })
  const [tabs, setTabs] = React.useState([])
  const [q, setQ] = React.useState('')
  const [tagFilter, setTagFilter] = React.useState('')
  const [folderFilter, setFolderFilter] = React.useState('')
  const [preview, setPreview] = React.useState(false)
  const [histOpen, setHistOpen] = React.useState(false)
  const { open: openMenu } = useContextMenu()
  const [revs, setRevs] = React.useState([])
  const openHistory = () => { setRevs(listRevisions(activeId)); setHistOpen(true) }
  const restoreRev = (rev) => {
    restoreRevision(activeId, rev)
    setDraft({ title: rev.title, body: rev.body, tags: rev.tags, folder: rev.folder, reminder_at: draft.reminder_at })
    setHistOpen(false)
    refresh()
  }
  const [flash, setFlash] = React.useState(false)
  const skipSave = React.useRef(true)

  const refresh = React.useCallback(() => {
    const rows = all('SELECT * FROM notes ' + ORDER)
    setNotes(rows)
    return rows
  }, [])

  const select = React.useCallback((row) => {
    if (!row) return
    skipSave.current = true
    setActiveId(row.id)
    setDraft({ title: row.title, body: row.body, tags: row.tags, folder: row.folder || '', reminder_at: row.reminder_at || '' })
    setTabs((ts) => {
      const next = ts.includes(row.id) ? ts : [...ts, row.id].slice(-8)
      localStorage.setItem('nootbad.tabs', JSON.stringify(next))
      return next
    })
  }, [])

  React.useEffect(() => {
    const rows = refresh()
    let saved = []
    try { saved = JSON.parse(localStorage.getItem('nootbad.tabs') || '[]') } catch (e) {}
    const valid = saved.filter((id) => rows.some((r) => r.id === id))
    setTabs(valid)
    if (valid.length) select(rows.find((r) => r.id === valid[valid.length - 1]))
    else if (rows.length) select(rows[0])
  }, [refresh, select])

  // jump to a note chosen in unified search
  React.useEffect(() => {
    if (pending && pending.appId === 'notepad' && pending.item && pending.item.kind === 'note') {
      const row = one('SELECT * FROM notes WHERE id = ?', [pending.item.id])
      if (row) select(row)
      clearPending()
    }
  }, [pending, select, clearPending])

  React.useEffect(() => {
    if (!activeId) return
    if (skipSave.current) { skipSave.current = false; return }
    const timer = setTimeout(() => {
      run('UPDATE notes SET title = ?, body = ?, tags = ?, folder = ?, reminder_at = ?, updated_at = ? WHERE id = ?',
        [draft.title, draft.body, draft.tags, draft.folder, draft.reminder_at || '', nowISO(), activeId])
      try { saveRevision(activeId, draft) } catch (e) {}
      refresh()
      setFlash(true)
      setTimeout(() => setFlash(false), 1100)
    }, 500)
    return () => clearTimeout(timer)
  }, [draft, activeId, refresh])

  const toLocal = (iso) => {
    if (!iso) return ''
    const d = new Date(iso)
    if (isNaN(d.getTime())) return ''
    const p2 = (n) => String(n).padStart(2, '0')
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes())
  }

  const setReminder = (local) => {
    if (!activeId) return
    const iso = local ? new Date(local).toISOString() : ''
    run('UPDATE notes SET reminder_at = ?, reminder_done = 0 WHERE id = ?', [iso, activeId])
    setDraft((d) => ({ ...d, reminder_at: iso }))
    refresh()
  }

  // A checkbox in the preview edits the note itself: the bracket on that line
  // flips, and the normal autosave writes it. Nothing else in the note changes.
  const togglePreviewTask = (target) => {
    const el = target && target.closest ? target.closest('[data-task-line]') : null
    if (!el) return false
    const line = Number(el.getAttribute('data-task-line'))
    if (!Number.isInteger(line)) return false
    setDraft((d) => ({ ...d, body: toggleTaskLine(d.body, line) }))
    return true
  }
  const onPreviewClick = (e) => { togglePreviewTask(e.target) }
  const onPreviewKey = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return
    if (togglePreviewTask(e.target)) e.preventDefault()
  }

  const createNote = () => {
    const ts = nowISO()
    run('INSERT INTO notes (title, body, tags, folder, pinned, created_at, updated_at) VALUES (?,?,?,?,0,?,?)',
      ['', '', '', folderFilter === '__none' ? '' : folderFilter, ts, ts])
    const rows = refresh()
    select(rows[0])
  }

  const removeNote = (id) => {
    if (!confirm(t('confirmDelete'))) return
    const gone = (notes || []).find((n) => n.id === id)
    if (gone) deleteRow('notes', gone, { refresh: refresh })
    else run('DELETE FROM notes WHERE id = ?', [id])
    const rows = refresh()
    const nextTabs = tabs.filter((x) => x !== id)
    setTabs(nextTabs)
    localStorage.setItem('nootbad.tabs', JSON.stringify(nextTabs))
    if (rows.length) select(rows[0])
    else { setActiveId(null); setDraft({ title: '', body: '', tags: '', folder: '', reminder_at: '' }) }
  }

  const closeTab = (id) => {
    const next = tabs.filter((x) => x !== id)
    setTabs(next)
    localStorage.setItem('nootbad.tabs', JSON.stringify(next))
    if (activeId === id) {
      const row = next.length ? one('SELECT * FROM notes WHERE id = ?', [next[next.length - 1]]) : null
      if (row) select(row)
      else { setActiveId(null); setDraft({ title: '', body: '', tags: '', folder: '', reminder_at: '' }) }
    }
  }

  const togglePin = () => {
    if (!activeId) return
    const cur = one('SELECT pinned FROM notes WHERE id = ?', [activeId])
    run('UPDATE notes SET pinned = ? WHERE id = ?', [cur.pinned ? 0 : 1, activeId])
    refresh()
  }

  const tags = React.useMemo(() => {
    const set = new Set()
    notes.forEach((n) => parseTags(n.tags).forEach((x) => set.add(x)))
    return [...set]
  }, [notes])

  const folders = React.useMemo(() => {
    const set = new Set()
    notes.forEach((n) => { if (n.folder) set.add(n.folder) })
    return [...set]
  }, [notes])

  const filtered = notes.filter((n) => {
    const okQ = !q || (n.title + ' ' + n.body + ' ' + n.tags + ' ' + (n.folder || '')).toLowerCase().includes(q.toLowerCase())
    const okTag = !tagFilter || parseTags(n.tags).includes(tagFilter)
    const okFolder = !folderFilter || (folderFilter === '__none' ? !n.folder : n.folder === folderFilter)
    return okQ && okTag && okFolder
  })

  const words = draft.body.trim() ? draft.body.trim().split(/\s+/).length : 0
  const active = notes.find((n) => n.id === activeId)
  const tabRows = tabs.map((id) => notes.find((n) => n.id === id)).filter(Boolean)

  return (
    <>
      <div className="sidebar">
        <div className="pad" style={{ paddingBottom: 6 }}>
          <div className="row" style={{ marginBottom: 8 }}>
            <div className="grow" style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', insetInlineStart: 9, top: 9, color: 'var(--muted)' }}><SearchIcon size={15} /></span>
              <input className="input" style={{ paddingInlineStart: 30 }} placeholder={t('searchNotes')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <button className="btn primary sm" onClick={createNote} title={t('new')}><PlusIcon size={14} /></button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
            <button className="chip" style={{ border: 0, cursor: 'pointer', opacity: folderFilter === '' ? 1 : .6 }}
              onClick={() => setFolderFilter('')}>{lang === 'ar' ? 'كل المجلدات' : 'All folders'}</button>
            {folders.map((f) => (
              <button key={f} className="chip tag" style={{ border: 0, cursor: 'pointer', opacity: folderFilter === f ? 1 : .6 }}
                onClick={() => setFolderFilter(folderFilter === f ? '' : f)}>{f}</button>
            ))}
          </div>
          {tags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              <button className="chip" style={{ border: 0, cursor: 'pointer', opacity: tagFilter === '' ? 1 : .55 }}
                onClick={() => setTagFilter('')}>{t('all')}</button>
              {tags.slice(0, 6).map((tg) => (
                <button key={tg} className="chip tag" style={{ border: 0, cursor: 'pointer', opacity: tagFilter === tg ? 1 : .55 }}
                  onClick={() => setTagFilter(tagFilter === tg ? '' : tg)}>#{tg}</button>
              ))}
            </div>
          )}
        </div>
        {filtered.length === 0 && <div className="empty" style={{ padding: '24px 12px' }}><NotepadIcon size={26} /><span>{t('noNotes')}</span></div>}
        <VirtualList className="note-list grow scroll" items={filtered} gap={4} render={(n) => (
            <button key={n.id} className={'note-item' + (n.id === activeId ? ' active' : '')} onClick={() => select(n)}
              onContextMenu={(e) => {
                const ar = lang === 'ar'
                openMenu(e, [
                  { label: ar ? 'فتح' : 'Open', kbd: 'Enter', onClick: () => select(n) },
                  { label: ar ? 'نسخ النص' : 'Copy text', onClick: async () => { try { await navigator.clipboard.writeText(n.body || '') } catch (err) {} } },
                  { label: ar ? 'إنشاء نسخة' : 'Duplicate', onClick: () => {
                    const ts = nowISO()
                    run('INSERT INTO notes (title, body, tags, folder, pinned, created_at, updated_at) VALUES (?,?,?,?,0,?,?)',
                      [(n.title || (ar ? 'بدون عنوان' : 'Untitled')) + ' — ' + (ar ? 'نسخة' : 'copy'), n.body, n.tags, n.folder || '', ts, ts])
                    refresh()
                  } },
                  { label: n.pinned ? (ar ? 'إلغاء التثبيت' : 'Unpin') : (ar ? 'تثبيت' : 'Pin'), onClick: () => {
                    run('UPDATE notes SET pinned = ? WHERE id = ?', [n.pinned ? 0 : 1, n.id]); refresh()
                  } },
                  { sep: true },
                  { label: ar ? 'حذف' : 'Delete', danger: true, onClick: () => removeNote(n.id) },
                ])
              }}>
              <span className="row" style={{ gap: 5 }}>
                {n.pinned ? <span style={{ color: 'var(--accent)' }}><PinIcon size={12} /></span> : null}
                <span className="t grow">{n.title || t('untitled')}</span>
              </span>
              <span className="p">{n.body.slice(0, 46) || '—'}</span>
              <span className="p mono" style={{ fontSize: 10.5 }}>
                {n.folder ? n.folder + ' · ' : ''}<span dir="ltr">{fmtShort(n.updated_at)}</span>
              </span>
            </button>
        )} />
        <div className="pad small muted" style={{ borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between' }}>
          <span>{notes.length} {t('items')}</span>
          <span>{folders.length} {lang === 'ar' ? 'مجلد' : 'folders'}</span>
        </div>
      </div>

      <div className="editor">
        {activeId ? (
          <>
            <div className="tabbar">
              {tabRows.map((n) => (
                <div key={n.id} className={'tab' + (n.id === activeId ? ' on' : '')} onClick={() => select(n)}>
                  <span className="tab-title">{n.title || t('untitled')}</span>
                  <button className="tab-x" onClick={(e) => { e.stopPropagation(); closeTab(n.id) }}><CloseIcon size={10} /></button>
                </div>
              ))}
              <button className="tab-plus" onClick={createNote} title={t('new')}><PlusIcon size={12} /></button>
            </div>
            <div className="editor-head">
              <input className="title-input" placeholder={t('title')} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <button className="btn sm" onClick={openHistory} title={lang === 'ar' ? 'سجل النسخ' : 'History'}><ClockIcon size={14} /> {lang === 'ar' ? 'السجل' : 'History'}</button>
              <button className="btn sm" onClick={() => setPreview(!preview)} title="Markdown">
                {preview ? (lang === 'ar' ? 'تحرير' : 'Edit') : 'MD'}
              </button>
              <button className="iconbtn" title={active && active.pinned ? t('unpin') : t('pin')} onClick={togglePin}
                style={active && active.pinned ? { color: 'var(--accent)', borderColor: 'rgba(79,140,255,.5)' } : undefined}>
                <PinIcon size={15} />
              </button>
              <button className="iconbtn" title={t('delete')} onClick={() => removeNote(activeId)}><TrashIcon size={15} /></button>
            </div>
            <div className="tagrow">
              <input className="folder-input" list="folder-list" placeholder={lang === 'ar' ? 'مجلد' : 'Folder'}
                value={draft.folder} onChange={(e) => setDraft({ ...draft, folder: e.target.value })} />
              <datalist id="folder-list">{folders.map((f) => <option key={f} value={f} />)}</datalist>
              <span className="muted" style={{ display: 'flex', alignItems: 'center' }}><TagIcon size={14} /></span>
              {parseTags(draft.tags).map((tg) => <span key={tg} className="chip tag">#{tg}</span>)}
              <input className="tag-input" placeholder={t('tags')} value={draft.tags} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} />
              <span className="muted" style={{ display: 'flex', alignItems: 'center' }}><ClockIcon size={14} /></span>
              <input className="rem-input" type="datetime-local" dir="ltr" title={lang === 'ar' ? 'تذكير على الملاحظة' : 'Note reminder'}
                value={toLocal(draft.reminder_at)} onChange={(e) => setReminder(e.target.value)} />
            </div>
            {histOpen && (
              <div className="snap-view" style={{ position: 'absolute', inset: '56px 12px 12px 12px', zIndex: 30 }}>
                <div className="row">
                  <b className="grow">{lang === 'ar' ? 'سجل نسخ الملاحظة' : 'Note history'}</b>
                  <button className="iconbtn" onClick={() => setHistOpen(false)}><CloseIcon size={14} /></button>
                </div>
                <div className="grow" style={{ overflow: 'auto' }}>
                  {revs.length === 0 && <div className="small muted">{lang === 'ar' ? 'مفيش نسخ قديمة لسه.' : 'No revisions yet.'}</div>}
                  {revs.map((r) => (
                    <div className="mk-row" key={r.id}>
                      <span className="mk-time" style={{ minWidth: 90 }} dir="ltr">{new Date(r.saved_at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB')}</span>
                      <span className="grow" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title || (lang === 'ar' ? 'بدون عنوان' : 'untitled')} · {r.body.slice(0, 60)}</span>
                      <button className="btn sm" onClick={() => restoreRev(r)}>{lang === 'ar' ? 'استرجاع' : 'Restore'}</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {preview
              ? <div className="md-view scroll" onClick={onPreviewClick} onKeyDown={onPreviewKey} dangerouslySetInnerHTML={{ __html: renderMarkdown(draft.body) }} />
              : <textarea value={draft.body} placeholder={t('body')} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />}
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
