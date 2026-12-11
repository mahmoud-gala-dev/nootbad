import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, one } from '../db.js'
import { SearchIcon, NotepadIcon, ImageIcon, LinkIcon, FilmIcon, MicIcon, SparkIcon, CalcIcon, ClockIcon } from '../icons.jsx'
import { formatBytes, formatTime } from '../recorder.js'
import { fmtShort } from '../fmt.js'
import { matches } from '../text.js'
import AskPanel from './AskPanel.jsx'

const KINDS = ['note', 'audio', 'screen', 'image', 'link', 'prompt', 'snippet', 'ask', 'hours', 'session']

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
    if (scope === 'all' || scope === 'ask') {
      for (const a of all('SELECT * FROM ask_cards WHERE archived = 0 ORDER BY id DESC')) {
        if (hit(a.title) || hit(a.body) || hit(a.tags) || hit(a.folder)) {
          out.push({
            kind: 'ask', id: a.id, app: 'ask', Icon: NotepadIcon,
            title: a.title || (a.body || '').split('\n')[0].slice(0, 48) || t('untitled'),
            sub: (a.body || '').replace(/\s+/g, ' ').slice(0, 110),
            meta: a.folder || a.tags || '',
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

  const kindLabel = { note: t('notepad'), image: t('images'), audio: t('audio'), screen: t('screen'), link: t('links'), prompt: t('prompts'), snippet: t('snippets'), hours: t('hours'), session: t('sessions'), ask: t('ask') }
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
          {[['all', t('all')], ['notes', t('notepad')], ['media', lang === 'ar' ? 'التسجيلات' : 'Recordings'], ['images', t('images')], ['links', t('linksShort')], ['prompts', t('prompts')], ['snippets', t('snippets')], ['hours', t('hours')], ['sessions', t('sessions')], ['ask', t('ask')]].map(([k, label]) => (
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
