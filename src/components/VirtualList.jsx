import React from 'react'
import { windowRange, shouldVirtualize } from '../virtual.js'

// A list that only puts the visible rows in the page. Row height is measured
// from the first rendered row, so it stays correct when the styles change.
export default function VirtualList({ items, render, gap = 0, className = '', style, overscan = 6, threshold = 60 }) {
  const ref = React.useRef(null)
  const [pitch, setPitch] = React.useState(0)
  const [scrollTop, setScrollTop] = React.useState(0)
  const [viewport, setViewport] = React.useState(600)
  const list = items || []

  const measure = React.useCallback(() => {
    const box = ref.current
    if (!box) return
    const first = box.firstElementChild
    if (first && first.offsetHeight) setPitch(first.offsetHeight + gap)
    if (box.clientHeight) setViewport(box.clientHeight)
  }, [gap])

  React.useEffect(() => { measure() }, [measure, list.length])
  React.useEffect(() => {
    const box = ref.current
    if (!box || typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(() => { if (box.clientHeight) setViewport(box.clientHeight); measure() })
    ro.observe(box)
    return () => ro.disconnect()
  }, [measure])

  const virtual = shouldVirtualize(list.length, threshold) && pitch > 0

  if (!virtual) {
    return (
      <div ref={ref} className={className} style={style}>
        {list.map((item, i) => <React.Fragment key={item && item.id != null ? item.id : i}>{render(item, i)}</React.Fragment>)}
      </div>
    )
  }

  const range = windowRange({ scrollTop, viewport, rowHeight: pitch, count: list.length, overscan })
  return (
    <div ref={ref} className={className} style={{ ...style, overflow: 'auto' }}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)} data-virtual="1" data-rows={range.end - range.start}>
      <div style={{ height: range.total, position: 'relative' }}>
        <div style={{ transform: 'translateY(' + range.top + 'px)' }}>
          {list.slice(range.start, range.end).map((item, i) => (
            <React.Fragment key={item && item.id != null ? item.id : range.start + i}>{render(item, range.start + i)}</React.Fragment>
          ))}
        </div>
      </div>
    </div>
  )
}
