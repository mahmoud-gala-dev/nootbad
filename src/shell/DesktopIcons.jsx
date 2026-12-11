import React from 'react'
import ExternalGlyph from '../ExternalGlyph.jsx'

// One grid of boxes. Every tool has its own visible box, dragging a box onto
// another puts it in that slot and the rest shift along, so two boxes never
// share a place. The order is saved by the caller.
export default function DesktopIcons({ apps, lang, t, selected, onSelect, onOpen, onMenu, onReorder, onOpenPanel, emptyText }) {
  const [dragId, setDragId] = React.useState(null)
  const [overId, setOverId] = React.useState(null)
  const overRef = React.useRef(null)
  const list = apps || []

  const startDrag = (e, a) => {
    if (e.button !== 0) return
    const sx = e.clientX
    const sy = e.clientY
    let moved = false
    setDragId(a.id)
    const move = (ev) => {
      if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 6) return
      moved = true
      const el = document.elementFromPoint(ev.clientX, ev.clientY)
      const tile = el && el.closest ? el.closest('.icon-tile') : null
      const id = tile ? tile.getAttribute('data-app') : null
      const next = id && id !== a.id ? id : null
      overRef.current = next
      setOverId(next)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      if (moved && overRef.current) onReorder(a.id, overRef.current)
      overRef.current = null
      setDragId(null)
      setOverId(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  if (!list.length) {
    return (
      <div className="icon-grid">
        <div className="desk-group" style={{ cursor: 'pointer' }} onClick={onOpenPanel}>{emptyText}</div>
      </div>
    )
  }

  return (
    <div className="icon-grid" data-test="icon-grid">
      {list.map((a) => (
        <button key={a.id}
          className={'icon-tile' + (selected === a.id ? ' selected' : '') + (dragId === a.id ? ' dragging' : '') + (overId === a.id ? ' over' : '')}
          data-app={a.id}
          aria-label={a.external ? a.title : t(a.nameKey)}
          onPointerDown={(e) => startDrag(e, a)}
          onDoubleClick={() => onOpen(a)}
          onClick={(e) => { e.stopPropagation(); onSelect(a.id) }}
          onContextMenu={(e) => { e.stopPropagation(); onMenu(e, a) }}>
          {a.external ? <ExternalGlyph app={a} /> : <span className={'icon-glyph ' + a.grad}><a.Icon size={27} /></span>}
          <span className="icon-label">{a.external ? a.title : t(a.nameKey)}</span>
        </button>
      ))}
    </div>
  )
}
