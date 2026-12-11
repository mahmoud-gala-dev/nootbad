import React from 'react'
import { useApp } from '../ctx.jsx'
import { buildBugReport, envFacts, numberedSteps } from '../bugreport.js'
import { run } from '../db.js'
import { CopyIcon, CheckIcon, TrashIcon, ImageIcon, DownloadIcon, PenIcon } from '../icons.jsx'

const VERSION = '1.9'

function download(name, text, type = 'text/plain;charset=utf-8') {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }))
    const a = document.createElement('a')
    a.href = url; a.download = name; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  } catch (e) {}
}

export default function BugReport() {
  const { lang, theme, openItem } = useApp()
  const ar = lang === 'ar'
  const [title, setTitle] = React.useState('')
  const [steps, setSteps] = React.useState('')
  const [expected, setExpected] = React.useState('')
  const [actual, setActual] = React.useState('')
  const [sev, setSev] = React.useState('med')
  const [shot, setShot] = React.useState(null)
  const [copied, setCopied] = React.useState(false)
  const [saved, setSaved] = React.useState(false)

  const env = envFacts({
    ua: navigator.userAgent,
    w: window.innerWidth, h: window.innerHeight,
    lang, tz: (Intl.DateTimeFormat().resolvedOptions().timeZone || ''), theme, version: 'v' + VERSION,
  })
  const shots = shot ? [shot.name] : []
  const report = buildBugReport({ title, steps, expected, actual, severity: sev, env, shots, lang })

  const copy = async () => {
    try { await navigator.clipboard.writeText(report); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch (e) {}
  }

  const saveToNotes = () => {
    const now = new Date().toISOString()
    run('INSERT INTO notes (title, body, tags, pinned, created_at, updated_at) VALUES (?,?,?,?,?,?)',
      [(ar ? 'بلاغ: ' : 'Bug: ') + (title.trim() || (ar ? 'من غير عنوان' : 'untitled')), report, 'bug', 0, now, now])
    setSaved(true); setTimeout(() => setSaved(false), 1800)
  }

  const pickImage = (file) => {
    if (!file) return
    const r = new FileReader()
    r.onload = () => setShot({ name: file.name || 'screenshot.png', url: r.result })
    r.readAsDataURL(file)
  }

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
      <div className="field" style={{ margin: 0 }}>
        <label>{ar ? 'عنوان البلاغ' : 'Title'}</label>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder={ar ? 'مثال: زرار الحفظ مش بيشتغل في المفكرة' : 'e.g. Save button does nothing'} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'خطوات إعادة المشكلة (سطر لكل خطوة)' : 'Steps (one per line)'}</label>
          <textarea className="textarea" rows={5} value={steps} onChange={(e) => setSteps(e.target.value)}
            placeholder={ar ? 'افتح المفكرة\nاكتب ملاحظة\nدوس حفظ' : 'open notepad\nwrite a note\npress save'} />
        </div>
        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'الشدة' : 'Severity'}</label>
          <select className="input" value={sev} onChange={(e) => setSev(e.target.value)}>
            <option value="low">{ar ? 'بسيطة' : 'minor'}</option>
            <option value="med">{ar ? 'متوسطة' : 'normal'}</option>
            <option value="high">{ar ? 'مانعة للشغل' : 'blocker'}</option>
          </select>
          <div className="small muted" style={{ marginTop: 6, lineHeight: 1.7 }}>
            {ar ? 'البيئة بتتسجل لوحدها: ' : 'Environment is filled in: '}
            <span dir="ltr">{env.browser}</span> · <span dir="ltr">{env.size}</span> · {env.tz}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'المتوقع' : 'Expected'}</label>
          <textarea className="textarea" rows={3} value={expected} onChange={(e) => setExpected(e.target.value)} />
        </div>
        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'اللي حصل' : 'Actual'}</label>
          <textarea className="textarea" rows={3} value={actual} onChange={(e) => setActual(e.target.value)} />
        </div>
      </div>

      <div className="card" style={{ display: 'grid', gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <span className="icon-glyph g-image" style={{ width: 26, height: 26, borderRadius: 8 }}><ImageIcon size={14} /></span>
          <b className="grow">{ar ? 'صورة الشاشة' : 'Screenshot'}</b>
          <button className="btn sm" onClick={() => openItem('annotate', null)}><PenIcon size={12} /> {ar ? 'افتح المعلّم' : 'annotate'}</button>
          {shot && <button className="btn sm ghost" onClick={() => setShot(null)}><TrashIcon size={12} /></button>}
        </div>
        <div className="small muted">{ar ? 'الصق الصورة هنا (Ctrl+V) أو اسحبها، أو علّمها في "معلّم السكرين شوت" الأول.' : 'Paste (Ctrl+V) or drop an image here.'}</div>
        <div tabIndex={0} onPaste={(e) => { const f = e.clipboardData && e.clipboardData.files && e.clipboardData.files[0]; if (f) pickImage(f) }}
          onDrop={(e) => { e.preventDefault(); pickImage(e.dataTransfer.files && e.dataTransfer.files[0]) }}
          onDragOver={(e) => e.preventDefault()}
          style={{ border: '1px dashed var(--border-strong)', borderRadius: 10, padding: 10, minHeight: 70, display: 'grid', placeItems: 'center' }}>
          {shot
            ? <img src={shot.url} alt={shot.name} style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 8 }} />
            : <span className="small muted">{ar ? 'مفيش صورة' : 'no image'}</span>}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <label className="btn sm" style={{ cursor: 'pointer' }}>
            {ar ? 'اختار صورة' : 'pick image'}
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pickImage(e.target.files && e.target.files[0])} />
          </label>
          {shot && <button className="btn sm ghost" onClick={() => {
            try {
              const a = document.createElement('a'); a.href = shot.url; a.download = shot.name; a.click()
            } catch (e) {}
          }}><DownloadIcon size={12} /> {ar ? 'نزّل الصورة' : 'download'}</button>}
        </div>
      </div>

      <div className="card" style={{ display: 'grid', gap: 8 }}>
        <b>{ar ? 'البلاغ جاهز' : 'Your report'}</b>
        <textarea className="textarea mono" dir={ar ? 'rtl' : 'ltr'} rows={12} readOnly value={report} aria-label={ar ? 'البلاغ جاهز' : 'ready report'} style={{ fontSize: 12 }} />
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button className="btn primary sm" onClick={copy}>{copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ البلاغ' : 'copy report'}</button>
          <button className="btn sm" onClick={() => download('bug-report.md', report)}><DownloadIcon size={12} /> .md</button>
          <button className="btn sm ghost" onClick={saveToNotes}>{saved ? <CheckIcon size={12} /> : null} {saved ? (ar ? 'اتحفظ' : 'saved') : (ar ? 'احفظ في المفكرة' : 'save to notes')}</button>
          <span className="small muted">{numberedSteps(steps).length} {ar ? 'خطوة' : 'steps'}</span>
        </div>
      </div>
    </div>
  )
}
