import React from 'react'
import { clampPos } from '../desk.js'
import ExternalGlyph from '../ExternalGlyph.jsx'

// The icon grid: grouped tiles, free-position tiles, drag to place, double
// click to open, right click for the tile menu.
export default function DesktopIcons({ groups, freeApps, lang, t, selected, drag, setDrag, onSelect, onOpen, onMenu, onMove, onOpenPanel, onToggleGroup, emptyText }) {
  const wrapRef = React.useRef(null)

  const startDrag = (e, a) => {
    if (e.button !== 0) return
    const wrap = wrapRef.current
    if (!wrap) return
    const rect = e.currentTarget.getBoundingClientRect()
    const wrapRect = wrap.getBoundingClientRect()
    const base = { x: rect.left - wrapRect.left + wrap.scrollLeft, y: rect.top - wrapRect.top + wrap.scrollTop }
    const sx = e.clientX, sy = e.clientY
    let moved = false
    const move = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy
      if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return
      moved = true
      setDrag({ id: a.id, dx, dy })
    }
    const up = (ev) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDrag(null)
      if (!moved) return
      const p = clampPos(base.x + (ev.clientX - sx), base.y + (ev.clientY - sy), {
        width: wrap.clientWidth, height: Math.max(wrap.clientHeight, wrap.scrollHeight), tileW: 104, tileH: 114,
      })
      onMove(a.id, p.x, p.y)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const renderTile = (a, style) => (
    <button key={a.id}
      className={'icon-tile' + (selected === a.id ? ' selected' : '') + (drag && drag.id === a.id ? ' dragging' : '')}
      style={drag && drag.id === a.id ? { ...(style || {}), transform: 'translate(' + drag.dx + 'px, ' + drag.dy + 'px)', zIndex: 60 } : style}
      data-app={a.id}
      onPointerDown={(e) => startDrag(e, a)}
      onDoubleClick={() => onOpen(a)}
      onClick={(e) => { e.stopPropagation(); onSelect(a.id) }}
      onContextMenu={(e) => { e.stopPropagation(); onMenu(e, a) }}>
      {a.external ? <ExternalGlyph app={a} /> : <span className={'icon-glyph ' + a.grad}><a.Icon size={27} /></span>}
      <span className="icon-label">{a.external ? a.title : t(a.nameKey)}</span>
    </button>
  )

  return (
    <div className="icons-wrap" ref={wrapRef}>
      {groups.map((g) => (
        <React.Fragment key={g.cat}>
          <button className="desk-group" data-group={g.cat} aria-expanded={!g.closed}
            onClick={(e) => { e.stopPropagation(); onToggleGroup(g.cat) }}>
            {g.closed ? '▸' : '▾'} {g.label} <span className="muted">({g.list.length})</span>
          </button>
          {!g.closed && g.list.map((a) => renderTile(a))}
        </React.Fragment>
      ))}
      {freeApps.map((a) => renderTile(a, { position: 'absolute', left: a.pos.x, top: a.pos.y, margin: 0 }))}
      {!groups.length && !freeApps.length && (
        <div className="desk-group" style={{ cursor: 'pointer' }} onClick={onOpenPanel}>{emptyText}</div>
      )}
    </div>
  )
}
