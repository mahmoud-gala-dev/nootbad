import React from 'react'
import { useApp } from '../ctx.jsx'
import { run, idbSet, nowISO } from '../db.js'
import Annotator from '../annotate.jsx'
import { ImageIcon, UploadIcon, CheckIcon, PenIcon } from '../icons.jsx'

export default function SnapAnnotate() {
  const { lang, openItem } = useApp()
  const ar = lang === 'ar'
  const [src, setSrc] = React.useState('')
  const [name, setName] = React.useState('')
  const [over, setOver] = React.useState(false)
  const [msg, setMsg] = React.useState('')
  const [saved, setSaved] = React.useState('')
  const fileRef = React.useRef(null)

  const take = (file) => {
    if (!file || !String(file.type || '').startsWith('image/')) { setMsg(ar ? 'الملف مش صورة' : 'not an image'); return }
    if (src) URL.revokeObjectURL(src)
    setSrc(URL.createObjectURL(file))
    setName((file.name || 'screenshot').replace(/\.[^.]+$/, ''))
    setMsg(''); setSaved('')
  }

  React.useEffect(() => {
    const onPaste = (e) => {
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'))
      if (item) { e.preventDefault(); take(item.getAsFile()) }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [src, ar])

  const download = (blob) => {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = (name || 'screenshot') + '-annotated.png'
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000)
  }

  const save = async (blob) => {
    const key = 'media-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    await idbSet('blobs', key, blob)
    run('INSERT INTO media (kind, name, note, tags, mime, blob_key, size, duration, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      ['image', (name || 'screenshot') + (ar ? ' — معلّمة' : ' — annotated'), '', 'annotated', 'image/png', key, blob.size, null, nowISO()])
    download(blob)
    setSaved(ar ? 'اتحفظت في حافظ الصور واتنزّلت كمان' : 'saved to Images and downloaded')
    setSrc('')
  }

  return (
    <div className="pane grow" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {!src && (
        <div
          className="grow"
          style={{ display: 'grid', placeItems: 'center', padding: 24 }}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]) }}
        >
          <div className="card" style={{ display: 'grid', gap: 12, justifyItems: 'center', padding: 28, maxWidth: 460, borderColor: over ? 'var(--accent)' : undefined }}>
            <span className="icon-glyph g-annotate" style={{ width: 54, height: 54, borderRadius: 16 }}><PenIcon size={24} /></span>
            <b>{ar ? 'الصق الصورة هنا' : 'Paste a screenshot'}</b>
            <div className="small muted" style={{ textAlign: 'center', lineHeight: 1.8 }}>
              {ar
                ? 'اضغط Ctrl+V بعد ما تصوّر الشاشة، أو اسحب الصورة وارميها هنا، أو اختار ملف. بعدها تحط سهم ورقم على مكان المشكلة وتطمس أي بيانات حساسة.'
                : 'Ctrl+V right after a screenshot, drop a file here, or pick one. Then mark the bug with an arrow and a number and blur anything sensitive.'}
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn primary" onClick={() => fileRef.current && fileRef.current.click()}><UploadIcon size={14} /> {ar ? 'اختار صورة' : 'Choose image'}</button>
              <button className="btn" onClick={() => openItem('images', null)}><ImageIcon size={14} /> {ar ? 'حافظ الصور' : 'Image saver'}</button>
            </div>
            {msg && <div className="small" style={{ color: '#ef4444' }}>{msg}</div>}
            {saved && <div className="small" style={{ color: 'var(--ok)' }}><CheckIcon size={12} /> {saved}</div>}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => take(e.target.files[0])} />
          </div>
        </div>
      )}
      {src && (
        <Annotator
          src={src}
          onCancel={() => { URL.revokeObjectURL(src); setSrc('') }}
          onSave={save}
        />
      )}
    </div>
  )
}
