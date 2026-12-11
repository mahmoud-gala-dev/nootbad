import React from 'react'
import { useApp } from '../ctx.jsx'
import { run, storageStats, idbKeys, idbDel, persistNow, dbVersion } from '../db.js'
import { makeSnapshot, listSnapshots, restoreSnapshot, downloadSnapshot, lastBackup, canUseFolder, pickBackupFolder, backupFolderName, forgetBackupFolder, exportBackup, importBackupBuffer } from '../backup.js'
import { hasPassword, setPassword, clearPassword } from '../lock.js'
import { SunIcon, MoonIcon, DownloadIcon, UploadIcon, TrashIcon, SettingsIcon, CheckIcon, BackupIcon, LockGlyph } from '../icons.jsx'
import { formatBytes } from '../recorder.js'
import { fmtShort } from '../fmt.js'
import SyncPanel from './SyncPanel.jsx'

// Installing the app is what makes it open like a program and work offline;
// the browser only offers the prompt once, so the card explains the fallback.
function InstallCard({ lang }) {
  const ar = lang === 'ar'
  const [can, setCan] = React.useState(false)
  const [installed, setInstalled] = React.useState(false)
  React.useEffect(() => {
    setCan(!!window.__nootPrompt)
    const onPrompt = () => setCan(true)
    const onInstalled = () => { setInstalled(true); setCan(false) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    const standalone = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches
    setInstalled(standalone)
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled) }
  }, [])
  const install = async () => {
    const prompt = window.__nootPrompt
    if (!prompt) return
    try { prompt.prompt(); await prompt.userChoice; window.__nootPrompt = null; setCan(false) } catch (e) {}
  }
  return (
    <div>
      <h3>{ar ? 'تثبيت التطبيق' : 'Install the app'}</h3>
      {installed ? (
        <span className="chip" data-test="pwa-installed">{ar ? 'التطبيق مثبّت وبيفتح أوفلاين' : 'Installed, opens offline'}</span>
      ) : (
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn primary" data-test="pwa-install" onClick={install} disabled={!can}>
            {ar ? 'ثبّت نوتباد على الجهاز' : 'Install Nootbad'}
          </button>
          <span className="small muted">
            {can
              ? (ar ? 'هيتثبت كبرنامج ويشتغل من غير إنترنت.' : 'Installs as an app and works offline.')
              : (ar ? 'من قائمة المتصفح: تثبيت / إضافة إلى الشاشة الرئيسية.' : 'Use the browser menu: Install app / Add to home screen.')}
          </span>
        </div>
      )}
    </div>
  )
}

