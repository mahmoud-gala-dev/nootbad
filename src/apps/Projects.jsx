import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { filterProjects, projectItems, projectProgress, projectStatusLabel, nextProjectStatus, hostOf } from '../miniapps.js'
import { PlusIcon, TrashIcon, CheckIcon, ExternalIcon, LinkIcon, NotepadIcon, GridIcon } from '../icons.jsx'
import { deleteRow } from '../undoBus.js'

export default function Projects() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [projects, setProjects] = React.useState([])
  const [items, setItems] = React.useState([])
  const [activeId, setActiveId] = React.useState(null)
  const [name, setName] = React.useState('')
  const [noteText, setNoteText] = React.useState('')
  const [linkUrl, setLinkUrl] = React.useState('')
  const [linkLabel, setLinkLabel] = React.useState('')
  const [q, setQ] = React.useState('')

  const load = React.useCallback(() => {
    const rows = all('SELECT * FROM projects ORDER BY updated_at DESC')
    setProjects(rows)
    setItems(all('SELECT * FROM project_items ORDER BY id'))
    if (rows.length && !rows.some((p) => p.id === activeId)) setActiveId(rows[0].id)
    return rows
  }, [activeId])
  React.useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const touch = (id) => run('UPDATE projects SET updated_at = ? WHERE id = ?', [nowISO(), id])

  const addProject = () => {
    const n = name.trim()
    if (!n) return
    run('INSERT INTO projects (name, status, created_at, updated_at) VALUES (?,?,?,?)', [n, 'active', nowISO(), nowISO()])
    setName('')
    const rows = load()
    if (rows.length) setActiveId(rows[0].id)
  }

  const cycleStatus = (p) => { run('UPDATE projects SET status = ?, updated_at = ? WHERE id = ?', [nextProjectStatus(p.status), nowISO(), p.id]); load() }
  const delProject = (id) => { run('DELETE FROM project_items WHERE project_id = ?', [id]); run('DELETE FROM projects WHERE id = ?', [id]); load() }
  const rename = (p, value) => { run('UPDATE projects SET name = ?, updated_at = ? WHERE id = ?', [value, nowISO(), p.id]); load() }

  const addNote = () => {
    const t = noteText.trim()
    if (!t || !activeId) return
    run('INSERT INTO project_items (project_id, kind, text, url, done, created_at) VALUES (?,?,?,?,?,?)', [activeId, 'note', t, '', 0, nowISO()])
    setNoteText(''); touch(activeId); load()
  }
  const addLink = () => {
    const u = linkUrl.trim()
    if (!u || !activeId) return
    run('INSERT INTO project_items (project_id, kind, text, url, done, created_at) VALUES (?,?,?,?,?,?)', [activeId, 'link', linkLabel.trim(), u, 0, nowISO()])
    setLinkUrl(''); setLinkLabel(''); touch(activeId); load()
  }
  const toggleItem = (it) => { run('UPDATE project_items SET done = ? WHERE id = ?', [it.done ? 0 : 1, it.id]); load() }
  const delItem = (id) => { const row = (items || []).find((i) => i.id === id); if (row) deleteRow('project_items', row, { refresh: load }) }

  const shown = filterProjects(projects, { query: q })
  const active = projects.find((p) => p.id === activeId) || null
  const activeItems = active ? projectItems(items, active.id) : { notes: [], links: [] }
  const progress = active ? projectProgress(items, active.id) : { total: 0, done: 0, open: 0 }

  return (
    <div className="pane grow" style={{ display: 'grid', gridTemplateColumns: '210px 1fr', minHeight: 0 }}>
      <div className="scroll" style={{ borderInlineEnd: '1px solid var(--border)', padding: 8, display: 'grid', gap: 6, alignContent: 'start' }}>
        <div className="row" style={{ gap: 4 }}>
          <input className="input" data-test="project-name" style={{ padding: '4px 8px', fontSize: 12 }} value={name}
            onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addProject() }}
            placeholder={ar ? 'مشروع جديد' : 'new project'} />
          <button className="btn sm" data-test="project-add" onClick={addProject}><PlusIcon size={12} /></button>
        </div>
        <input className="input" style={{ padding: '3px 8px', fontSize: 12 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={ar ? 'بحث' : 'search'} />
        {shown.map((p) => {
          const pr = projectProgress(items, p.id)
          return (
            <button key={p.id} className={'result-row' + (p.id === activeId ? ' sel' : '')} onClick={() => setActiveId(p.id)} style={{ padding: '6px 8px' }}>
              <span className="grow" style={{ minWidth: 0, textAlign: 'start' }}>
                <div className="res-title" style={{ fontSize: 12.5 }}>{p.name}</div>
                <div className="res-sub" style={{ fontSize: 11 }}>{projectStatusLabel(p.status, lang)} · {pr.open} {ar ? 'مفتوح' : 'open'}</div>
              </span>
            </button>
          )
        })}
        {!projects.length && <div className="small muted">{ar ? 'مفيش مشاريع لسه.' : 'No projects yet.'}</div>}
      </div>

      <div className="scroll" style={{ padding: 10, display: 'grid', gap: 10, alignContent: 'start' }}>
        {!active && <div className="empty"><GridIcon size={26} /><span>{ar ? 'اختار مشروع أو اعمل واحد' : 'Pick or create a project'}</span></div>}
        {active && (
          <>
            <div className="row" style={{ gap: 6 }}>
              <input className="input grow" data-test="project-title" value={active.name} onChange={(e) => rename(active, e.target.value)} style={{ fontWeight: 600 }} />
              <button className="btn sm" onClick={() => cycleStatus(active)}>{projectStatusLabel(active.status, lang)}</button>
              <button className="iconbtn" title={ar ? 'حذف المشروع' : 'delete project'} onClick={() => delProject(active.id)}><TrashIcon size={13} /></button>
            </div>
            <div className="small muted">{progress.done}/{progress.total} {ar ? 'خلص' : 'done'}</div>

            <div className="row" style={{ gap: 6 }}>
              <input className="input grow" data-test="project-note" value={noteText} onChange={(e) => setNoteText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') addNote() }} placeholder={ar ? 'ملاحظة على المشروع' : 'project note'} />
              <button className="btn sm" data-test="project-note-add" onClick={addNote}><PlusIcon size={12} /> {ar ? 'ملاحظة' : 'note'}</button>
            </div>

            {activeItems.notes.map((n) => (
              <div key={n.id} className="row" style={{ gap: 6, borderBottom: '1px dashed var(--border)', paddingBottom: 4 }}>
                <button className="iconbtn" onClick={() => toggleItem(n)}>
                  {n.done ? <CheckIcon size={12} /> : <span style={{ width: 12, height: 12, border: '1px solid var(--border-strong)', borderRadius: 4, display: 'inline-block' }} />}
                </button>
                <span className="grow" style={{ fontSize: 13, textDecoration: n.done ? 'line-through' : 'none', opacity: n.done ? .6 : 1 }}>{n.text}</span>
                <button className="iconbtn" onClick={() => delItem(n.id)}><TrashIcon size={12} /></button>
              </div>
            ))}

            <div className="row" style={{ gap: 6, marginTop: 4 }}>
              <input className="input" style={{ width: 110, padding: '4px 8px', fontSize: 12 }} value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} placeholder={ar ? 'اسم الرابط' : 'label'} />
              <input className="input grow" data-test="project-link" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') addLink() }} placeholder="https://…" dir="ltr" style={{ fontSize: 12 }} />
              <button className="btn sm" data-test="project-link-add" onClick={addLink}><LinkIcon size={12} /> {ar ? 'رابط' : 'link'}</button>
            </div>
            {activeItems.links.map((l) => (
              <div key={l.id} className="row" style={{ gap: 6, borderBottom: '1px dashed var(--border)', paddingBottom: 4 }}>
                <button className="iconbtn" onClick={() => toggleItem(l)}>
                  {l.done ? <CheckIcon size={12} /> : <span style={{ width: 12, height: 12, border: '1px solid var(--border-strong)', borderRadius: 4, display: 'inline-block' }} />}
                </button>
                <span className="grow" style={{ fontSize: 13, minWidth: 0 }}>
                  <span style={{ opacity: l.done ? .6 : 1 }}>{l.text || hostOf(l.url) || l.url}</span>
                  {l.text ? <span className="small muted" dir="ltr"> · {hostOf(l.url)}</span> : null}
                </span>
                <a className="iconbtn" href={l.url} target="_blank" rel="noreferrer" title={ar ? 'افتح' : 'open'}><ExternalIcon size={12} /></a>
                <button className="iconbtn" onClick={() => delItem(l.id)}><TrashIcon size={12} /></button>
              </div>
            ))}
            {!activeItems.notes.length && !activeItems.links.length && (
              <div className="small muted"><NotepadIcon size={12} /> {ar ? 'المشروع فاضي — ضيف ملاحظة أو رابط.' : 'Empty project.'}</div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
