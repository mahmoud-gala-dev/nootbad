import React from 'react'
import { run, nowISO } from './db.js'
import { CloseIcon, CheckIcon, LinkIcon, NotepadIcon } from './icons.jsx'

const URL_RE = /(https?:\/\/[^\s]+)/i

export default function QuickCapture({ open, onClose, lang }) {
  const ar = lang === 'ar'
  const [text, setText] = React.useState('')
  const [saved, setSaved] = React.useState('')
  const ref = React.useRef(null)

  React.useEffect(() => {
    if (open) {
      setText('')
      setSaved('')
      setTimeout(() => ref.current && ref.current.focus(), 60)
    }
  }, [open])

  if (!open) return null

  const url = (text.match(URL_RE) || [])[1] || ''
  const clean = text.replace(URL_RE, '').trim()
  const title = (clean.split('\n')[0] || url || '').slice(0, 70)

  const saveNote = () => {
    const body = text.trim()
    if (!body) return
    run('INSERT INTO notes (title, body, tags, pinned, created_at, updated_at) VALUES (?,?,?,?,?,?)',
      [title || (ar ? 'التقاط سريع' : 'Quick capture'), body, ar ? 'التقاط' : 'capture', 0, nowISO(), nowISO()])
    setSaved(ar ? 'اتحفظت في المفكرة' : 'Saved to Notepad')
    setText('')
    setTimeout(onClose, 900)
  }

  const saveLink = () => {
    if (!url) return
    let host = 'web'
    try { host = new URL(url).hostname.replace(/^www\./, '') } catch (e) {}
    run('INSERT INTO links (url, platform, title, author, thumb, description, note, tags, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      [url, host, title || host, '', '', '', clean, '', nowISO()])
    setSaved(ar ? 'اتحفظ في الروابط' : 'Saved to Links')
    setText('')
    setTimeout(onClose, 900)
  }

  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose() }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); url && !clean ? saveLink() : saveNote() }
  }

  return (
    <div className="help-overlay" onClick={onClose} style={{ zIndex: 9999 }}>
      <div className="help-card" style={{ width: 560, maxWidth: '92vw' }} onClick={(e) => e.stopPropagation()} onKeyDown={onKey}>
        <div className="row" style={{ marginBottom: 10 }}>
          <b className="grow">{ar ? 'التقاط سريع' : 'Quick capture'}</b>
          <span className="small muted" dir="ltr">Ctrl + Shift + N</span>
          <button className="iconbtn" onClick={onClose}><CloseIcon size={14} /></button>
        </div>
        <textarea
          ref={ref}
          className="textarea"
          rows={6}
          dir="auto"
          placeholder={ar ? 'اكتب ملاحظة أو الصق لينك… (Ctrl+Enter للحفظ)' : 'Write a note or paste a link… (Ctrl+Enter to save)'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {url && <div className="small muted" style={{ marginTop: 6 }}><LinkIcon size={11} /> <span dir="ltr">{url}</span></div>}
        <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
          <button className="btn primary sm" onClick={saveNote} disabled={!text.trim()}><NotepadIcon size={14} /> {ar ? 'حفظ كملاحظة' : 'Save as note'}</button>
          {url && <button className="btn sm" onClick={saveLink}><LinkIcon size={14} /> {ar ? 'حفظ كرابط' : 'Save as link'}</button>}
          {saved && <span className="ok-msg"><CheckIcon size={13} /> {saved}</span>}
        </div>
      </div>
    </div>
  )
}
