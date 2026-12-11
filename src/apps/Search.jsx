import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, one } from '../db.js'
import { SearchIcon, NotepadIcon, ImageIcon, LinkIcon, FilmIcon, MicIcon, SparkIcon, CalcIcon, ClockIcon, WrenchIcon, GridIcon } from '../icons.jsx'
import { formatBytes, formatTime } from '../recorder.js'
import { fmtShort } from '../fmt.js'
import { matches } from '../text.js'
import AskPanel from './AskPanel.jsx'

const KINDS = ['note', 'audio', 'screen', 'image', 'link', 'prompt', 'snippet', 'ask', 'error', 'idea', 'project', 'hours', 'session', 'focus']

export default function Search() {
  const { t, openItem, lang } = useApp()
  const [q, setQ] = React.useState('')
  const [scope, setScope] = React.useState('all')
  const [sel, setSel] = React.useState(0)
  const [askMode, setAskMode] = React.useState(false)
  const [asked, setAsked] = React.useState('')
  const listRef = React.useRef(null)

  const results = React.useMemo(() => {
    const query = q.trim()
    if (!query) return []
    const out = []
    const hit = (s) => matches(s, q)
    if (scope === 'all' || scope === 'notes') {
      for (const n of all('SELECT * FROM notes ORDER BY updated_at DESC')) {
        if (hit(n.title) || hit(n.body) || hit(n.tags) || hit(n.folder)) {
          out.push({
            kind: 'note', id: n.id, app: 'notepad', Icon: NotepadIcon,
            title: n.title || t('untitled'),
            sub: (n.folder ? n.folder + ' · ' : '') + (n.body || '').replace(/\s+/g, ' ').slice(0, 110),
            meta: fmtShort(n.updated_at), where: [n.title, n.body, n.tags, n.folder].some((x) => hit(x)) ? 'text' : '',
          })
        }
      }
    }
    if (scope === 'all' || scope === 'media') {
      for (const m of all("SELECT * FROM media WHERE kind != 'image' ORDER BY id DESC")) {
        const inTranscript = hit(m.transcript)
        if (hit(m.name) || hit(m.note) || hit(m.tags) || inTranscript) {
          out.push({
            kind: m.kind, id: m.id, app: m.kind === 'audio' ? 'audio' : 'screen',
            Icon: m.kind === 'audio' ? MicIcon : FilmIcon,
            title: m.name || t('untitled'),
            sub: inTranscript && m.transcript ? (lang === 'ar' ? 'من النص: ' : 'transcript: ') + m.transcript.slice(0, 110) : (m.note || ''),
            meta: (m.duration ? formatTime(m.duration) + ' · ' : '') + formatBytes(m.size),
            inTranscript,
          })
        }
      }
    }
    if (scope === 'all' || scope === 'images') {
      for (const m of all("SELECT * FROM media WHERE kind = 'image' ORDER BY id DESC")) {
        const inOcr = hit(m.ocr)
        if (hit(m.name) || hit(m.note) || hit(m.tags) || inOcr) {
          out.push({
            kind: 'image', id: m.id, app: 'images', Icon: ImageIcon,
            title: m.name || t('untitled'),
            sub: inOcr && m.ocr ? (lang === 'ar' ? 'من نص الصورة: ' : 'from image text: ') + m.ocr.replace(/\s+/g, ' ').slice(0, 90) : [m.note, m.tags].filter(Boolean).join(' · '),
            meta: formatBytes(m.size),
            inOcr,
          })
        }
      }
    }
    if (scope === 'all' || scope === 'links') {
      for (const l of all('SELECT * FROM links ORDER BY id DESC')) {
        const inSnapshot = hit(l.snapshot)
        if (hit(l.title) || hit(l.url) || hit(l.tags) || hit(l.note) || hit(l.category) || inSnapshot) {
          out.push({
            kind: 'link', id: l.id, app: 'links', Icon: LinkIcon,
            title: l.title || l.url,
            sub: (l.note || l.url) + (l.category ? ' · ' + l.category : ''),
            meta: l.platform, inSnapshot,
          })
        }
      }
    }
    if (scope === 'all' || scope === 'prompts') {
      for (const p of all('SELECT * FROM prompts ORDER BY id DESC')) {
        if (hit(p.title) || hit(p.body) || hit(p.tags)) {
          out.push({
            kind: 'prompt', id: p.id, app: 'prompts', Icon: SparkIcon,
            title: p.title || t('untitled'),
            sub: (p.body || '').replace(/\s+/g, ' ').slice(0, 110),
            meta: (p.uses || 0) + (lang === 'ar' ? ' استخدام' : ' uses'),
          })
        }
      }
    }
    if (scope === 'all' || scope === 'snippets') {
      for (const s of all('SELECT * FROM snippets ORDER BY id DESC')) {
        if (hit(s.title) || hit(s.code) || hit(s.note) || hit(s.lang)) {
          out.push({
            kind: 'snippet', id: s.id, app: 'snippets', Icon: NotepadIcon,
            title: s.title || t('untitled'),
            sub: (s.code || s.note || '').replace(/\s+/g, ' ').slice(0, 110),
            meta: s.lang || '',
          })
        }
      }
    }
    if (scope === 'all' || scope === 'ask' || scope === 'archived') {
      for (const a of all('SELECT * FROM ask_cards ORDER BY id DESC')) {
        const archived = !!a.archived
        if (scope === 'archived' && !archived) continue
        if (scope !== 'archived' && archived && scope !== 'all') continue
        if (hit(a.title) || hit(a.body) || hit(a.tags) || hit(a.folder)) {
          out.push({
            kind: 'ask', id: a.id, app: 'ask', Icon: NotepadIcon,
            title: a.title || (a.body || '').split('\n')[0].slice(0, 48) || t('untitled'),
            sub: a.title ? (a.body || '').replace(/\s+/g, ' ').slice(0, 110) : [a.folder, a.tags].filter(Boolean).join(' · ') || (lang === 'ar' ? 'بطاقة نصية' : 'text card'),
            meta: (archived ? (lang === 'ar' ? 'مؤرشف · ' : 'archived · ') : '') + (a.folder || a.tags || ''),
          })
        }
      }
    }
    if (scope === 'all' || scope === 'error') {
      for (const e of all('SELECT * FROM error_entries ORDER BY updated_at DESC')) {
        if (hit(e.error) || hit(e.solution) || hit(e.tags) || hit(e.context)) {
          out.push({
            kind: 'error', id: e.id, app: 'errors', Icon: WrenchIcon,
            title: (e.error || '').split('\n')[0].slice(0, 70) || (lang === 'ar' ? 'خطأ' : 'error'),
            sub: (e.solution || '').replace(/\s+/g, ' ').slice(0, 110) || (lang === 'ar' ? 'من غير حل' : 'no fix'),
            meta: e.solved ? (lang === 'ar' ? 'محلول' : 'solved') : (lang === 'ar' ? 'معلّق' : 'open'),
          })
        }
      }
    }
    if (scope === 'all' || scope === 'idea') {
      for (const i of all('SELECT * FROM ideas ORDER BY created_at DESC')) {
        if (hit(i.text) || hit(i.tags)) {
          out.push({
            kind: 'idea', id: i.id, app: 'ideas', Icon: SparkIcon,
            title: (i.text || '').slice(0, 70),
            sub: i.kind === 'task' ? (lang === 'ar' ? 'مهمة' : 'task') : (lang === 'ar' ? 'فكرة' : 'idea'),
            meta: i.status === 'done' ? (lang === 'ar' ? 'منجز' : 'done') : i.status === 'later' ? (lang === 'ar' ? 'مؤجل' : 'later') : (lang === 'ar' ? 'جديد' : 'new'),
          })
        }
      }
    }
    if (scope === 'all' || scope === 'project') {
      for (const p of all('SELECT * FROM projects ORDER BY updated_at DESC')) {
        const items = all('SELECT * FROM project_items WHERE project_id = ?', [p.id])
        const blob = [p.name, ...items.map((i) => i.text + ' ' + i.url)].join(' ')
        if (hit(blob)) {
          out.push({
            kind: 'project', id: p.id, app: 'projects', Icon: GridIcon,
            title: p.name || (lang === 'ar' ? 'مشروع' : 'project'),
            sub: items.filter((i) => !i.done).map((i) => i.text || i.url).filter(Boolean).slice(0, 2).join(' · ') || (lang === 'ar' ? 'مفيش عناصر' : 'no items'),
            meta: p.status === 'active' ? (lang === 'ar' ? 'شغّال' : 'active') : p.status === 'paused' ? (lang === 'ar' ? 'متوقف' : 'paused') : (lang === 'ar' ? 'خلص' : 'done'),
          })
        }
      }
    }
    if (scope === 'all' || scope === 'focus') {
      const ftasks = all('SELECT * FROM focus_tasks')
      for (const t of ftasks) {
        if (hit(t.title)) {
          out.push({
            kind: 'focus', id: 'task-' + t.id, app: 'focus', Icon: ClockIcon,
            title: t.title || (lang === 'ar' ? 'مهمة تركيز' : 'focus task'),
            sub: lang === 'ar' ? 'مهمة تركيز' : 'focus task',
            meta: t.done ? (lang === 'ar' ? 'خلصت' : 'done') : (lang === 'ar' ? 'مفتوحة' : 'open'),
          })
        }
      }
      const fname = (id) => (ftasks.find((t) => t.id === Number(id)) || {}).title || ''
      for (const f of all('SELECT * FROM focus_sessions ORDER BY started_at DESC LIMIT 400')) {
        const title = fname(f.task_id) || (lang === 'ar' ? 'جلسة بدون مهمة' : 'session')
        const day = (f.started_at || '').slice(0, 10)
        if (hit(title) || hit(day)) {
          out.push({
            kind: 'focus', id: f.id, app: 'focus', Icon: ClockIcon,
            title,
            sub: day + ' · ' + fmtShort(f.started_at),
            meta: Math.round((f.seconds || 0) / 60) + (lang === 'ar' ? ' د' : 'm'),
          })
        }
      }
    }
    if (scope === 'all' || scope === 'hours') {
      for (const h of all('SELECT * FROM work_hours ORDER BY day DESC, id DESC')) {
        if (hit(h.task) || hit(h.day) || hit(h.start) || hit(h.finish)) {
          out.push({
            kind: 'hours', id: h.id, app: 'hours', Icon: CalcIcon,
            title: h.task || (lang === 'ar' ? 'مهمة' : 'task'),
            sub: h.day + ' · ' + h.start + '–' + h.finish,
            meta: fmtShort(h.created_at),
          })
        }
      }
    }
    if (scope === 'all' || scope === 'sessions') {
      // A session is found by its own name or by anything filed inside it.
      for (const s of all('SELECT * FROM sessions ORDER BY id DESC')) {
        const items = all('SELECT * FROM session_items WHERE session_id = ?', [s.id])
        const titles = []
        for (const it of items) {
          const row = it.kind === 'note' ? one('SELECT title, body FROM notes WHERE id = ?', [it.item_id])
            : it.kind === 'link' ? one('SELECT title, url FROM links WHERE id = ?', [it.item_id])
              : one('SELECT name, note FROM media WHERE id = ?', [it.item_id])
          if (row) titles.push(row.title || row.url || row.name || row.note || row.body || '')
        }
        if (hit(s.title) || titles.some((x) => hit(x))) {
          out.push({
            kind: 'session', id: s.id, app: 'sessions', Icon: ClockIcon,
            title: s.title || (lang === 'ar' ? 'جلسة بدون اسم' : 'Untitled session'),
            sub: titles.filter(Boolean).slice(0, 3).join(' · ') || (lang === 'ar' ? 'جلسة فاضية' : 'empty session'),
            meta: items.length + (lang === 'ar' ? ' عنصر' : ' items'),
          })
        }
      }
    }
    return out
  }, [q, scope, t, lang])

  const groups = React.useMemo(() => {
    const map = {}
    for (const r of results) (map[r.kind] = map[r.kind] || []).push(r)
    return KINDS.filter((k) => map[k] && map[k].length).map((k) => [k, map[k]])
  }, [results])

  const flat = React.useMemo(() => groups.flatMap(([, list]) => list), [groups])

  React.useEffect(() => { setSel(0) }, [q, scope])
  React.useEffect(() => {
    const el = listRef.current && listRef.current.querySelector('.result-row.sel')
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' })
  }, [sel])

  const open = (r) => r && openItem(r.app, r)

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((i) => Math.min(flat.length - 1, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((i) => Math.max(0, i - 1)) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (askMode) setAsked(q.trim())
      else open(flat[sel])
    }
    else if (e.key === 'Escape') { if (q) { e.stopPropagation(); setQ('') } }
  }

  const kindLabel = { note: t('notepad'), image: t('images'), audio: t('audio'), screen: t('screen'), link: t('links'), prompt: t('prompts'), snippet: t('snippets'), hours: t('hours'), session: t('sessions'), ask: t('ask'), error: t('errorBank'), idea: t('ideas'), project: t('projects'), focus: t('focus') }
  let idx = -1

  return (
    <div className="pane grow">
      <div className="pad" style={{ borderBottom: '1px solid var(--border)', display: 'grid', gap: 8 }}>
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', insetInlineStart: 11, top: 11, color: 'var(--muted)' }}><SearchIcon size={17} /></span>
          <input autoFocus className="input search-input" style={{ paddingInlineStart: 34, fontSize: 15, padding: '11px 14px' }}
            placeholder={lang === 'ar' ? 'ابحث في الملاحظات والتسجيلات ونصوصها والروابط والصور…' : 'Search notes, recordings, transcripts, links, images…'}
            value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} />
        </div>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
          {[['all', t('all')], ['notes', t('notepad')], ['media', lang === 'ar' ? 'التسجيلات' : 'Recordings'], ['images', t('images')], ['links', t('linksShort')], ['prompts', t('prompts')], ['snippets', t('snippets')], ['hours', t('hours')], ['sessions', t('sessions')], ['ask', t('ask')], ['archived', lang === 'ar' ? 'المؤرشف' : 'archive'], ['error', t('errorBank')], ['idea', t('ideas')], ['project', t('projects')], ['focus', t('focus')]].map(([k, label]) => (
            <button key={k} className={'chip' + (scope === k ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', opacity: scope === k ? 1 : .65 }}
              onClick={() => setScope(k)}>{label}</button>
          ))}
          <button className={'chip' + (askMode ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}
            onClick={() => { setAskMode(!askMode); setAsked('') }} title={lang === 'ar' ? 'اسأل نوتباد' : 'Ask Nootbad'}>
            <SparkIcon size={12} /> {lang === 'ar' ? 'اسأل نوتباد' : 'Ask'}
          </button>
          <span className="grow" />
          <span className="search-hint">{lang === 'ar' ? '↑↓ تنقل · Enter يفتح' : '↑↓ move · Enter opens'}</span>
          <span className="small muted">{results.length} {t('items')}</span>
        </div>
      </div>

      <div className="grow scroll pad" ref={listRef}>
        {askMode && <AskPanel question={asked} />}
        {askMode && <div className="small muted" style={{ margin: '6px 0 10px' }}>{lang === 'ar' ? 'ولسه دي نتايج البحث العادية:' : 'Plain search results:'}</div>}
        {!q.trim() && (
          <div className="empty">
            <SearchIcon size={30} />
            <span>{lang === 'ar' ? 'اكتب كلمة وهتلاقيها في كل الأدوات' : 'Type a word to search every tool'}</span>
            <span className="small">{lang === 'ar' ? 'Ctrl+K يفتح البحث من أي مكان' : 'Ctrl+K opens search anywhere'}</span>
          </div>
        )}
        {q.trim() && results.length === 0 && <div className="empty"><SearchIcon size={26} /><span>{lang === 'ar' ? 'مفيش نتائج' : 'No results'}</span></div>}
        {groups.map(([kind, list]) => (
          <div key={kind} style={{ marginBottom: 14 }}>
            <div className="small muted" style={{ marginBottom: 6 }}>{kindLabel[kind] || kind} ({list.length})</div>
            <div style={{ display: 'grid', gap: 6 }}>
              {list.map((r) => {
                idx += 1
                const i = idx
                return (
                  <button key={kind + '-' + r.id} className={'result-row' + (sel === i ? ' sel' : '')}
                    onMouseEnter={() => setSel(i)} onClick={() => open(r)}>
                    <span className="iconbtn" style={{ border: 0 }}><r.Icon size={15} /></span>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <div className="res-title">{r.title}</div>
                      <div className="res-sub">{r.sub}</div>
                    </span>
                    <span className="small muted mono" dir="ltr">{r.meta}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
