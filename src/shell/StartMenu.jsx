import React from 'react'
import ExternalGlyph from '../ExternalGlyph.jsx'
import useBoxDrag from './useBoxDrag.js'

// The start menu is the same grid of boxes: type to narrow it, drag a box onto
// another to put it in that slot, and the order is shared with the desktop.
export default function StartMenu({ apps, onOpen, onOpenExternal, onReorder, t, lang }) {
  const [q, setQ] = React.useState('')
  const rootRef = React.useRef(null)
  const inputRef = React.useRef(null)
  const { drag, startDrag, swallowClick } = useBoxDrag({ rootRef, onReorder, itemSelector: '.start-item' })
  React.useEffect(() => { if (inputRef.current) inputRef.current.focus() }, [])

  const needle = q.trim().toLowerCase()
  const list = needle
    ? (apps || []).filter((a) => ((a.external ? a.title : t(a.nameKey)) || '').toLowerCase().includes(needle) || a.id.includes(needle))
    : (apps || [])

  return (
    <div className="start-menu" onClick={(e) => e.stopPropagation()}>
      <div className="row" style={{ gap: 6, marginBottom: 8 }}>
        <input ref={inputRef} className="input" data-test="start-search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder={lang === 'ar' ? 'اكتب اسم الأداة' : 'type a tool name'} aria-label={lang === 'ar' ? 'ابحث عن أداة' : 'find a tool'} />
        <h4 style={{ margin: 0 }}>{t('apps')}</h4>
      </div>
      <div className="start-grid" ref={rootRef}>
        {list.map((a) => {
          const active = drag && drag.id === a.id
          const target = drag && drag.overId === a.id
          return (
            <button key={a.id} className={'start-item' + (active ? ' dragging' : '') + (target ? ' drop-target' : '')}
              data-app={a.id} draggable={false}
              style={active ? { transform: 'translate(' + drag.dx + 'px, ' + drag.dy + 'px)', zIndex: 70 } : undefined}
              onPointerDown={(e) => startDrag(e, a.id)}
              onDragStart={(e) => e.preventDefault()}
              onClick={() => { if (swallowClick()) return; a.external ? onOpenExternal(a) : onOpen(a.id) }}>
              {a.external ? <ExternalGlyph app={a} size={20} /> : <span className={'icon-glyph ' + a.grad}><a.Icon size={20} /></span>}
              {a.external ? a.title : t(a.nameKey)}
            </button>
          )
        })}
        {!list.length && <div className="small muted" style={{ padding: 8 }}>{lang === 'ar' ? 'مفيش أداة بالاسم ده' : 'no tool by that name'}</div>}
      </div>
      <div className="start-foot">
        <span>{t('tagline')}</span>
        <span className="mono">SQLite · v1.1</span>
      </div>
    </div>
  )
}
