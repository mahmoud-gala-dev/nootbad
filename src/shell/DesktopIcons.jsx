import React from 'react'
import ExternalGlyph from '../ExternalGlyph.jsx'
import { gridMetrics, cellFromPoint, cellBox, blockedCells, assignCells, nearestFreeCell, cellKey } from '../grid.js'

/** جهاز لمس فقط (موبايل/تابلت): الأيقونة بتفتح بلمسة واحدة بدل الدبل كليك */
function touchOnly() {
  return typeof window !== 'undefined' && !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches)
}

// A free grid: every box sits in a cell of its own. Dragging puts the box in the
// cell it was dropped on (gaps allowed), it slides to the nearest free cell when
// that one is taken, and the cells the clock widget covers are never used, so
// nothing ever overlaps anything.
export default function DesktopIcons({ apps, cells, lang, t, selected, onSelect, onOpen, onMenu, onPlace, onOpenPanel, emptyText }) {
  const wrapRef = React.useRef(null)
  const [metrics, setMetrics] = React.useState(() => gridMetrics(1200))
  const [blocked, setBlocked] = React.useState([])
  const [drag, setDrag] = React.useState(null)
  const suppress = React.useRef(false)
  const list = apps || []

  const measure = React.useCallback(() => {
    const wrap = wrapRef.current
    if (!wrap) return
    const next = gridMetrics(wrap.clientWidth || 1200)
    setMetrics(next)
    const widget = document.querySelector('.widget')
    if (widget && wrap.getBoundingClientRect) {
      const wr = wrap.getBoundingClientRect()
      const gr = widget.getBoundingClientRect()
      const rel = { left: wr.right - gr.right, top: gr.top - wr.top, width: gr.width, height: gr.height }
      setBlocked(blockedCells(rel, next))
    }
  }, [])

  React.useEffect(() => {
    measure()
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    const timer = setTimeout(measure, 400)
    return () => { window.removeEventListener('resize', onResize); clearTimeout(timer) }
  }, [measure])

  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl'
  const placed = React.useMemo(() => assignCells(list.map((a) => a.id), cells || {}, { cols: metrics.cols, blocked }), [list, cells, metrics.cols, blocked])
  const rows = Math.max(3, ...Object.values(placed).map((p) => p.r + 1), 1)

  const startDrag = (e, id) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const startX = e.clientX
    const startY = e.clientY
    let moved = false
    let cell = placed[id] || { c: 0, r: 0 }
    const wrap = wrapRef.current
    const origin = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0, right: 0 }

    const compute = (x, y) => {
      const px = rtl ? origin.right - x : x - origin.left
      const target = cellFromPoint(px, y - origin.top, { ...metrics })
      const taken = Object.entries(placed).filter(([other]) => other !== id).map(([, p]) => p)
      return nearestFreeCell(target, { cols: metrics.cols, taken, blocked, rows: rows + 6 })
    }

    const move = (ev) => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return
      moved = true
      cell = compute(ev.clientX, ev.clientY)
      setDrag({ id, dx, dy, cell })
    }
    const finish = (commit) => {
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', cancel, true)
      setDrag(null)
      if (commit && moved) {
        suppress.current = true
        onPlace({ ...placed, [id]: { c: cell.c, r: cell.r } })
      }
    }
    const up = () => finish(true)
    const cancel = () => finish(false)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', cancel, true)
  }

  if (!list.length) {
    return (
      <div className="icon-grid" ref={wrapRef}>
        <div className="desk-group" style={{ cursor: 'pointer' }} onClick={onOpenPanel}>{emptyText}</div>
      </div>
    )
  }

  const { cellW, cellH, gap, pad } = metrics

  return (
    <div className="icon-grid" ref={wrapRef} data-test="icon-grid"
      style={{ height: pad * 2 + rows * (cellH + gap), position: 'relative' }}>
      {list.map((a) => {
        const p = placed[a.id] || { c: 0, r: 0 }
        const active = drag && drag.id === a.id
        const box = cellBox(p.c, p.r, metrics)
        return (
          <button key={a.id}
            className={'icon-tile' + (selected === a.id ? ' selected' : '') + (active ? ' dragging' : '')}
            data-app={a.id}
            data-cell={cellKey(p.c, p.r)}
            draggable={false}
            aria-label={a.external ? a.title : t(a.nameKey)}
            style={{
              position: 'absolute',
              insetInlineStart: box.left,
              top: box.top,
              width: cellW,
              height: cellH,
              ...(active ? { transform: 'translate(' + drag.dx + 'px, ' + drag.dy + 'px) scale(1.04)', zIndex: 70 } : null),
            }}
            onPointerDown={(e) => startDrag(e, a.id)}
            onDragStart={(e) => e.preventDefault()}
            onDoubleClick={() => onOpen(a)}
            onClick={(e) => { e.stopPropagation(); if (suppress.current) { suppress.current = false; return } if (touchOnly()) { onOpen(a); return } onSelect(a.id) }}
            onContextMenu={(e) => { e.stopPropagation(); onMenu(e, a) }}>
            {a.external ? <ExternalGlyph app={a} /> : <span className={'icon-glyph ' + a.grad}><a.Icon size={27} /></span>}
            <span className="icon-label">{a.external ? a.title : t(a.nameKey)}</span>
          </button>
        )
      })}
      {drag && drag.cell && (
        <div className="drop-cell" data-test="drop-cell" style={{
          position: 'absolute',
          insetInlineStart: cellBox(drag.cell.c, drag.cell.r, metrics).left,
          top: cellBox(drag.cell.c, drag.cell.r, metrics).top,
          width: cellW,
          height: cellH,
        }} />
      )}
    </div>
  )
}
