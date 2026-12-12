import React from 'react'
import { boxRects, targetAt, passedThreshold } from '../drag.js'

// One drag behaviour for every grid of boxes (desktop and start menu).
// The listeners sit on window, not on the box: React re-renders the grid when
// the order changes, and a box that moves in the DOM loses its pointer capture,
// which used to kill every drag after the first one.
export default function useBoxDrag({ rootRef, onReorder, itemSelector = '.icon-tile' }) {
  const [drag, setDrag] = React.useState(null)
  const suppress = React.useRef(false)
  const active = React.useRef(null)

  const startDrag = (e, id) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (active.current) active.current.abort()
    const root = rootRef.current
    const rects = boxRects(root ? root.querySelectorAll(itemSelector) : [])
    const startX = e.clientX
    const startY = e.clientY
    let moved = false
    let over = null

    const finish = (commit) => {
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', cancel, true)
      active.current = null
      setDrag(null)
      if (commit && moved && over) {
        suppress.current = true
        onReorder(id, over)
      }
      over = null
    }
    const move = (ev) => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!moved && !passedThreshold(dx, dy)) return
      moved = true
      const hit = targetAt(ev.clientX, ev.clientY, rects)
      over = hit && hit !== id ? hit : null
      setDrag({ id, dx, dy, overId: over })
    }
    const up = () => finish(true)
    const cancel = () => finish(false)

    active.current = { abort: () => finish(false) }
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', cancel, true)
  }

  React.useEffect(() => () => { if (active.current) active.current.abort() }, [])

  // true when this click is the tail of a drag and should be ignored
  const swallowClick = () => {
    if (!suppress.current) return false
    suppress.current = false
    return true
  }

  return { drag, startDrag, swallowClick }
}
