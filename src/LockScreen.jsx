import React from 'react'
import { checkPassword } from './lock.js'
import { useApp } from './ctx.jsx'
import { LockGlyph } from './icons.jsx'

export default function LockScreen({ onUnlock }) {
  const { t, lang } = useApp()
  const [pw, setPw] = React.useState('')
  const [err, setErr] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!pw) return
    setBusy(true)
    const ok = await checkPassword(pw)
    setBusy(false)
    if (ok) onUnlock()
    else { setErr(lang === 'ar' ? 'كلمة السر غلط' : 'Wrong password'); setPw('') }
  }

  return (
    <div className="lock-screen">
      <form className="lock-card" onSubmit={submit}>
        <div className="lock-icon"><LockGlyph size={26} /></div>
        <div className="lock-title">Nootbad</div>
        <div className="lock-sub">{lang === 'ar' ? 'البرنامج مقفول. اكتب كلمة السر.' : 'Locked. Enter your password.'}</div>
        <input className="input" type="password" autoFocus value={pw} onChange={(e) => { setPw(e.target.value); setErr('') }}
          placeholder={lang === 'ar' ? 'كلمة السر' : 'Password'} />
        {err && <div className="err">{err}</div>}
        <button className="btn primary" type="submit" disabled={busy || !pw} style={{ justifyContent: 'center' }}>
          {busy ? '…' : (lang === 'ar' ? 'فتح' : 'Unlock')}
        </button>
      </form>
    </div>
  )
}
