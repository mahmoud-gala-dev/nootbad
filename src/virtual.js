// Windowing maths for long lists: render only the rows that can be seen.

export const DEFAULT_ROW = 64
export const DEFAULT_OVERSCAN = 6
export const VIRTUAL_AFTER = 60

export function windowRange({ scrollTop = 0, viewport = 600, rowHeight = DEFAULT_ROW, count = 0, overscan = DEFAULT_OVERSCAN } = {}) {
  const total = Math.max(0, Number(count) || 0)
  if (!(rowHeight > 0) || !total) return { start: 0, end: 0, top: 0, height: 0, total: 0, count: 0 }
  const first = Math.max(0, Math.floor((Number(scrollTop) || 0) / rowHeight))
  const perView = Math.max(1, Math.ceil((Number(viewport) || 0) / rowHeight))
  const start = Math.max(0, first - overscan)
  const end = Math.min(total, first + perView + overscan)
  return { start, end, top: start * rowHeight, height: (end - start) * rowHeight, total: total * rowHeight, count: total }
}

export function shouldVirtualize(count, threshold = VIRTUAL_AFTER) {
  return (Number(count) || 0) > threshold
}

export function sliceWindow(list, range) {
  const rows = list || []
  return rows.slice(range.start, range.end)
}
