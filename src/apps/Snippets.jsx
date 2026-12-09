import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { matches } from '../text.js'
import { PlusIcon, TrashIcon, CopyIcon, CheckIcon } from '../icons.jsx'

const LANGS = ['javascript', 'typescript', 'python', 'html', 'css', 'sql', 'bash', 'json', 'other']

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const KW = {
  javascript: 'const let var function return if else for while import from export class new await async try catch true false null',
  typescript: 'const let var function return if else for while import from export class new await async try catch interface type true false null',
  json: 'true false null',
  css: '',
  python: 'def return if elif else for while import from class try except with as None True False lambda',
  sql: 'SELECT FROM WHERE INSERT INTO VALUES UPDATE SET DELETE JOIN LEFT RIGHT GROUP BY ORDER LIMIT CREATE TABLE PRIMARY KEY AND OR',
  bash: 'echo cd ls cp mv rm sudo export if then fi for do done',
}

function hlPlain(text, kwRe) {
  const e = esc(text)
  if (!kwRe) return e
  return e.replace(kwRe, '<span class="tk-k">$1</span>')
}

function highlight(code, lang) {
  const words = (KW[lang] || '').split(' ').filter(Boolean)
  const kwRe = words.length ? new RegExp('\\b(' + words.join('|') + ')\\b', lang === 'sql' ? 'gi' : 'g') : null
  const tokRe = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`)/g
  let out = ''
  let last = 0
  let m
  const src = String(code || '')
  while ((m = tokRe.exec(src))) {
    out += hlPlain(src.slice(last, m.index), kwRe)
    const t = m[0]
    const cls = /^(\/\/|#|\/\*)/.test(t) ? 'tk-c' : 'tk-s'
    out += '<span class="' + cls + '">' + esc(t) + '</span>'
    last = m.index + t.length
  }
  out += hlPlain(src.slice(last), kwRe)
  return out
}

export default function Snippets() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [items, setItems] = React.useState([])
  const [q, setQ] = React.useState('')
  const [activeId, setActiveId] = React.useState(null)
  const [draft, setDraft] = React.useState({ title: '', lang: 'javascript', code: '', note: '' })
  const [copied, setCopied] = React.useState(false)

  const load = () => { const rows = all('SELECT * FROM snippets ORDER BY id DESC'); setItems(rows); return rows }
  React.useEffect(() => { const rows = load(); if (rows && rows.length) select(rows[0]) }, [])
  const select = (row) => { setActiveId(row.id); setDraft({ title: row.title, lang: row.lang || 'javascript', code: row.code, note: row.note }) }
  const save = () => {
    if (!activeId) return
    run('UPDATE snippets SET title = ?, lang = ?, code = ?, note = ? WHERE id = ?', [draft.title, draft.lang, draft.code, draft.note, activeId])
    load()
  }
  React.useEffect(() => { if (!activeId) return; const t = setTimeout(save, 600); return () => clearTimeout(t) }, [draft, activeId])
  const create = () => {
    run('INSERT INTO snippets (title, lang, code, note, created_at) VALUES (?,?,?,?,?)', ['', 'javascript', '', '', nowISO()])
    const rows = load(); select(rows[0])
  }
  const remove = (id) => {
    if (!confirm(ar ? 'حذف الكود؟' : 'Delete snippet?')) return
    run('DELETE FROM snippets WHERE id = ?', [id])
    const rows = load()
    if (rows.length) select(rows[0]); else { setActiveId(null); setDraft({ title: '', lang: 'javascript', code: '', note: '' }) }
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(draft.code || ''); setCopied(true); setTimeout(() => setCopied(false), 1400) } catch (e) {}
  }
  const filtered = items.filter((it) => !q || matches(it.title + ' ' + it.code + ' ' + it.note + ' ' + it.lang, q))

  return (
    <div className="pane grow" style={{ display: 'grid', gridTemplateColumns: '240px 1fr', minHeight: 0 }}>
      <div style={{ borderInlineEnd: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className="pad" style={{ borderBottom: '1px solid var(--border)', display: 'grid', gap: 6 }}>
          <button className="btn primary" style={{ justifyContent: 'center' }} onClick={create}><PlusIcon size={14} /> {ar ? 'كود جديد' : 'New snippet'}</button>
          <input className="input" placeholder={ar ? 'بحث' : 'search'} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="grow scroll">
          {filtered.length === 0 && <div className="empty small">{ar ? 'مفيش أكواد' : 'no snippets'}</div>}
          {filtered.map((it) => (
            <div key={it.id} className={'note-row' + (it.id === activeId ? ' active' : '')} onClick={() => select(it)}>
              <div className="nm">{it.title || (ar ? 'بدون عنوان' : 'Untitled')}</div>
              <div className="small muted" dir="ltr">{it.lang}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="grow" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {!activeId ? (
          <div className="empty"><span>{ar ? 'أضف أول كود' : 'Add a snippet'}</span></div>
        ) : (
          <>
            <div className="pad" style={{ display: 'grid', gap: 8, borderBottom: '1px solid var(--border)' }}>
              <div className="row">
                <input className="input grow" placeholder={ar ? 'اسم الكود' : 'title'} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                <select className="input" style={{ width: 140 }} dir="ltr" value={draft.lang} onChange={(e) => setDraft({ ...draft, lang: e.target.value })}>
                  {LANGS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
                <button className="btn sm" onClick={copy}>{copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />} {ar ? 'نسخ' : 'Copy'}</button>
                <button className="iconbtn" onClick={() => remove(activeId)}><TrashIcon size={15} /></button>
              </div>
              <input className="input" placeholder={ar ? 'ملاحظة' : 'note'} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
            </div>
            <div className="grow scroll pad" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
              <textarea className="textarea mono" dir="ltr" rows={10} value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} placeholder="// code" />
              <b className="small">{ar ? 'المعاينة' : 'Preview'}</b>
              <pre className="code-view" dir="ltr" dangerouslySetInnerHTML={{ __html: highlight(draft.code, draft.lang) || '&nbsp;' }} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
