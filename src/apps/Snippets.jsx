import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { matches } from '../text.js'
import { PlusIcon, TrashIcon, CopyIcon, CheckIcon } from '../icons.jsx'

const LANGS = ['javascript', 'typescript', 'python', 'html', 'css', 'sql', 'bash', 'json', 'other']

import hljs from 'highlight.js/lib/common'
import { useContextMenu } from '../ctxmenu.jsx'
import { deleteRow } from '../undoBus.js'

const HLJS_LANG = { html: 'xml', other: '', bash: 'bash', json: 'json', sql: 'sql', css: 'css', python: 'python', typescript: 'typescript', javascript: 'javascript' }

function highlight(code, lang) {
  const src = String(code || '')
  if (!src.trim()) return ''
  const target = HLJS_LANG[lang] === undefined ? (lang || '') : HLJS_LANG[lang]
  try {
    if (target && hljs.getLanguage(target)) {
      return hljs.highlight(src, { language: target, ignoreIllegals: true }).value
    }
    return hljs.highlightAuto(src).value
  } catch (e) {
    return src.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  }
}

export default function Snippets() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [items, setItems] = React.useState([])
  const [q, setQ] = React.useState('')
  const [activeId, setActiveId] = React.useState(null)
  const [draft, setDraft] = React.useState({ title: '', lang: 'javascript', code: '', note: '' })
  const [copied, setCopied] = React.useState(false)
  const { open: openMenu } = useContextMenu()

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
    const gone = (items || []).find((r) => r.id === id)
    if (gone) deleteRow('snippets', gone, { refresh: load })
    else run('DELETE FROM snippets WHERE id = ?', [id])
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
            <div key={it.id} className={'note-row' + (it.id === activeId ? ' active' : '')} onClick={() => select(it)}
              onContextMenu={(e) => openMenu(e, [
                { label: ar ? 'نسخ الكود' : 'Copy code', onClick: async () => { try { await navigator.clipboard.writeText(it.code || '') } catch (err) {} } },
                { label: ar ? 'إنشاء نسخة' : 'Duplicate', onClick: () => {
                  run('INSERT INTO snippets (title, lang, code, note, created_at) VALUES (?,?,?,?,?)',
                    [(it.title || (ar ? 'بدون عنوان' : 'Untitled')) + ' — ' + (ar ? 'نسخة' : 'copy'), it.lang, it.code, it.note, nowISO()])
                  load()
                } },
                { sep: true },
                { label: ar ? 'حذف' : 'Delete', danger: true, onClick: () => remove(it.id) },
              ])}>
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
              <div className="code-edit">
                <pre className="code-hl code-view" aria-hidden="true" dangerouslySetInnerHTML={{ __html: (highlight(draft.code, draft.lang) || '') + '\n' }} />
                <textarea
                  className="code-input"
                  dir="ltr"
                  spellCheck={false}
                  value={draft.code}
                  placeholder="// code"
                  onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                  onScroll={(e) => {
                    const hl = e.currentTarget.previousSibling
                    if (hl) { hl.scrollTop = e.currentTarget.scrollTop; hl.scrollLeft = e.currentTarget.scrollLeft }
                  }}
                />
              </div>
              <b className="small">{ar ? 'المعاينة' : 'Preview'}</b>
              <pre className="code-view" dir="ltr" dangerouslySetInnerHTML={{ __html: highlight(draft.code, draft.lang) || '&nbsp;' }} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
