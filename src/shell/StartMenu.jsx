import React from 'react'
import ExternalGlyph from '../ExternalGlyph.jsx'

// The start menu doubles as the icon launcher: type a letter and the list
// narrows, so 40 tools still take one keystroke to reach.
export default function StartMenu({ apps, onOpen, onOpenExternal, t, lang }) {
  const [q, setQ] = React.useState('')
  const inputRef = React.useRef(null)
  React.useEffect(() => { if (inputRef.current) inputRef.current.focus() }, [])

  const needle = q.trim().toLowerCase()
  const list = needle
    ? apps.filter((a) => ((a.external ? a.title : t(a.nameKey)) || '').toLowerCase().includes(needle) || a.id.includes(needle))
    : apps

  return (
    <div className="start-menu" onClick={(e) => e.stopPropagation()}>
      <div className="row" style={{ gap: 6, marginBottom: 8 }}>
        <input ref={inputRef} className="input" data-test="start-search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder={lang === 'ar' ? 'اكتب اسم الأداة' : 'type a tool name'} aria-label={lang === 'ar' ? 'ابحث عن أداة' : 'find a tool'} />
        <h4 style={{ margin: 0 }}>{t('apps')}</h4>
      </div>
      <div className="start-grid">
        {list.map((a) => (
          <button key={a.id} className="start-item" onClick={() => (a.external ? onOpenExternal(a) : onOpen(a.id))}>
            {a.external ? <ExternalGlyph app={a} size={20} /> : <span className={'icon-glyph ' + a.grad}><a.Icon size={20} /></span>}
            {a.external ? a.title : t(a.nameKey)}
          </button>
        ))}
        {!list.length && <div className="small muted" style={{ padding: 8 }}>{lang === 'ar' ? 'مفيش أداة بالاسم ده' : 'no tool by that name'}</div>}
      </div>
      <div className="start-foot">
        <span>{t('tagline')}</span>
        <span className="mono">SQLite · v1.1</span>
      </div>
    </div>
  )
}
