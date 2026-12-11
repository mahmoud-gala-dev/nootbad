import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { matches } from '../text.js'
import { PlusIcon, TrashIcon, CopyIcon, SearchIcon, CheckIcon, SparkIcon } from '../icons.jsx'
import { deleteRow } from '../undoBus.js'
import VirtualList from '../components/VirtualList.jsx'

const varsOf = (body) => {
  const set = new Set()
  const re = /\{\{\s*([^}]+?)\s*\}\}/g
  let m
  while ((m = re.exec(body || ''))) set.add(m[1])
  return [...set]
}

export default function Prompts() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [items, setItems] = React.useState([])
  const [q, setQ] = React.useState('')
  const [activeId, setActiveId] = React.useState(null)
  const [draft, setDraft] = React.useState({ title: '', body: '', tags: '' })
  const [vals, setVals] = React.useState({})
  const [copied, setCopied] = React.useState(false)

  const load = () => { const rows = all('SELECT * FROM prompts ORDER BY uses DESC, id DESC'); setItems(rows); return rows }
  React.useEffect(() => { const rows = load(); if (rows && rows.length) select(rows[0]) }, [])
  const select = (row) => { setActiveId(row.id); setDraft({ title: row.title, body: row.body, tags: row.tags }); setVals({}) }

  const save = () => {
    if (!activeId) return
    run('UPDATE prompts SET title = ?, body = ?, tags = ? WHERE id = ?', [draft.title, draft.body, draft.tags, activeId])
    load()
  }
  React.useEffect(() => {
    if (!activeId) return
    const t = setTimeout(save, 600)
    return () => clearTimeout(t)
  }, [draft, activeId])

  const create = () => {
    run('INSERT INTO prompts (title, body, tags, uses, created_at) VALUES (?,?,?,?,?)', ['', '', '', 0, nowISO()])
    const rows = load()
    select(rows[0])
  }
  const remove = (id) => {
    if (!confirm(ar ? 'حذف البرومبت؟' : 'Delete prompt?')) return
    const gone = (items || []).find((r) => r.id === id)
    if (gone) deleteRow('prompts', gone, { refresh: load })
    else run('DELETE FROM prompts WHERE id = ?', [id])
    const rows = load()
    if (rows.length) select(rows[0]); else { setActiveId(null); setDraft({ title: '', body: '', tags: '' }) }
  }

  const vars = varsOf(draft.body)
  const filled = (draft.body || '').replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, k) => (vals[k] || '').trim() || '{{' + k + '}}')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(filled)
      if (activeId) { run('UPDATE prompts SET uses = uses + 1 WHERE id = ?', [activeId]); load() }
      setCopied(true); setTimeout(() => setCopied(false), 1500)
    } catch (e) {}
  }

  const filtered = items.filter((it) => !q || matches(it.title + ' ' + it.body + ' ' + it.tags, q))

  return (
    <div className="pane grow" style={{ display: 'grid', gridTemplateColumns: '260px 1fr', minHeight: 0 }}>
      <div style={{ borderInlineEnd: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className="pad" style={{ borderBottom: '1px solid var(--border)', display: 'grid', gap: 6 }}>
          <div className="row">
            <button className="btn primary grow" style={{ justifyContent: 'center' }} onClick={create}><PlusIcon size={14} /> {ar ? 'برومبت جديد' : 'New prompt'}</button>
          </div>
          <input className="input" placeholder={ar ? 'بحث' : 'search'} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {filtered.length === 0 && <div className="empty small">{ar ? 'مفيش برومبتات' : 'no prompts'}</div>}
        <VirtualList className="grow scroll" items={filtered} gap={0} render={(it) => (
          <div className={'note-row' + (it.id === activeId ? ' active' : '')} onClick={() => select(it)}>
            <div className="nm">{it.title || (ar ? 'بدون عنوان' : 'Untitled')}</div>
            <div className="small muted">{it.uses} {ar ? 'استخدام' : 'uses'}</div>
          </div>
        )} />
      </div>
      <div className="grow" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {!activeId ? (
          <div className="empty"><SparkIcon size={28} /><span>{ar ? 'اعمل برومبت جديد وابدأ' : 'Create a prompt'}</span></div>
        ) : (
          <>
            <div className="pad" style={{ display: 'grid', gap: 8, borderBottom: '1px solid var(--border)' }}>
              <div className="row">
                <input className="input grow" placeholder={ar ? 'اسم البرومبت' : 'title'} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                <button className="iconbtn" onClick={() => remove(activeId)}><TrashIcon size={15} /></button>
              </div>
              <input className="input" placeholder={ar ? 'وسوم (بفاصلة)' : 'tags'} value={draft.tags} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} />
            </div>
            <div className="grow scroll pad" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
              <label className="small muted">{ar ? 'نص البرومبت — استخدم {{اسم}} لأي متغير' : 'Prompt text — use {{name}} for variables'}</label>
              <textarea className="textarea" rows={8} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
              {vars.length > 0 && (
                <div className="form-card" style={{ display: 'grid', gap: 8 }}>
                  <b className="small">{ar ? 'املأ المتغيرات' : 'Fill variables'}</b>
                  {vars.map((v) => (
                    <input key={v} className="input" placeholder={v} value={vals[v] || ''} onChange={(e) => setVals({ ...vals, [v]: e.target.value })} />
                  ))}
                </div>
              )}
              <div className="form-card" style={{ display: 'grid', gap: 8 }}>
                <div className="row">
                  <b className="small grow">{ar ? 'الجاهز للنسخ' : 'Ready to copy'}</b>
                  <button className="btn sm primary" onClick={copy}>{copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />} {copied ? (ar ? 'اتنسخ' : 'copied') : (ar ? 'نسخ' : 'Copy')}</button>
                </div>
                <pre className="prompt-preview">{filled || (ar ? 'لسه فاضي' : 'empty')}</pre>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
