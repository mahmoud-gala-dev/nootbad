import React from 'react'
import { useApp } from '../ctx.jsx'
import { formatJson, csvToJson, jsonToCsv } from '../devtools.js'
import { CopyIcon, CheckIcon, TrashIcon } from '../icons.jsx'

export default function DevBox() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [tab, setTab] = React.useState('json')
  const [jsonIn, setJsonIn] = React.useState('')
  const [jsonOut, setJsonOut] = React.useState('')
  const [jsonErr, setJsonErr] = React.useState(null)
  const [csvIn, setCsvIn] = React.useState('')
  const [csvOut, setCsvOut] = React.useState('')
  const [csvErr, setCsvErr] = React.useState('')
  const [csvInfo, setCsvInfo] = React.useState('')
  const [copied, setCopied] = React.useState(false)

  const copy = async (text) => {
    if (!text) return
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1400) } catch (e) {}
  }

  const runJson = (minify) => {
    const r = formatJson(jsonIn, { minify })
    if (!r.ok) { setJsonOut(''); setJsonErr(r); return }
    setJsonOut(r.text); setJsonErr(null)
  }

  const runCsv = (toJson) => {
    if (toJson) {
      const r = csvToJson(csvIn)
      if (!r.ok) { setCsvOut(''); setCsvErr(r.error); return }
      setCsvOut(r.json); setCsvErr(''); setCsvInfo((ar ? r.rows + ' صف · ' : r.rows + ' rows · ') + r.head.length + (ar ? ' عمود' : ' cols'))
    } else {
      const r = jsonToCsv(csvIn)
      if (!r.ok) { setCsvOut(''); setCsvErr(r.error); return }
      setCsvOut(r.csv); setCsvErr(''); setCsvInfo((ar ? r.rows + ' صف · ' : r.rows + ' rows · ') + r.cols + (ar ? ' عمود' : ' cols'))
    }
  }

  const mono = { fontFamily: 'JetBrains Mono, ui-monospace, monospace', fontSize: 12 }

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
      <div className="row" style={{ gap: 8 }}>
        <div className="seg">
          <button className={tab === 'json' ? 'on' : ''} onClick={() => setTab('json')}>JSON</button>
          <button className={tab === 'csv' ? 'on' : ''} onClick={() => setTab('csv')}>CSV / JSON</button>
        </div>
        <span className="small muted grow" style={{ textAlign: 'end' }}>{ar ? 'كله محلي، مفيش حاجة بتطلع من الجهاز' : 'all local, nothing leaves the device'}</span>
      </div>

      {tab === 'json' && (
        <>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button className="btn primary sm" onClick={() => runJson(false)}>{ar ? 'تنسيق' : 'Format'}</button>
            <button className="btn sm" onClick={() => runJson(true)}>{ar ? 'تصغير' : 'Minify'}</button>
            <button className="btn sm" onClick={() => copy(jsonOut)}>{copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'نسخ النتيجة' : 'copy'}</button>
            <button className="btn sm ghost" onClick={() => { setJsonIn(''); setJsonOut(''); setJsonErr(null) }}><TrashIcon size={12} /> {ar ? 'مسح' : 'clear'}</button>
            {jsonOut && <span className="small muted">{new TextEncoder().encode(jsonOut).length} {ar ? 'بايت' : 'bytes'}</span>}
          </div>
          {jsonErr && (
            <div className="small" style={{ color: '#ef4444' }} dir="ltr">
              {jsonErr.line ? 'line ' + jsonErr.line + (jsonErr.col ? ':' + jsonErr.col : '') + ' — ' : ''}{jsonErr.error}
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="field" style={{ margin: 0 }}>
              <label>{ar ? 'الصق JSON هنا' : 'JSON in'}</label>
              <textarea className="textarea mono" dir="ltr" rows={16} value={jsonIn} onChange={(e) => setJsonIn(e.target.value)} style={mono} />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label>{ar ? 'النتيجة' : 'Result'}</label>
              <textarea className="textarea mono" dir="ltr" rows={16} value={jsonOut} readOnly style={mono} />
            </div>
          </div>
        </>
      )}

      {tab === 'csv' && (
        <>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button className="btn primary sm" onClick={() => runCsv(true)}>{ar ? 'حوّل لـ JSON' : 'CSV to JSON'}</button>
            <button className="btn sm" onClick={() => runCsv(false)}>{ar ? 'حوّل لـ CSV' : 'JSON to CSV'}</button>
            <button className="btn sm" onClick={() => copy(csvOut)}>{copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'نسخ' : 'copy'}</button>
            <button className="btn sm ghost" onClick={() => { setCsvIn(''); setCsvOut(''); setCsvErr(''); setCsvInfo('') }}><TrashIcon size={12} /> {ar ? 'مسح' : 'clear'}</button>
            {csvInfo && <span className="small muted">{csvInfo}</span>}
          </div>
          {csvErr && <div className="small" style={{ color: '#ef4444' }}>{csvErr}</div>}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="field" style={{ margin: 0 }}>
              <label>{ar ? 'الجدول أو الـ JSON' : 'CSV or JSON in'}</label>
              <textarea className="textarea mono" dir="ltr" rows={16} value={csvIn} onChange={(e) => setCsvIn(e.target.value)} placeholder={'name,note\n"حسن, علي","تمام"'} style={mono} />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label>{ar ? 'النتيجة' : 'Result'}</label>
              <textarea className="textarea mono" dir="ltr" rows={16} value={csvOut} readOnly style={mono} />
            </div>
          </div>
        </>
      )}
    </div>
  )
}
