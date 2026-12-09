import React from 'react'
import { useApp } from '../ctx.jsx'
import { all } from '../db.js'
import { SearchIcon, NotepadIcon, ImageIcon, LinkIcon, FilmIcon, MicIcon, TagIcon } from '../icons.jsx'
import { formatBytes, formatTime } from '../recorder.js'
import { fmtShort } from '../fmt.js'

export default function Search() {
  const { t, openItem, lang } = useApp()
  const [q, setQ] = React.useState('')
  const [scope, setScope] = React.useState('all')

  const results = React.useMemo(() => {
    const query = q.trim().toLowerCase()
    if (!query) return []
    const out = []
    if (scope === 'all' || scope === 'notes') {
      for (const n of all('SELECT * FROM notes ORDER BY updated_at DESC')) {
        if ((n.title + ' ' + n.body + ' ' + n.tags + ' ' + (n.folder || '')).toLowerCase().includes(query)) {
          out.push({ kind: 'note', id: n.id, title: n.title || t('untitled'), sub: (n.folder ? n.folder + ' · ' : '') + n.body.slice(0, 90), meta: fmtShort(n.updated_at), Icon: NotepadIcon })
        }
      }
    }
    if (scope === 'all' || scope === 'media') {
      for (const m of all("SELECT * FROM media ORDER BY id DESC")) {
        const hay = (m.name + ' ' + m.note + ' ' + m.tags + ' ' + (m.transcript || '')).toLowerCase()
        if (hay.includes(query)) {
          out.push({
            kind: m.kind, id: m.id, title: m.name || t('untitled'),
            sub: m.note || m.transcript || '',
            meta: m.duration ? formatTime(m.duration) + ' · ' + formatBytes(m.size) : formatBytes(m.size),
            Icon: m.kind === 'image' ? ImageIcon : m.kind === 'audio' ? MicIcon : FilmIcon,
          })
        }
      }
    }
    if (scope === 'all' || scope === 'links') {
      for (const l of all('SELECT * FROM links ORDER BY id DESC')) {
        if ((l.title + ' ' + l.url + ' ' + l.tags + ' ' + l.note + ' ' + (l.category || '')).toLowerCase().includes(query)) {
          out.push({ kind: 'link', id: l.id, title: l.title || l.url, sub: l.note || l.url, meta: l.platform, Icon: LinkIcon })
        }
      }
    }
    return out
  }, [q, scope, t])

  const groups = results.reduce((acc, r) => { (acc[r.kind] = acc[r.kind] || []).push(r); return acc }, {})
  const kindLabel = { note: t('notepad'), image: t('images'), audio: t('audio'), screen: t('screen'), link: t('links') }

  return (
    <div className="pane grow">
      <div className="pad" style={{ borderBottom: '1px solid var(--border)', display: 'grid', gap: 8 }}>
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', insetInlineStart: 11, top: 11, color: 'var(--muted)' }}><SearchIcon size={17} /></span>
          <input autoFocus className="input search-input" style={{ paddingInlineStart: 34, fontSize: 15, padding: '11px 14px', paddingInlineStart: 34 }}
            placeholder={lang === 'ar' ? 'ابحث في كل حاجة: ملاحظات، صور، روابط، تسجيلات…' : 'Search everything…'}
            value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {[['all', t('all')], ['notes', t('notepad')], ['media', t('savedItems')], ['links', t('linksShort')]].map(([k, label]) => (
            <button key={k} className={'chip' + (scope === k ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', opacity: scope === k ? 1 : .65 }}
              onClick={() => setScope(k)}>{label}</button>
          ))}
          <span className="grow" />
          <span className="small muted">{results.length} {t('items')}</span>
        </div>
      </div>

      <div className="grow scroll pad">
        {!q.trim() && (
          <div className="empty">
            <SearchIcon size={30} />
            <span>{lang === 'ar' ? 'اكتب كلمة وهتلاقيها في كل الأدوات' : 'Type a word to search every tool'}</span>
            <span className="small">{lang === 'ar' ? 'Ctrl+K يفتح البحث من أي مكان' : 'Ctrl+K opens search anywhere'}</span>
          </div>
        )}
        {q.trim() && results.length === 0 && <div className="empty"><SearchIcon size={26} /><span>{lang === 'ar' ? 'مفيش نتائج' : 'No results'}</span></div>}
        {Object.entries(groups).map(([kind, list]) => (
          <div key={kind} style={{ marginBottom: 14 }}>
            <div className="small muted" style={{ marginBottom: 6 }}>{kindLabel[kind] || kind} ({list.length})</div>
            <div style={{ display: 'grid', gap: 6 }}>
              {list.map((r) => (
                <button key={kind + r.id} className="result-row" onClick={() => openItem(r.kind === 'note' ? 'notepad' : r.kind === 'link' ? 'links' : r.kind === 'image' ? 'images' : r.kind === 'audio' ? 'audio' : 'screen', r)}>
                  <span className="iconbtn" style={{ border: 0 }}><r.Icon size={15} /></span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <div className="res-title">{r.title}</div>
                    <div className="res-sub">{r.sub}</div>
                  </span>
                  <span className="small muted mono" dir="ltr">{r.meta}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
