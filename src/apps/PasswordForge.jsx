import React from 'react'
import { useApp } from '../ctx.jsx'
import { generatePassword, generatePassphrase, entropyBits, strengthLabel, strengthTone, rulesSummary, DEFAULTS } from '../password.js'
import { CopyIcon, CheckIcon, RefreshIcon } from '../icons.jsx'

const TOGGLES = [['lower', 'a-z'], ['upper', 'A-Z'], ['digits', '0-9'], ['symbols', '!@#'], ['avoidAmbiguous', 'بدون O0Il1']]

export default function PasswordForge() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [mode, setMode] = React.useState('random')
  const [opts, setOpts] = React.useState({ ...DEFAULTS, length: 20 })
  const [phrase, setPhrase] = React.useState({ words: 4, separator: '-', capitalize: false, number: true })
  const [out, setOut] = React.useState('')
  const [bits, setBits] = React.useState(0)
  const [error, setError] = React.useState('')
  const [copied, setCopied] = React.useState(false)

  const make = React.useCallback(() => {
    if (mode === 'random') {
      const res = generatePassword(opts)
      if (!res.ok) { setError(res.error); setOut(''); setBits(0); return }
      setError(''); setOut(res.password); setBits(res.bits)
    } else {
      const res = generatePassphrase(phrase)
      setError(''); setOut(res.password); setBits(res.bits)
    }
    setCopied(false)
  }, [mode, opts, phrase])

  React.useEffect(() => { make() }, [make])

  const copy = async () => {
    try { await navigator.clipboard.writeText(out); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch (e) {}
  }

  const tone = strengthTone(bits)
  const color = tone === 'good' ? '#34d399' : tone === 'ok' ? '#fbbf24' : '#f87171'
  const shownBits = mode === 'random' ? entropyBits(opts) : bits

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
      <div className="row" style={{ gap: 5 }}>
        <button className={'chip' + (mode === 'random' ? '' : ' tag')} style={{ border: 0, cursor: 'pointer' }} onClick={() => setMode('random')}>{ar ? 'كلمة عشوائية' : 'random'}</button>
        <button className={'chip' + (mode === 'phrase' ? '' : ' tag')} style={{ border: 0, cursor: 'pointer' }} onClick={() => setMode('phrase')}>{ar ? 'عبارة من كلمات' : 'passphrase'}</button>
        <span className="grow" />
        <button className="btn sm" onClick={make} aria-label={ar ? 'ولّد تاني' : 'regenerate'}><RefreshIcon size={12} /> {ar ? 'ولّد تاني' : 'again'}</button>
      </div>

      <div className="card" style={{ display: 'grid', gap: 8 }}>
        <div className="mono" dir="ltr" data-test="pw-out" style={{ fontSize: 20, wordBreak: 'break-all', letterSpacing: '.4px' }}>{out || '—'}</div>
        <div className="row" style={{ gap: 8 }}>
          <div className="grow" style={{ height: 6, background: 'rgba(255,255,255,.08)', borderRadius: 99, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: Math.min(100, Math.max(4, (shownBits / 128) * 100)) + '%', background: color }} />
          </div>
          <span className="small" style={{ color }}>{strengthLabel(shownBits, lang)} · {shownBits} bit</span>
          <button className="btn sm" data-test="pw-copy" onClick={copy}>{copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ' : 'copy'}</button>
        </div>
        {error && <div className="small" style={{ color: '#fca5a5' }}>{error}</div>}
      </div>

      {mode === 'random' ? (
        <>
          <div className="row" style={{ gap: 8 }}>
            <span className="small muted">{ar ? 'الطول' : 'length'}</span>
            <input type="range" min={8} max={64} value={opts.length} style={{ flex: 1 }} data-test="pw-length"
              onChange={(e) => setOpts({ ...opts, length: Number(e.target.value) })} aria-label={ar ? 'الطول' : 'length'} />
            <b className="mono" dir="ltr">{opts.length}</b>
          </div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {TOGGLES.map(([key, label]) => (
              <button key={key} className={'chip' + (opts[key] ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', opacity: opts[key] ? 1 : .55 }}
                aria-pressed={!!opts[key]} onClick={() => setOpts({ ...opts, [key]: !opts[key] })}>{label}</button>
            ))}
          </div>
          <div className="small muted">{rulesSummary(opts)}</div>
        </>
      ) : (
        <>
          <div className="row" style={{ gap: 8 }}>
            <span className="small muted">{ar ? 'عدد الكلمات' : 'words'}</span>
            <input type="range" min={2} max={8} value={phrase.words} style={{ flex: 1 }}
              onChange={(e) => setPhrase({ ...phrase, words: Number(e.target.value) })} aria-label={ar ? 'عدد الكلمات' : 'words'} />
            <b className="mono" dir="ltr">{phrase.words}</b>
          </div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {['-', '_', '.', ' '].map((sep) => (
              <button key={sep} className={'chip' + (phrase.separator === sep ? '' : ' tag')} style={{ border: 0, cursor: 'pointer' }}
                onClick={() => setPhrase({ ...phrase, separator: sep })}>{sep === ' ' ? 'space' : sep}</button>
            ))}
            <button className={'chip' + (phrase.number ? '' : ' tag')} style={{ border: 0, cursor: 'pointer' }} onClick={() => setPhrase({ ...phrase, number: !phrase.number })}>{ar ? 'رقم في الآخر' : 'add number'}</button>
          </div>
        </>
      )}

      <div className="small muted">{ar ? 'كل كلمة سر بتتولد في الصفحة وبس، ومبتتخزنش ولا بتتبعت لأي مكان. انسخها وحطها في مدير كلمات السر.' : 'Generated in the page only. Nothing is stored or sent anywhere.'}</div>
    </div>
  )
}
