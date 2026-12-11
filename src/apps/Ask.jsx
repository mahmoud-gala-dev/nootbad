import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { parseTags, filterCards, folderNames, copyAllText, cardTitle, counts } from '../ask.js'
import { PlusIcon, TrashIcon, CopyIcon, CheckIcon, PinIcon, SearchIcon, DownloadIcon, RefreshIcon, ArrowUpIcon, TagIcon, NotepadIcon, SparkIcon } from '../icons.jsx'
import { initialCount, nextCount, nearBottom, hasMore } from '../incremental.js'
import AskPanel, { EXAMPLE_BRIEF } from './AskPanel.jsx'

const VIEWS = [
  ['all', 'الكل'],
  ['pinned', 'مثبتة'],
  ['archived', 'المؤرشف'],
]

export default function Ask() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [cards, setCards] = React.useState([])
  const [folders, setFolders] = React.useState([])
  const [q, setQ] = React.useState('')
  const [view, setView] = React.useState('all')
  const [folder, setFolder] = React.useState('')
  const [editing, setEditing] = React.useState(null)
  const [folderDraft, setFolderDraft] = React.useState('')
  const [copied, setCopied] = React.useState('')
  const [lastDeleted, setLastDeleted] = React.useState(null)
  // big card lists grow in chunks instead of drawing every card at once
  const [limit, setLimit] = React.useState(40)
  // project assistant: a question box with a ready example, so it can be tried
  // without writing anything first
  const [assistQ, setAssistQ] = React.useState('')
  const [assistDemo, setAssistDemo] = React.useState(false)
  const [assistOn, setAssistOn] = React.useState(false)
  const timers = React.useRef({})

  const load = React.useCallback(() => {
    setCards(all('SELECT * FROM ask_cards ORDER BY id DESC'))
    setFolders(all('SELECT * FROM ask_folders ORDER BY name'))
  }, [])
  React.useEffect(() => { load() }, [load])

  const save = (card) => {
    const now = nowISO()
    run('UPDATE ask_cards SET title = ?, body = ?, tags = ?, folder = ?, pinned = ?, archived = ?, dir = ?, updated_at = ? WHERE id = ?',
      [card.title || '', card.body || '', card.tags || '', card.folder || '', card.pinned ? 1 : 0, card.archived ? 1 : 0, card.dir || '', now, card.id])
  }

  // typing stays instant; the database write waits until the fingers stop
  const patch = (id, changes) => {
    setCards((list) => list.map((c) => (c.id === id ? { ...c, ...changes } : c)))
    clearTimeout(timers.current[id])
    timers.current[id] = setTimeout(() => {
      const next = { ...(cardsRef.current.find((c) => c.id === id) || {}), ...changes }
      if (next.id) save(next)
    }, 400)
  }
  const cardsRef = React.useRef(cards)
  cardsRef.current = cards

  const addCard = () => {
    const now = nowISO()
    run('INSERT INTO ask_cards (title, body, tags, folder, pinned, archived, dir, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      ['', '', '', folder || '', 0, 0, '', now, now])
    const rows = all('SELECT * FROM ask_cards ORDER BY id DESC')
    setCards(rows)
    if (rows[0]) setEditing(rows[0].id)
  }

  const duplicate = (card) => {
    const now = nowISO()
    run('INSERT INTO ask_cards (title, body, tags, folder, pinned, archived, dir, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      [(card.title || '') + (ar ? ' — نسخة' : ' copy'), card.body || '', card.tags || '', card.folder || '', 0, card.archived ? 1 : 0, card.dir || '', now, now])
    load()
  }

  const remove = (card) => {
    run('DELETE FROM ask_cards WHERE id = ?', [card.id])
    setLastDeleted(card)
    load()
  }

  const undoDelete = () => {
    if (!lastDeleted) return
    const c = lastDeleted
    run('INSERT INTO ask_cards (id, title, body, tags, folder, pinned, archived, dir, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [c.id, c.title || '', c.body || '', c.tags || '', c.folder || '', c.pinned || 0, c.archived || 0, c.dir || '', c.created_at, c.updated_at])
    setLastDeleted(null)
    load()
  }

  const copy = async (card) => {
    try {
      await navigator.clipboard.writeText(String(card.body || ''))
      setCopied(String(card.id)); setTimeout(() => setCopied(''), 1400)
      run('UPDATE ask_cards SET updated_at = ? WHERE id = ?', [nowISO(), card.id])
    } catch (e) {}
  }

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(copyAllText(shown))
      setCopied('all'); setTimeout(() => setCopied(''), 1400)
    } catch (e) {}
  }

  const exportJson = () => {
    try {
      const data = JSON.stringify({ cards, folders }, null, 2)
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url; a.download = 'ask-cards.json'; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
    } catch (e) {}
  }

  const addFolder = () => {
    const name = folderDraft.trim()
    if (!name) return
    const exists = folders.some((f) => f.name === name)
    if (!exists) run('INSERT INTO ask_folders (name, note, created_at) VALUES (?,?,?)', [name, '', nowISO()])
    setFolderDraft('')
    load()
  }

  const shown = React.useMemo(() => filterCards(cards, { query: q, view, folder }), [cards, q, view, folder])
  React.useEffect(() => { setLimit(initialCount(shown.length)) }, [q, view, folder, shown.length])
  const c = counts(cards)
  const folderList = folderNames(cards, folders)

  return (
    <div className="pane grow" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div className="pad" style={{ borderBottom: '1px solid var(--border)', display: 'grid', gap: 8 }}>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
            <span style={{ position: 'absolute', insetInlineStart: 10, top: 10, color: 'var(--muted)' }}><SearchIcon size={15} /></span>
            <input className="input" data-test="ask-search" style={{ paddingInlineStart: 30 }} value={q} onChange={(e) => setQ(e.target.value)}
              placeholder={ar ? 'ابحث في النصوص والتاغات' : 'search text and tags'} />
          </div>
          <button className="btn primary sm" onClick={addCard}><PlusIcon size={13} /> {ar ? 'بطاقة جديدة' : 'new card'}</button>
          <button className="btn sm" onClick={copyAll} disabled={!shown.length}>{copied === 'all' ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ الكل' : 'copy all'}</button>
          <button className="btn sm ghost" onClick={exportJson} disabled={!cards.length}><DownloadIcon size={12} /> JSON</button>
        </div>
        <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
          {VIEWS.map(([k, label]) => (
            <button key={k} className={'chip' + (view === k ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', opacity: view === k ? 1 : .65 }}
              onClick={() => setView(k)}>{ar ? label : k} ({c[k]})</button>
          ))}
          <span style={{ width: 1, height: 18, background: 'var(--border)', margin: '0 4px' }} />
          <button className={'chip' + (folder ? ' tag' : '')} style={{ border: 0, cursor: 'pointer' }} onClick={() => setFolder('')}>{ar ? 'كل المجلدات' : 'all folders'}</button>
          {folderList.map((f) => (
            <button key={f} className={'chip' + (folder === f ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', opacity: folder === f ? 1 : .7 }}
              onClick={() => setFolder(f)}>{f}</button>
          ))}
          <span className="row" style={{ gap: 4 }}>
            <input className="input" style={{ width: 110, padding: '3px 8px', fontSize: 12 }} value={folderDraft}
              onChange={(e) => setFolderDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addFolder() }}
              placeholder={ar ? 'مجلد جديد' : 'new folder'} />
            <button className="btn sm ghost" onClick={addFolder}><PlusIcon size={12} /></button>
          </span>
        </div>
      </div>

      {lastDeleted && (
        <div className="row small" style={{ padding: '6px 12px', background: 'rgba(245,158,11,.12)', borderBottom: '1px solid var(--border)' }}>
          <span className="grow">{ar ? 'اتحذفت البطاقة' : 'card deleted'}</span>
          <button className="btn sm" onClick={undoDelete}>{ar ? 'تراجع' : 'undo'}</button>
          <button className="btn sm ghost" onClick={() => setLastDeleted(null)}>×</button>
        </div>
      )}

      <div className="grow scroll pad" style={{ display: 'grid', gap: 10, alignContent: 'start' }}
        onScroll={(e) => { if (nearBottom(e.currentTarget) && hasMore(limit, shown.length)) setLimit((n) => nextCount(n, shown.length)) }}>
        {!cards.length && (
          <div className="empty">
            <NotepadIcon size={28} />
            <span>{ar ? 'مفيش بطاقات لسه' : 'No cards yet'}</span>
            <span className="small">{ar ? 'اضغط "بطاقة جديدة" واكتب أول نص أو برومبت.' : 'Press "new card" and write your first text.'}</span>
          </div>
        )}
        {cards.length > 0 && !shown.length && <div className="empty"><SearchIcon size={24} /><span>{ar ? 'مفيش نتائج' : 'No results'}</span></div>}
        {shown.slice(0, limit).map((card) => {
          const open = editing === card.id
          return (
            <div key={card.id} className="card ask-card" data-test="ask-card" data-id={card.id} style={{ display: 'grid', gap: 8, borderColor: card.pinned ? 'rgba(245,158,11,.55)' : undefined }}>
              <div className="row" style={{ gap: 6 }}>
                <input className="input grow" data-test="ask-title" style={{ border: 0, background: 'transparent', fontWeight: 600, paddingInlineStart: 0 }}
                  value={card.title || ''} placeholder={ar ? 'عنوان (اختياري)' : 'title'}
                  onChange={(e) => patch(card.id, { title: e.target.value })} />
                {card.pinned ? <span className="small" style={{ color: '#f59e0b' }}><PinIcon size={12} /></span> : null}
                <button className="iconbtn" title={ar ? 'تثبيت' : 'pin'} onClick={() => { run('UPDATE ask_cards SET pinned = ? WHERE id = ?', [card.pinned ? 0 : 1, card.id]); load() }}>
                  <PinIcon size={13} />
                </button>
                <button className="iconbtn" title={ar ? 'نسخ' : 'copy'} onClick={() => copy(card)}>{copied === String(card.id) ? <CheckIcon size={13} /> : <CopyIcon size={13} />}</button>
                <button className="iconbtn" title={ar ? 'تكرار' : 'duplicate'} onClick={() => duplicate(card)}><CopyIcon size={13} /></button>
                <button className="iconbtn" title={card.archived ? (ar ? 'استعادة' : 'restore') : (ar ? 'أرشفة' : 'archive')}
                  onClick={() => { run('UPDATE ask_cards SET archived = ?, updated_at = ? WHERE id = ?', [card.archived ? 0 : 1, nowISO(), card.id]); load() }}>
                  <ArrowUpIcon size={13} />
                </button>
                <button className="iconbtn" title={ar ? 'حذف' : 'delete'} onClick={() => remove(card)}><TrashIcon size={13} /></button>
              </div>

              <textarea className="textarea" data-test="ask-body" rows={open ? 8 : 3} dir={card.dir || (ar ? 'rtl' : 'ltr')}
                style={{ fontSize: 13.5, resize: 'vertical' }} value={card.body || ''}
                placeholder={ar ? 'اكتب هنا البرومبت أو النص' : 'write the text'}
                onFocus={() => setEditing(card.id)}
                onChange={(e) => patch(card.id, { body: e.target.value })} />

              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <input className="input" data-test="ask-tags" style={{ width: 150, padding: '3px 8px', fontSize: 12 }} value={card.tags || ''}
                  onChange={(e) => patch(card.id, { tags: e.target.value })} placeholder={ar ? 'تاغات (فاصلة بينهم)' : 'tags, comma'} />
                <input className="input" data-test="ask-folder" style={{ width: 130, padding: '3px 8px', fontSize: 12 }} value={card.folder || ''} list="ask-folders"
                  onChange={(e) => patch(card.id, { folder: e.target.value })} placeholder={ar ? 'مجلد' : 'folder'} />
                <button className="btn sm ghost" onClick={() => patch(card.id, { dir: card.dir === 'ltr' ? 'rtl' : 'ltr' })}>
                  {card.dir === 'ltr' ? 'LTR' : 'RTL'}
                </button>
                <span className="grow" />
                {parseTags(card.tags).map((t) => (
                  <span key={t} className="chip tag" style={{ cursor: 'pointer' }} onClick={() => setQ(t)}><TagIcon size={10} /> {t}</span>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <div className="pad" style={{ borderTop: '1px solid var(--border)', display: 'grid', gap: 6 }} data-test="assistant-bar">
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <b className="grow small">{ar ? 'مساعد المشروع' : 'Project assistant'}</b>
          <button className="chip" data-test="assistant-example" style={{ border: 0, cursor: 'pointer' }}
            onClick={() => { setAssistQ(ar ? 'إيه أهم حاجة أركز عليها في المشروع ده؟ وإيه المخاطر؟' : 'What matters most in this project, and what are the risks?'); setAssistDemo(true); setAssistOn(true) }}>
            <SparkIcon size={11} /> {ar ? 'مثال للتجربة' : 'try an example'}
          </button>
        </div>
        <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
          <input className="input grow" data-test="assistant-input" value={assistQ}
            onChange={(e) => { setAssistQ(e.target.value); setAssistDemo(false) }}
            placeholder={ar ? 'اسأل عن المشروع… أو دوس «مثال للتجربة»' : 'ask about the project…'} />
          <button className="btn primary sm" data-test="assistant-ask" disabled={!assistQ.trim()} onClick={() => setAssistOn(true)}>
            <SparkIcon size={12} /> {ar ? 'اسأل' : 'ask'}
          </button>
        </div>
        {assistOn && assistQ.trim() && <AskPanel question={assistQ} demo={assistDemo} />}
      </div>
    </div>
  )
}
