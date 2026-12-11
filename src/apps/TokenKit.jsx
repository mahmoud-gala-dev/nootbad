import React from 'react'
import { useApp } from '../ctx.jsx'
import { decodeJwt, jwtState, humanDuration, hashText, hmacSign, sameDigest, b64Encode, b64Decode, normalizeHash, hashLooksLike } from '../tokenkit.js'
import { CopyIcon, CheckIcon, PlayIcon } from '../icons.jsx'

const TABS = [['jwt', 'JWT'], ['hmac', 'HMAC'], ['hash', 'Hash'], ['base64', 'Base64']]

export default function TokenKit() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [tab, setTab] = React.useState('jwt')
  const [copied, setCopied] = React.useState('')

  const [token, setToken] = React.useState('')
  const [secret, setSecret] = React.useState('')
  const [message, setMessage] = React.useState('')
  const [algo, setAlgo] = React.useState('SHA-256')
  const [signature, setSignature] = React.useState('')
  const [text, setText] = React.useState('')
  const [hash, setHash] = React.useState('')
  const [expected, setExpected] = React.useState('')
  const [b64In, setB64In] = React.useState('')
  const [b64Out, setB64Out] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  const copy = async (value, tag) => {
    try { await navigator.clipboard.writeText(value); setCopied(tag); setTimeout(() => setCopied(''), 1300) } catch (e) {}
  }

  const jwt = React.useMemo(() => (token.trim() ? decodeJwt(token) : null), [token])
  const state = jwt && jwt.ok ? jwtState(jwt.payload) : null

  const doHash = async () => {
    setBusy(true)
    try { setHash(await hashText(text, algo)) } catch (e) { setHash('') } finally { setBusy(false) }
  }
  const doHmac = async () => {
    setBusy(true)
    try { setSignature(await hmacSign(secret, message, algo)) } catch (e) { setSignature('') } finally { setBusy(false) }
  }

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
      <div className="row" style={{ gap: 5 }}>
        {TABS.map(([k, label]) => (
          <button key={k} className={'chip' + (tab === k ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', opacity: tab === k ? 1 : .65 }} onClick={() => setTab(k)}>{label}</button>
        ))}
        <span className="grow" />
        <select className="input" style={{ width: 110 }} value={algo} onChange={(e) => setAlgo(e.target.value)} aria-label={ar ? 'الخوارزمية' : 'algorithm'}>
          {['SHA-256', 'SHA-384', 'SHA-512'].map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      {tab === 'jwt' && (
        <>
          <div className="field" style={{ margin: 0 }}>
            <label>{ar ? 'الصق التوكن' : 'paste a JWT'}</label>
            <textarea className="textarea mono" dir="ltr" rows={4} data-test="jwt-input" style={{ fontSize: 12.5 }} value={token} onChange={(e) => setToken(e.target.value)} placeholder="eyJhbGciOi…" />
          </div>
          {jwt && !jwt.ok && <div className="card" style={{ borderColor: 'rgba(248,113,113,.5)', color: '#fca5a5' }}>{jwt.error}</div>}
          {jwt && jwt.ok && (
            <>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <span className={'chip' + (state.expired ? ' tag' : '')} data-test="jwt-state" style={state.expired ? { color: '#fca5a5' } : { color: '#86efac' }}>
                  {state.expired ? (ar ? 'منتهي' : 'expired') : (ar ? 'لسه صالح' : 'valid')}
                </span>
                {state.expiresInSeconds != null && <span className="small muted">{ar ? 'بينتهي بعد ' : 'expires in '}{humanDuration(state.expiresInSeconds, lang)}</span>}
                {state.issuedSecondsAgo != null && <span className="small muted">· {ar ? 'اتعمل قبل ' : 'issued '}{humanDuration(state.issuedSecondsAgo, lang)}</span>}
                <span className="grow" />
                <span className="small muted">{ar ? 'التوكن مش متحقق منه — العرض ده للقراءة بس' : 'decoded, not verified'}</span>
              </div>
              {[['header', jwt.header], ['payload', jwt.payload]].map(([label, obj]) => (
                <div key={label} className="card" style={{ display: 'grid', gap: 4 }}>
                  <div className="row"><b className="grow small">{label}</b>
                    <button className="btn sm" onClick={() => copy(JSON.stringify(obj, null, 2), label)}>{copied === label ? <CheckIcon size={12} /> : <CopyIcon size={12} />}</button>
                  </div>
                  <pre className="mono" dir="ltr" style={{ margin: 0, fontSize: 12, whiteSpace: 'pre-wrap', maxHeight: 220, overflow: 'auto' }}>{JSON.stringify(obj, null, 2)}</pre>
                </div>
              ))}
            </>
          )}
        </>
      )}

      {tab === 'hmac' && (
        <>
          <div className="field" style={{ margin: 0 }}>
            <label>{ar ? 'السر (secret)' : 'secret'}</label>
            <input className="input mono" dir="ltr" value={secret} onChange={(e) => setSecret(e.target.value)} />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label>{ar ? 'الرسالة' : 'message'}</label>
            <textarea className="textarea mono" dir="ltr" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn primary sm" onClick={doHmac} disabled={busy || !secret}><PlayIcon size={12} /> {ar ? 'وقّع' : 'sign'}</button>
            {signature && <button className="btn sm" onClick={() => copy(signature, 'sig')}>{copied === 'sig' ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ' : 'copy'}</button>}
          </div>
          {signature && <div className="card mono" dir="ltr" data-test="hmac-out" style={{ fontSize: 12, wordBreak: 'break-all' }}>{signature}</div>}
          <div className="small muted">{ar ? 'التوقيع بيتحسب في المتصفح بـ Web Crypto، ومفيش أي حاجة بتطلع على نت.' : 'Signed in the browser with Web Crypto. Nothing leaves the page.'}</div>
        </>
      )}

      {tab === 'hash' && (
        <>
          <div className="field" style={{ margin: 0 }}>
            <label>{ar ? 'النص' : 'text'}</label>
            <textarea className="textarea mono" dir="ltr" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn primary sm" onClick={doHash} disabled={busy || !text}><PlayIcon size={12} /> {ar ? 'احسب' : 'hash'}</button>
            {hash && <button className="btn sm" onClick={() => copy(hash, 'hash')}>{copied === 'hash' ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ' : 'copy'}</button>}
          </div>
          {hash && (
            <div className="card" style={{ display: 'grid', gap: 4 }}>
              <div className="row"><span className="chip tag">{hashLooksLike(hash)}</span><span className="grow" /></div>
              <div className="mono" dir="ltr" data-test="hash-out" style={{ fontSize: 12, wordBreak: 'break-all' }}>{hash}</div>
            </div>
          )}
          <div className="field" style={{ margin: 0 }}>
            <label>{ar ? 'قارن ببصمة تانية' : 'compare with another hash'}</label>
            <input className="input mono" dir="ltr" value={expected} onChange={(e) => setExpected(e.target.value)} placeholder={ar ? 'الصق البصمة اللي عندك' : 'paste the hash you have'} />
          </div>
          {expected && hash && (
            <div className="card" data-test="hash-compare" style={{ color: sameDigest(normalizeHash(hash), normalizeHash(expected)) ? '#86efac' : '#fca5a5' }}>
              {sameDigest(normalizeHash(hash), normalizeHash(expected)) ? (ar ? 'مطابق ✓' : 'match') : (ar ? 'مش مطابق' : 'no match')}
            </div>
          )}
        </>
      )}

      {tab === 'base64' && (
        <>
          <div className="field" style={{ margin: 0 }}>
            <label>{ar ? 'نص أو Base64' : 'text or base64'}</label>
            <textarea className="textarea mono" dir="ltr" rows={4} value={b64In} onChange={(e) => setB64In(e.target.value)} />
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => setB64Out(b64Encode(b64In))}>{ar ? 'ترميز' : 'encode'}</button>
            <button className="btn sm" onClick={() => { try { setB64Out(b64Decode(b64In)) } catch (e) { setB64Out(ar ? 'مش Base64 صالح' : 'not valid base64') } }}>{ar ? 'فك الترميز' : 'decode'}</button>
            {b64Out && <button className="btn sm" onClick={() => copy(b64Out, 'b64')}>{copied === 'b64' ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ' : 'copy'}</button>}
          </div>
          {b64Out && <div className="card mono" dir="ltr" style={{ fontSize: 12, wordBreak: 'break-all', whiteSpace: 'pre-wrap' }}>{b64Out}</div>}
        </>
      )}
    </div>
  )
}
