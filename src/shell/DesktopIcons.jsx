import React from 'react'
import ExternalGlyph from '../ExternalGlyph.jsx'
import useBoxDrag from './useBoxDrag.js'

// One grid of boxes. Every tool has its own visible box; dragging a box lifts
// it with the pointer and drops it into the slot of the box it was released on,
// and the rest shift along, so two boxes never share a place.
export default function DesktopIcons({ apps, lang, t, selected, onSelect, onOpen, onMenu, onReorder, onOpenPanel, emptyText }) {
  const rootRef = React.useRef(null)
  const { drag, startDrag, swallowClick } = useBoxDrag({ rootRef, onReorder })
  const list = apps || []

  if (!list.length) {
    return (
      <div className="icon-grid">
        <div className="desk-group" style={{ cursor: 'pointer' }} onClick={onOpenPanel}>{emptyText}</div>
      </div>
    )
  }

  return (
    <div className="icon-grid" data-test="icon-grid" ref={rootRef}>
      {list.map((a) => {
        const active = drag && drag.id === a.id
        const target = drag && drag.overId === a.id
        return (
          <button key={a.id}
            className={'icon-tile' + (selected === a.id ? ' selected' : '') + (active ? ' dragging' : '') + (target ? ' drop-target' : '')}
            data-app={a.id}
            draggable={false}
            aria-label={a.external ? a.title : t(a.nameKey)}
            style={active ? { transform: 'translate(' + drag.dx + 'px, ' + drag.dy + 'px) scale(1.04)', zIndex: 70 } : undefined}
            onPointerDown={(e) => startDrag(e, a.id)}
            onDragStart={(e) => e.preventDefault()}
            onDoubleClick={() => onOpen(a)}
            onClick={(e) => { e.stopPropagation(); if (swallowClick()) return; onSelect(a.id) }}
            onContextMenu={(e) => { e.stopPropagation(); onMenu(e, a) }}>
            {a.external ? <ExternalGlyph app={a} /> : <span className={'icon-glyph ' + a.grad}><a.Icon size={27} /></span>}
            <span className="icon-label">{a.external ? a.title : t(a.nameKey)}</span>
          </button>
        )
      })}
    </div>
  )
}
