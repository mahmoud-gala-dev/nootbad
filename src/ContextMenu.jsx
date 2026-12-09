import React from 'react'
import { useContextMenu } from './ctxmenu.jsx'

// A small reusable context menu. Items: { label, icon, onClick, danger, kbd, sep }
// Keyboard: opens at the pointer, arrow keys move, Enter runs, Esc closes.
export default function ContextMenu() {
  const { state, close, run } = useContextMenu()
  const ref = React.useRef(null)
  const [idx, setIdx] = React.useState(0)

  const items = React.useMemo(() => (state.items || []).filter((i) => i && (i.sep || i.label)), [state.items])
  const selectable = React.useMemo(() => items.map((i, n) => (i.sep ? -1 : n)).filter((n) => n >= 0), [items])

  React.useEffect(() => {
    if (!state.open) return
    setIdx(selectable.length ? selectable[0] : -1)
    const t = setTimeout(() => {
      const el = ref.current && ref.current.querySelector('.ctx-item')
      if (el) el.focus()
    }, 10)
    return () => clearTimeout(t)
  }, [state.open, state.x, state.y])

  React.useEffect(() => {
    if (!state.open) return
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) close() }
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        if (!selectable.length) return
        const at = selectable.indexOf(idx)
        const next = e.key === 'ArrowDown'
          ? selectable[(at + 1 + selectable.length) % selectable.length]
          : selectable[(at - 1 + selectable.length) % selectable.length]
        setIdx(next)
        const el = ref.current && ref.current.querySelectorAll('.ctx-item')[selectable.indexOf(next)]
        if (el) el.focus()
      }
      if (e.key === 'Enter' || e.key === ' ') {
        const item = items[idx]
        if (item && !item.sep) { e.preventDefault(); run(item) }
      }
    }
    const onScroll = () => close()
    window.addEventListener('mousedown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', onScroll)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('mousedown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', onScroll)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [state.open, idx, items, selectable, close, run])

  if (!state.open) return null

  const W = 210
  const H = items.length * 36 + 12
  const x = Math.min(state.x, window.innerWidth - W - 8)
  const y = Math.min(state.y, window.innerHeight - H - 8)

  return (
    <div className="ctx-menu" ref={ref} role="menu" aria-label="context menu" style={{ left: Math.max(6, x), top: Math.max(6, y) }} onContextMenu={(e) => e.preventDefault()}>
      {items.map((item, n) => item.sep
        ? <div className="ctx-sep" key={'s' + n} />
        : (
          <button
            key={item.label + n}
            role="menuitem"
            className={'ctx-item' + (item.danger ? ' danger' : '')}
            tabIndex={-1}
            onMouseEnter={() => setIdx(n)}
            onClick={() => run(item)}
          >
            {item.icon ? <item.icon size={14} /> : <span style={{ width: 14 }} />}
            <span className="grow">{item.label}</span>
            {item.kbd ? <span className="ctx-kbd" dir="ltr">{item.kbd}</span> : null}
          </button>
        ))}
    </div>
  )
}
