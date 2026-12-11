import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, one, run, nowISO } from '../db.js'
import { METHODS, buildRequest, prettyBody, compareResponses, summaryLine, statusTone, looksJson } from '../apiclient.js'
import { PlusIcon, TrashIcon, CopyIcon, CheckIcon, PlayIcon, DiffIcon } from '../icons.jsx'
import { deleteRow } from '../undoBus.js'

const blank = { name: '', method: 'GET', url: '', headers: '', body: '' }

export default function ApiClient() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [rows, setRows] = React.useState([])
  const [active, setActive] = React.useState(null)
  const [form, setForm] = React.useState(blank)
  const [resp, setResp] = React.useState(null)
  const [error, setError] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [diff, setDiff] = React.useState(null)
  const [copied, setCopied] = React.useState('')

  const load = React.useCallback(() => {
    const list = all('SELECT * FROM api_requests ORDER BY updated_at DESC')
    setRows(list)
    return list
  }, [])
  React.useEffect(() => { load() }, [load])

  const pick = (row) => {
    setActive(row.id)
    setForm({ name: row.name, method: row.method, url: row.url, headers: row.headers, body: row.body })
    setResp(null); setDiff(null); setError('')
  }

  const startNew = () => { setActive(null); setForm(blank); setResp(null); setDiff(null); setError('') }

  const save = () => {
    const name = form.name.trim() || form.url.trim()
    if (!form.url.trim()) { setError(ar ? 'اكتب الرابط الأول' : 'add a url first'); return }
    if (active) {
      run('UPDATE api_requests SET name = ?, method = ?, url = ?, headers = ?, body = ?, updated_at = ? WHERE id = ?',
        [name, form.method, form.url.trim(), form.headers, form.body, nowISO(), active])
    } else {
      run('INSERT INTO api_requests (name, method, url, headers, body, created_at, updated_at) VALUES (?,?,?,?,?,?,?)',
        [name, form.method, form.url.trim(), form.headers, form.body, nowISO(), nowISO()])
      const fresh = one('SELECT id FROM api_requests ORDER BY id DESC LIMIT 1')
      if (fresh) setActive(fresh.id)
    }
    setError('')
    load()
  }

  const remove = (id) => {
    const row = rows.find((r) => r.id === id)
    if (!row) return
    run('DELETE FROM api_responses WHERE request_id = ?', [id])
    if (active === id) startNew()
    deleteRow('api_requests', row, { refresh: load })
  }

  const send = async () => {
    const built = buildRequest(form)
    if (!built.ok) { setError(built.error); return }
    setBusy(true); setError(''); setDiff(null)
    const started = performance.now()
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timer = setTimeout(() => { if (controller) controller.abort() }, 20000)
    try {
      const res = await fetch(built.request.url, {
        method: built.request.method,
        headers: built.request.headers,
        body: built.request.body || undefined,
        signal: controller ? controller.signal : undefined,
      })
      const text = await res.text()
      const ms = Math.round(performance.now() - started)
      const head = {}
      res.headers.forEach((v, k) => { head[k] = v })
      const out = { status: res.status, ms, headers: JSON.stringify(head), body: text }
      setResp(out)
      if (active) {
        run('INSERT INTO api_responses (request_id, status, ms, headers, body, at) VALUES (?,?,?,?,?,?)',
          [active, out.status, out.ms, out.headers, out.body, nowISO()])
      }
    } catch (e) {
      const ms = Math.round(performance.now() - started)
      setError((e && e.name === 'AbortError' ? (ar ? 'الطلب خد وقت أطول من ٢٠ ثانية' : 'request timed out after 20s') : (ar ? 'الطلب فشل: ' : 'request failed: ') + (e.message || '')))
      setResp({ status: 0, ms, headers: '', body: '' })
    } finally {
      clearTimeout(timer)
      setBusy(false)
    }
  }

  const compare = () => {
    if (!active) return
    const last = all('SELECT * FROM api_responses WHERE request_id = ? ORDER BY id DESC LIMIT 2', [active])
    if (last.length < 2) { setDiff({ empty: true }); return }
    setDiff({ ...compareResponses(last[1].body, last[0].body), newer: last[0].at, older: last[1].at })
  }

  const copy = async (text, tag) => {
    try { await navigator.clipboard.writeText(text); setCopied(tag); setTimeout(() => setCopied(''), 1300) } catch (e) {}
  }

  const body = resp ? prettyBody(resp.body) : ''

  return (
    <div className="pane grow" style={{ display: 'grid', gridTemplateColumns: 'minmax(190px, 230px) 1fr', minHeight: 0 }}>
      <div className="pad" style={{ borderInlineEnd: '1px solid var(--border)', display: 'grid', alignContent: 'start', gap: 6, overflow: 'auto' }}>
        <button className="btn primary sm" data-test="api-new" onClick={startNew}><PlusIcon size={12} /> {ar ? 'طلب جديد' : 'new request'}</button>
        {!rows.length && <div className="small muted">{ar ? 'لسه مفيش طلبات محفوظة' : 'no saved requests yet'}</div>}
        {rows.map((r) => (
          <button key={r.id} className={'result-row' + (active === r.id ? ' sel' : '')} onClick={() => pick(r)}>
            <span className="chip tag mono" dir="ltr" style={{ fontSize: 10.5 }}>{r.method}</span>
            <span className="grow" style={{ minWidth: 0 }}>
              <div className="res-title">{r.name || r.url}</div>
              <div className="res-sub" dir="ltr">{r.url}</div>
            </span>
          </button>
        ))}
      </div>

      <div className="grow scroll pad" style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
        <div className="row" style={{ gap: 6 }}>
          <input className="input" style={{ width: 96 }} data-test="api-name" value={form.name} placeholder={ar ? 'اسم الطلب' : 'name'}
            onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label={ar ? 'اسم الطلب' : 'request name'} />
          <select className="input" style={{ width: 110 }} value={form.method} data-test="api-method"
            onChange={(e) => setForm({ ...form, method: e.target.value })} aria-label={ar ? 'الطريقة' : 'method'}>
            {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <input className="input grow mono" dir="ltr" data-test="api-url" value={form.url} placeholder="https://api.example.com/users"
            onChange={(e) => setForm({ ...form, url: e.target.value })} aria-label="url" />
          <button className="btn primary sm" data-test="api-send" disabled={busy} onClick={send}>
            <PlayIcon size={12} /> {busy ? (ar ? 'بيبعت…' : 'sending…') : (ar ? 'ابعت' : 'send')}
          </button>
        </div>

        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm" data-test="api-save" onClick={save}>{ar ? 'احفظ' : 'save'}</button>
          {active && <button className="btn sm ghost" onClick={() => remove(active)}><TrashIcon size={12} /> {ar ? 'امسح' : 'delete'}</button>}
          {active && <button className="btn sm ghost" onClick={compare}><DiffIcon size={12} /> {ar ? 'قارن آخر ردّين' : 'compare last two'}</button>}
          <span className="grow" />
          {resp && <span className={'chip ' + (statusTone(resp.status) === 'good' ? '' : 'tag')} dir="ltr">{resp.status || 'ERR'} · {resp.ms}ms</span>}
        </div>

        {error && <div className="card" style={{ borderColor: 'rgba(248,113,113,.5)', color: '#fca5a5' }} data-test="api-error">{error}</div>}

        <div className="field" style={{ margin: 0 }}>
          <label>{ar ? 'الهيدرز — سطر لكل واحد (Name: value)' : 'headers — one per line'}</label>
          <textarea className="textarea mono" dir="ltr" rows={3} data-test="api-headers" style={{ fontSize: 12.5 }} value={form.headers}
            onChange={(e) => setForm({ ...form, headers: e.target.value })} placeholder={'Accept: application/json\nAuthorization: Bearer …'} />
        </div>

        {form.method !== 'GET' && form.method !== 'HEAD' && (
          <div className="field" style={{ margin: 0 }}>
            <label>{ar ? 'محتوى الطلب' : 'request body'}</label>
            <textarea className="textarea mono" dir="ltr" rows={4} style={{ fontSize: 12.5 }} value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder='{"name":"test"}' />
          </div>
        )}

        {resp && (
          <div className="card" style={{ display: 'grid', gap: 6 }}>
            <div className="row" style={{ gap: 6 }}>
              <b className="grow">{ar ? 'الرد' : 'response'}</b>
              {looksJson(resp.body) && <span className="chip tag">JSON</span>}
              <button className="btn sm" onClick={() => copy(body, 'body')}>{copied === 'body' ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ' : 'copy'}</button>
            </div>
            <pre className="mono" dir="ltr" data-test="api-response" style={{ margin: 0, maxHeight: 300, overflow: 'auto', fontSize: 12, whiteSpace: 'pre-wrap' }}>{body || (ar ? '(الرد فاضي)' : '(empty)')}</pre>
          </div>
        )}

        {diff && (
          <div className="card" style={{ display: 'grid', gap: 5 }} data-test="api-diff">
            <b>{ar ? 'مقارنة الردّين' : 'response comparison'}</b>
            {diff.empty ? <span className="small muted">{ar ? 'محتاج ردّين محفوظين على الأقل لنفس الطلب' : 'needs two saved responses'}</span> : (
              <>
                <span className="small">{summaryLine(diff, lang)}</span>
                {diff.added.slice(0, 8).map((p) => <span key={'a' + p} className="small mono" dir="ltr" style={{ color: '#86efac' }}>+ {p}</span>)}
                {diff.removed.slice(0, 8).map((p) => <span key={'r' + p} className="small mono" dir="ltr" style={{ color: '#fca5a5' }}>− {p}</span>)}
                {diff.changed.slice(0, 8).map((c) => (
                  <span key={'c' + c.path} className="small mono" dir="ltr" style={{ color: '#fcd34d' }}>~ {c.path}: {JSON.stringify(c.from)} → {JSON.stringify(c.to)}</span>
                ))}
              </>
            )}
          </div>
        )}
        <div className="small muted">{ar ? 'التوكن والهيدرز بيتخزنوا في قاعدة البيانات المحلية على جهازك بس.' : 'Tokens and headers stay in the local database on this device.'}</div>
      </div>
    </div>
  )
}
