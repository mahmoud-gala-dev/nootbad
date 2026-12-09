import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, exportDatabase, importDatabase, storageStats, idbKeys, idbDel, persistNow } from '../db.js'
import { SunIcon, MoonIcon, DownloadIcon, UploadIcon, TrashIcon, SettingsIcon, CheckIcon } from '../icons.jsx'
import { formatBytes } from '../recorder.js'

export default function Settings() {
  const { t, theme, setTheme, lang, setLang } = useApp()
  const [stats, setStats] = React.useState({ notes: 0, media: 0, links: 0, mediaBytes: 0 })
  const [msg, setMsg] = React.useState('')
  const fileRef = React.useRef(null)

  const refresh = () => setStats(storageStats())
  React.useEffect(() => { refresh() }, [])

  const exportDb = async () => {
    await persistNow()
    const bytes = exportDatabase()
    const blob = new Blob([bytes], { type: 'application/x-sqlite3' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    const d = new Date()
    a.download = 'nootbad-' + d.toISOString().slice(0, 10) + '.sqlite'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    setMsg(lang === 'ar' ? 'تم تصدير قاعدة البيانات' : 'Database exported')
    setTimeout(() => setMsg(''), 2500)
  }

  const importDb = async (file) => {
    if (!file) return
    const buf = await file.arrayBuffer()
    await importDatabase(buf)
    setMsg(lang === 'ar' ? 'تم الاستيراد، جاري إعادة التحميل…' : 'Imported, reloading…')
    setTimeout(() => window.location.reload(), 900)
  }

  const clearAll = async () => {
    if (!confirm(t('confirmClear'))) return
    run('DELETE FROM notes')
    run('DELETE FROM media')
    run('DELETE FROM links')
    const keys = await idbKeys('blobs')
    for (const k of keys) await idbDel('blobs', k)
    await persistNow()
    refresh()
    setMsg(lang === 'ar' ? 'اتمسحت كل البيانات' : 'All data erased')
    setTimeout(() => setMsg(''), 2500)
  }

  return (
    <div className="settings-wrap">
      <div>
        <h3>{t('appearance')}</h3>
        <div className="row" style={{ gap: 10 }}>
          <div className="seg">
            <button className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}><MoonIcon size={13} /> {t('dark')}</button>
            <button className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}><SunIcon size={13} /> {t('light')}</button>
          </div>
          <div className="seg">
            <button className={lang === 'ar' ? 'on' : ''} onClick={() => setLang('ar')}>العربية</button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
          </div>
        </div>
      </div>

      <div>
        <h3>{t('stats')}</h3>
        <div className="stat-grid">
          <div className="stat"><b className="mono" dir="ltr">{stats.notes}</b><span>{t('notepad')}</span></div>
          <div className="stat"><b className="mono" dir="ltr">{stats.media}</b><span>{t('recordings')} / {t('images')}</span></div>
          <div className="stat"><b className="mono" dir="ltr">{stats.links}</b><span>{t('links')}</span></div>
          <div className="stat"><b className="mono" dir="ltr">{formatBytes(stats.mediaBytes)}</b><span>{t('savedItems')}</span></div>
        </div>
      </div>

      <div>
        <h3>{t('backup')}</h3>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={exportDb}><DownloadIcon size={15} /> {t('exportDb')}</button>
          <button className="btn" onClick={() => fileRef.current && fileRef.current.click()}><UploadIcon size={15} /> {t('importDb')}</button>
          <input ref={fileRef} type="file" accept=".sqlite,.db,.sqlite3,application/x-sqlite3" hidden
            onChange={(e) => importDb(e.target.files[0])} />
          {msg && <span className="ok-msg"><CheckIcon size={13} /> {msg}</span>}
        </div>
        <p className="small muted" style={{ marginTop: 10, lineHeight: 1.8 }}>{t('storageNote')}</p>
      </div>

      <div>
        <h3>{t('savedItems')}</h3>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn danger" onClick={clearAll}><TrashIcon size={15} /> {t('clearAll')}</button>
        </div>
      </div>

      <div className="small muted" style={{ marginTop: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
        <SettingsIcon size={14} /> Nootbad v1.0 · React + SQLite (sql.js) · GitHub Pages
      </div>
    </div>
  )
}