export default function Settings() {
  const { t, theme, setTheme, lang, setLang } = useApp()
  const [stats, setStats] = React.useState({ notes: 0, media: 0, links: 0, mediaBytes: 0 })
  const [snaps, setSnaps] = React.useState([])
  const [folder, setFolder] = React.useState('')
  const [last, setLast] = React.useState(null)
  const [msg, setMsg] = React.useState('')
  const [pwSet, setPwSet] = React.useState(false)
  const [pw1, setPw1] = React.useState('')
  const [pw2, setPw2] = React.useState('')
  const [idle, setIdle] = React.useState(() => localStorage.getItem('nootbad.idle') || '15')
  const fileRef = React.useRef(null)
  const fullRef = React.useRef(null)

  const refresh = React.useCallback(async () => {
    setStats(storageStats())
    setSnaps(await listSnapshots())
    setFolder(await backupFolderName())
    setLast(lastBackup())
    setPwSet(hasPassword())
  }, [])

  React.useEffect(() => { refresh() }, [refresh])

  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(''), 2500) }

  const exportFull = async () => {
    flash(lang === 'ar' ? 'بنجهز ملف كامل…' : 'packing everything…')
    try {
      const dump = await exportAll()
      const blob = new Blob([JSON.stringify(dump)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'nootbad-full-' + new Date().toISOString().slice(0, 10) + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 5000)
      flash((lang === 'ar' ? 'اتصدّر كل حاجة · ' : 'exported · ') + formatBytes(blob.size) + ' · ' + (dump.counts.blobs) + (lang === 'ar' ? ' ملف' : ' files'))
    } catch (e) {
      flash((lang === 'ar' ? 'فشل التصدير: ' : 'export failed: ') + (e.message || ''))
    }
  }

  const importFull = async (file) => {
    if (!file) return
    try {
      const text = await file.text()
      const obj = JSON.parse(text)
      flash(lang === 'ar' ? 'بينستورد…' : 'importing…')
      await importAll(obj)
      flash(lang === 'ar' ? 'تم الاستيراد، جاري إعادة التحميل…' : 'imported, reloading…')
      setTimeout(() => location.reload(), 800)
    } catch (e) {
      flash((lang === 'ar' ? 'الملف مش مناسب: ' : 'bad file: ') + (e.message || ''))
    }
  }

  // One file: the database and every stored image, zipped together.
  const exportDb = async () => {
    flash(lang === 'ar' ? 'بنجهز النسخة…' : 'packing the backup…')
    try {
      const built = await exportBackup()
      flash((lang === 'ar' ? 'نزلت النسخة · ' : 'downloaded · ') + formatBytes(built.size) + ' · ' + built.blobCount + (lang === 'ar' ? ' ملف' : ' files'))
    } catch (e) {
      flash((lang === 'ar' ? 'فشل التصدير: ' : 'export failed: ') + (e.message || ''))
    }
  }

  const importDb = async (file) => {
    if (!file) return
    try {
      flash(lang === 'ar' ? 'بينستورد…' : 'importing…')
      const res = await importBackupBuffer(new Uint8Array(await file.arrayBuffer()))
      flash((lang === 'ar' ? 'تم الاستيراد · ' : 'imported · ') + res.restored + (lang === 'ar' ? ' ملف' : ' files'))
      setTimeout(() => window.location.reload(), 900)
    } catch (e) {
      flash((lang === 'ar' ? 'الملف مش مناسب: ' : 'bad file: ') + (e.message || ''))
    }
  }

  const snapshotNow = async () => {
    await makeSnapshot('manual')
    await refresh()
    flash(lang === 'ar' ? 'اتعملت نسخة احتياطية' : 'Backup created')
  }

  const restore = async (key) => {
    if (!confirm(lang === 'ar' ? 'هيتم استرجاع النسخة دي واستبدال البيانات الحالية. متأكد؟' : 'Restore this snapshot and replace current data?')) return
    await restoreSnapshot(key)
    flash(lang === 'ar' ? 'تم الاسترجاع، جاري إعادة التحميل…' : 'Restored, reloading…')
    setTimeout(() => window.location.reload(), 900)
  }

  const chooseFolder = async () => {
    try {
      const name = await pickBackupFolder()
      setFolder(name)
      flash(lang === 'ar' ? 'هيتم حفظ نسخة في المجلد ده كل يوم' : 'Daily backup will be written to that folder')
    } catch (e) {
      flash(lang === 'ar' ? 'المتصفح مش بيدعم اختيار مجلد' : 'Folder access not supported here')
    }
  }

  const savePw = async () => {
    if (pw1.length < 4) return flash(lang === 'ar' ? 'كلمة السر 4 حروف على الأقل' : 'At least 4 characters')
    if (pw1 !== pw2) return flash(lang === 'ar' ? 'الكلمتين مش متطابقين' : 'Passwords do not match')
    await setPassword(pw1)
    setPw1(''); setPw2(''); setPwSet(true)
    flash(lang === 'ar' ? 'اتقفل بكلمة سر — هتطلبها في الفتح الجاي' : 'Password set')
  }

  const removePw = () => {
    if (!confirm(lang === 'ar' ? 'هيتم إلغاء القفل. متأكد؟' : 'Remove the password lock?')) return
    clearPassword(); setPwSet(false)
    flash(lang === 'ar' ? 'اتلغى القفل' : 'Lock removed')
  }

  const clearAll = async () => {
    if (!confirm(t('confirmClear'))) return
    run('DELETE FROM notes'); run('DELETE FROM media'); run('DELETE FROM links')
    const keys = await idbKeys('blobs')
    for (const k of keys) await idbDel('blobs', k)
    await persistNow()
    await refresh()
    flash(lang === 'ar' ? 'اتمسحت كل البيانات' : 'All data erased')
  }

  const install = async () => {
    if (window.__nootPrompt) {
      window.__nootPrompt.prompt()
      const res = await window.__nootPrompt.userChoice.catch(() => null)
      if (res && res.outcome === 'accepted') flash(lang === 'ar' ? 'اتثبت التطبيق' : 'App installed')
      window.__nootPrompt = null
    }
  }

  return (
    <div className="settings-wrap">
      <div>
        <h3>{t('appearance')}</h3>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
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

      <InstallCard lang={lang} />

      <SyncPanel lang={lang} />

      <div>
        <h3><BackupIcon size={13} /> {lang === 'ar' ? 'النسخ الاحتياطي التلقائي' : 'Automatic backup'}</h3>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <button className="btn primary" onClick={snapshotNow}><BackupIcon size={15} /> {lang === 'ar' ? 'نسخة الآن' : 'Back up now'}</button>
          <button className="btn" onClick={exportDb}><DownloadIcon size={15} /> {t('exportDb')}</button>
          <button className="btn" onClick={() => fileRef.current && fileRef.current.click()}><UploadIcon size={15} /> {t('importDb')}</button>
          <input ref={fileRef} type="file" accept=".zip,.sqlite,.db,.sqlite3,application/zip,application/x-sqlite3" hidden onChange={(e) => importDb(e.target.files[0])} />
          <button className="btn" onClick={exportFull}><DownloadIcon size={15} /> {lang === 'ar' ? 'تصدير كل البيانات (ملف واحد)' : 'Export everything (one file)'}</button>
          <button className="btn" onClick={() => fullRef.current && fullRef.current.click()}><UploadIcon size={15} /> {lang === 'ar' ? 'استيراد الملف الكامل' : 'Import full file'}</button>
          <input ref={fullRef} type="file" accept=".json,application/json" hidden onChange={(e) => importFull(e.target.files[0])} />
          {msg && <span className="ok-msg"><CheckIcon size={13} /> {msg}</span>}
        </div>
        <div className="small muted" style={{ marginBottom: 8 }}>
          {lang === 'ar' ? 'النسخة بقت ملف مضغوط واحد فيه قاعدة البيانات وكل الصور والخلفية.' : 'A backup is now one zip with the database and every image and wallpaper inside.'}
          {' '}<span className="mono" dir="ltr">schema v{dbVersion().version}</span>
          <br />
          {lang === 'ar' ? 'نسخة تلقائية مرة كل يوم، وآخر 7 نسخ محفوظة جوه المتصفح.' : 'One automatic snapshot a day, the last 7 kept in the browser.'}
          {last && <> · {lang === 'ar' ? 'آخر نسخة: ' : 'Last: '}<span dir="ltr">{fmtShort(last)}</span></>}
        </div>
        {canUseFolder() && (
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <button className="btn sm" onClick={chooseFolder}>{lang === 'ar' ? (folder ? 'تغيير مجلد النسخ' : 'اختار مجلد للنسخ') : (folder ? 'Change backup folder' : 'Choose backup folder')}</button>
            {folder && <span className="chip">{folder}</span>}
            {folder && <button className="iconbtn" title={t('delete')} onClick={async () => { await forgetBackupFolder(); setFolder('') }}><TrashIcon size={13} /></button>}
          </div>
        )}
        <div style={{ display: 'grid', gap: 5 }}>
          {snaps.length === 0 && <div className="small muted">{lang === 'ar' ? 'مفيش نسخ محفوظة بعد.' : 'No snapshots yet.'}</div>}
          {snaps.map((s) => (
            <div className="backup-row" key={s.key}>
              <span className="grow">
                <b className="mono" dir="ltr">{fmtShort(s.ts)}</b>
                <span className="small muted"> · {formatBytes(s.size)} · {(s.blobCount || 0) + (lang === 'ar' ? ' ملف' : ' files')} · {s.reason === 'auto' ? (lang === 'ar' ? 'تلقائية' : 'auto') : (lang === 'ar' ? 'يدوية' : 'manual')}</span>
              </span>
              <button className="btn sm" onClick={() => restore(s.key)}>{lang === 'ar' ? 'استرجاع' : 'Restore'}</button>
              <button className="iconbtn" title={t('download')} onClick={() => downloadSnapshot(s.key)}><DownloadIcon size={13} /></button>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3><LockGlyph size={13} /> {lang === 'ar' ? 'قفل بكلمة سر' : 'Password lock'}</h3>
        {pwSet ? (
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className="chip"><LockGlyph size={11} /> {lang === 'ar' ? 'القفل مفعّل' : 'Lock is on'}</span>
            <button className="btn sm danger" onClick={removePw}>{lang === 'ar' ? 'إلغاء القفل' : 'Remove lock'}</button>
          </div>
        ) : (
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <input className="input" type="password" placeholder={lang === 'ar' ? 'كلمة السر' : 'Password'} value={pw1} onChange={(e) => setPw1(e.target.value)} style={{ maxWidth: 170 }} />
            <input className="input" type="password" placeholder={lang === 'ar' ? 'تأكيد كلمة السر' : 'Confirm'} value={pw2} onChange={(e) => setPw2(e.target.value)} style={{ maxWidth: 170 }} />
            <button className="btn primary sm" onClick={savePw}>{lang === 'ar' ? 'تفعيل القفل' : 'Turn on'}</button>
          </div>
        )}
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <span className="small muted">{lang === 'ar' ? 'يقفل تلقائي بعد' : 'Auto-lock after'}</span>
          <select className="select" style={{ maxWidth: 110 }} value={idle} onChange={(e) => { setIdle(e.target.value); localStorage.setItem('nootbad.idle', e.target.value) }}>
            <option value="5">5 {t('minutes')}</option>
            <option value="15">15 {t('minutes')}</option>
            <option value="30">30 {t('minutes')}</option>
            <option value="0">{lang === 'ar' ? 'أبداً' : 'Never'}</option>
          </select>
        </div>
        <p className="small muted" style={{ marginTop: 6, lineHeight: 1.7 }}>
          {lang === 'ar'
            ? 'القفل بيمنع أي حد يفتح البرنامج على جهازك، لكن البيانات نفسها لسه محفوظة في متصفحك — للسرية الكاملة استخدم حساب ويندوز مقفول بكلمة سر.'
            : 'The lock keeps people out of the app on your device, but the data still lives in your browser profile — for full secrecy use a password-protected Windows account.'}
        </p>
      </div>

      <div>
        <h3>{lang === 'ar' ? 'تثبيت كتطبيق' : 'Install as an app'}</h3>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={install} disabled={!window.__nootPrompt}>
            {lang === 'ar' ? 'تثبيت Nootbad على ويندوز' : 'Install Nootbad'}
          </button>
          <span className="small muted">
            {window.__nootPrompt
              ? (lang === 'ar' ? 'هيظهر أيقونة على سطح المكتب ويشتغل بدون نت.' : 'Adds a desktop icon and works offline.')
              : (lang === 'ar' ? 'من قائمة كروم ⋮ اختار "تثبيت Nootbad" (أو أيقونة التثبيت في شريط العنوان).' : 'Chrome menu ⋮ → Install Nootbad (or the install icon in the address bar).')}
          </span>
        </div>
      </div>

      <div>
        <h3>{t('savedItems')}</h3>
        <button className="btn danger" onClick={clearAll}><TrashIcon size={15} /> {t('clearAll')}</button>
      </div>

      <div className="small muted" style={{ marginTop: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
        <SettingsIcon size={14} /> Nootbad v1.2 · React + SQLite (sql.js) · GitHub Pages · PWA
      </div>
    </div>
  )
}
