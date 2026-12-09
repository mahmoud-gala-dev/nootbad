import React from 'react'
import { all, run } from '../db.js'
import { vaultExists, vaultUnlocked, unlockVault, createVault, encryptText, decryptText } from '../vault.js'
import { pushSync, pullSync, checkToken } from '../sync.js'
import { backupStatus, maybeAutoBackup } from '../autobackup.js'
import { CheckIcon, UploadIcon, DownloadIcon, LockGlyph, ExternalIcon } from '../icons.jsx'

const get = (k) => {
  const r = all('SELECT value FROM settings WHERE key = ?', [k])[0]
  return r ? r.value : ''
}
const set = (k, v) => {
  run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [k, v])
}

export default function SyncPanel({ lang }) {
  const ar = lang === 'ar'
  const [tick, setTick] = React.useState(0)
  const [token, setToken] = React.useState('')
  const [pass, setPass] = React.useState('')
  const [gist, setGist] = React.useState(() => get('sync.gist') || '')
  const [vPass, setVPass] = React.useState('')
  const [vPass2, setVPass2] = React.useState('')
  const [busy, setBusy] = React.useState('')
  const [msg, setMsg] = React.useState('')
  const [err, setErr] = React.useState('')
  const [gistUrl, setGistUrl] = React.useState('')
  const [showSteps, setShowSteps] = React.useState(false)
  const [open, setOpen] = React.useState(false)
  const [bk, setBk] = React.useState(() => ({ state: 'no_token', last: '', error: '' }))
  const [bkBusy, setBkBusy] = React.useState(false)

  React.useEffect(() => { setBk(backupStatus()) }, [tick, msg, err])

  const backupNow = async () => {
    setBkBusy(true)
    const r = await maybeAutoBackup({ force: true })
    setBkBusy(false)
    setBk(backupStatus())
    if (r.ok) flash(ar ? 'اتعملت نسخة احتياطية دلوقتي' : 'Backup done now')
    else if (r.reason === 'no_token') fail(new Error(ar ? 'محتاج توكن وكلمة سر الأول' : 'needs a token and passphrase first'))
    else if (r.error) fail(new Error(r.error))
  }

  React.useEffect(() => {
    (async () => {
      const t = get('sync.token')
      const p = get('sync.pass')
      if (vaultUnlocked() && t && p) {
        try { setToken(await decryptText(t)); setPass(await decryptText(p)); setOpen(true) } catch (e) {}
      }
    })()
  }, [tick])

  const flash = (m) => { setMsg(m); setErr(''); setTimeout(() => setMsg(''), 4000) }
  const fail = (e) => { setErr(e.message || String(e)); setMsg('') }

  const doUnlock = async (create) => {
    setBusy('vault')
    try {
      if (create) await createVault(vPass)
      else await unlockVault(vPass)
      setVPass(''); setVPass2(''); setTick(tick + 1); setErr('')
    } catch (e) { fail(e) }
    setBusy('')
  }

  const saveSecrets = async () => {
    if (!vaultUnlocked()) throw new Error(ar ? 'الخزنة مقفولة' : 'vault is locked')
    set('sync.token', await encryptText(token.trim()))
    set('sync.pass', await encryptText(pass))
    set('sync.gist', gist.trim())
  }

  const test = async () => {
    setBusy('test')
    try {
      const login = await checkToken(token.trim())
      flash((ar ? 'التوكن شغال — الحساب: ' : 'Token works — account: ') + login)
    } catch (e) { fail(e) }
    setBusy('')
  }

  const push = async () => {
    setBusy('push')
    try {
      const r = await pushSync({ token: token.trim(), gistId: gist.trim(), passphrase: pass })
      setGist(r.id)
      setGistUrl(r.url || '')
      set('sync.gist', r.id)
      await saveSecrets()
      flash((ar ? 'اترفعت نسخة مشفرة — ' : 'Encrypted copy uploaded — ') + Math.round(r.size / 1024) + 'KB')
    } catch (e) { fail(e) }
    setBusy('')
  }

  const pull = async () => {
    if (!confirm(ar ? 'الاسترجاع بيستبدل كل البيانات اللي على الجهاز ده بنسخة الجيست. نكمل؟' : 'Restore replaces all data on this device with the gist copy. Continue?')) return
    setBusy('pull')
    try {
      const r = await pullSync({ token: token.trim(), gistId: gist.trim(), passphrase: pass })
      flash(ar ? 'اتنزّلت واتفك تشفيرها — بنعيد تحميل البرنامج' : 'Downloaded and decrypted — reloading')
      setTimeout(() => location.reload(), 900)
    } catch (e) { fail(e) }
    setBusy('')
  }

  const hasVault = vaultExists()
  const unlocked = vaultUnlocked()

  return (
    <div>
      <h3><LockGlyph size={13} /> {ar ? 'مزامنة مشفرة عبر GitHub Gist' : 'Encrypted sync via GitHub Gist'}</h3>
      <div className="small muted" style={{ marginBottom: 8 }}>
        {ar
          ? 'الملف كله بيتشفّر على جهازك الأول (AES-GCM 256 + PBKDF2)، واللي بيروح لجيت هاب حروف مشفّرة بس. التوكن وكلمة السر بيتخزنوا في الخزنة المشفرة.'
          : 'Everything is encrypted on your device first (AES-GCM 256 + PBKDF2); only ciphertext reaches GitHub. The token and passphrase live in the encrypted vault.'}
      </div>

          <div className="form-card small" style={{ display: 'grid', gap: 6 }}>
              <b>{ar ? 'خطوات توكن جيت هاب (مرة واحدة)' : 'GitHub token steps (once)'}</b>
              <div>1. {ar ? 'افتح' : 'Open'} <a href="https://github.com/settings/tokens/new" target="_blank" rel="noreferrer" dir="ltr">github.com/settings/tokens/new <ExternalIcon size={10} /></a></div>
              <div>2. {ar ? 'الاسم: nootbad — الصلاحية: خُد' : 'Note: nootbad — scope: tick'} <b dir="ltr">gist</b> {ar ? 'بس — المدة: 90 يوم' : 'only — expiration: 90 days'}</div>
              <div>3. {ar ? 'اضغط Generate token وانسخ اللي بيظهر (بيظهر مرة واحدة).' : 'Generate token and copy it (shown once).'}</div>
              <div>4. {ar ? 'الصقه هنا واضغط "اختبر التوكن" وبعدها "ارفع نسخة".' : 'Paste it here, test it, then upload.'}</div>
              <div>5. {ar ? 'على جهاز تاني: نفس التوكن + نفس الـ Gist ID + نفس كلمة سر التشفير → "نزّل واسترجع".' : 'On another device: same token + Gist ID + encryption passphrase → restore.'}</div>
              <div className="muted">{ar ? 'ملاحظة: توكنات fine-grained مش بتدعم الـ gists — استخدم classic token بصلاحية gist.' : 'Note: fine-grained tokens do not support gists — use a classic token with the gist scope.'}</div>
            </div>
          )}

          {open && (
            <div className="form-card" style={{ display: 'grid', gap: 8 }}>
              <label className="small muted">{ar ? 'توكن جيت هاب (صلاحية gist)' : 'GitHub token (gist scope)'}</label>
              <input className="input" type="password" dir="ltr" value={token} onChange={(e) => setToken(e.target.value)} placeholder="ghp_…" />
              <label className="small muted">{ar ? 'كلمة سر تشفير النسخة (مش بتتبعت لحد)' : 'Backup encryption passphrase (never sent anywhere)'}</label>
              <input className="input" type="password" dir="ltr" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="••••••••" />
              <label className="small muted">{ar ? 'Gist ID (بيتولد لوحده أول رفع)' : 'Gist ID (created on first upload)'}</label>
              <input className="input" dir="ltr" value={gist} onChange={(e) => setGist(e.target.value)} placeholder="—" />
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button className="btn primary sm" onClick={push} disabled={!token || !pass || busy === 'push'}>
                  <UploadIcon size={14} /> {busy === 'push' ? (ar ? 'بيرفع…' : 'uploading…') : (ar ? 'ارفع نسخة مشفرة' : 'Upload encrypted copy')}
                </button>
                <button className="btn sm" onClick={pull} disabled={!token || !pass || !gist || busy === 'pull'}>
                  <DownloadIcon size={14} /> {busy === 'pull' ? (ar ? 'بينزّل…' : 'downloading…') : (ar ? 'نزّل واسترجع' : 'Download & restore')}
                </button>
                <button className="btn sm" onClick={async () => { try { await saveSecrets(); flash(ar ? 'اتحفظ في الخزنة' : 'Saved in the vault') } catch (e) { fail(e) } }}>{ar ? 'احفظ في الخزنة' : 'Save to vault'}</button>
                {gistUrl && <a className="small" href={gistUrl} target="_blank" rel="noreferrer" dir="ltr">{gistUrl}</a>}
                {gist && !gistUrl && <span className="small muted" dir="ltr">gist.github.com/{gist}</span>}
              </div>
            </div>
          )}

          <div className="form-card small" style={{ display: 'grid', gap: 6 }}>
            <b>{ar ? 'النسخة الاحتياطية التلقائية' : 'Automatic backup'}</b>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className="grow">
                {bk.state === 'no_token' && (ar ? 'مش مفعّلة — محتاجة توكن جيت هاب وكلمة سر تشفير. من غيرهم مفيش حاجة بتترفع.' : 'Not active — needs a GitHub token and an encryption passphrase.')}
                {bk.state === 'never' && (ar ? 'مفعّلة ومستنية أول رفع.' : 'Active, waiting for the first upload.')}
                {bk.state === 'due' && (ar ? 'مستحقة — هتترفع أول ما البرنامج يفتح.' : 'Due — uploads next time the app opens.')}
                {bk.state === 'ok' && (ar ? 'آخر نسخة ناجحة: ' : 'Last successful backup: ') + new Date(bk.last).toLocaleString(ar ? 'ar-EG' : 'en-GB')}
                {bk.state === 'error' && (ar ? 'آخر محاولة فشلت: ' : 'Last attempt failed: ') + bk.error}
              </span>
              <button className="btn sm" onClick={backupNow} disabled={bkBusy}>{bkBusy ? '…' : (ar ? 'ارفع الآن' : 'Back up now')}</button>
            </div>
            <span className="muted">{ar ? 'بترفع لوحدها مرة واحدة كل 24 ساعة كتير، ولو فشلت مش بتحاول تاني قبل 10 دقايق.' : 'Runs at most once every 24 hours; after a failure it waits 10 minutes before trying again.'}</span>
          </div>


      {!unlocked && (
        <div className="form-card" style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
          <b className="small">{hasVault ? (ar ? 'افتح الخزنة الأول' : 'Unlock the vault first') : (ar ? 'اعمل خزنة مشفرة الأول' : 'Create an encrypted vault first')}</b>
          <input className="input" type="password" placeholder={ar ? 'كلمة سر الخزنة' : 'vault passphrase'} value={vPass} onChange={(e) => setVPass(e.target.value)} />
          {!hasVault && <input className="input" type="password" placeholder={ar ? 'تأكيد كلمة السر' : 'confirm passphrase'} value={vPass2} onChange={(e) => setVPass2(e.target.value)} />}
          <button className="btn primary" disabled={busy === 'vault' || !vPass || (!hasVault && vPass !== vPass2)} onClick={() => doUnlock(!hasVault)}>
            {hasVault ? (ar ? 'افتح' : 'Unlock') : (ar ? 'اعمل الخزنة' : 'Create vault')}
          </button>
          {!hasVault && <span className="small muted">{ar ? 'كلمة السر دي مش بتتحفظ في أي مكان — لو نسيتها المفاتيح بتضيع.' : 'This passphrase is never stored — if you forget it the keys are gone.'}</span>}
        </div>
      )}

      {unlocked && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn sm" onClick={() => setOpen(!open)}>{open ? (ar ? 'اخفي الإعدادات' : 'Hide settings') : (ar ? 'إعدادات المزامنة' : 'Sync settings')}</button>
            <button className="btn sm" onClick={test} disabled={!token || busy === 'test'}>{busy === 'test' ? '…' : (ar ? 'اختبر التوكن' : 'Test token')}</button>
            <button className="btn sm" onClick={() => setShowSteps(!showSteps)}>{ar ? 'إزاي أعمل توكن؟' : 'How to make a token'}</button>
          </div>

          {showSteps && (
            {msg && <span className="ok-msg"><CheckIcon size={13} /> {msg}</span>}
          {err && <span className="small" style={{ color: 'var(--danger, #f87171)' }}>{err}</span>}
        </div>
      )}
    </div>
  )
}
