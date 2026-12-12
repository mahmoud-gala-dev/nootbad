// Free placement on a desktop grid: a box goes to the cell it was dropped on,
// gaps are allowed, two boxes never share a cell, and cells covered by the
// clock widget are never used.

export const CELL_W = 108
export const CELL_H = 118
export const CELL_GAP = 10
export const CELL_PAD = 14

export function gridMetrics(width, { cellW = CELL_W, gap = CELL_GAP, pad = CELL_PAD } = {}) {
  const usable = Math.max(cellW, width - pad * 2)
  const cols = Math.max(1, Math.floor((usable + gap) / (cellW + gap)))
  return { cols, cellW, cellH: CELL_H, gap, pad }
}

export function cellFromPoint(x, y, { cols, cellW = CELL_W, cellH = CELL_H, gap = CELL_GAP, pad = CELL_PAD, originX = 0, originY = 0 }) {
  const col = Math.floor((x - originX - pad) / (cellW + gap))
  const row = Math.floor((y - originY - pad) / (cellH + gap))
  return { c: Math.max(0, Math.min(cols - 1, col)), r: Math.max(0, row) }
}

export function cellBox(c, r, { cellW = CELL_W, cellH = CELL_H, gap = CELL_GAP, pad = CELL_PAD }) {
  return { left: pad + c * (cellW + gap), top: pad + r * (cellH + gap), width: cellW, height: cellH }
}

export function blockedCells(rect, metrics, origin = { x: 0, y: 0 }) {
  if (!rect || !rect.width) return []
  const out = []
  const { cols, cellW, cellH, gap, pad } = metrics
  const first = cellFromPoint(rect.left, rect.top, { ...metrics, originX: origin.x, originY: origin.y })
  const last = cellFromPoint(rect.left + rect.width, rect.top + rect.height, { ...metrics, originX: origin.x, originY: origin.y })
  for (let r = first.r; r <= last.r; r++) {
    for (let c = first.c; c <= Math.min(cols - 1, last.c); c++) out.push({ c, r })
  }
  return out
}

export function cellKey(c, r) {
  return c + ':' + r
}

// The nearest free cell to the one that was aimed at. First it slides along the
// same row (so a box dropped on a taken cell moves beside it), then it searches
// ring by ring. Blocked cells (the clock widget) are never chosen.
export function nearestFreeCell(target, { cols, rows = 40, taken = [], blocked = [] }) {
  const used = new Set([...(taken || []).map((p) => cellKey(p.c, p.r)), ...(blocked || []).map((p) => cellKey(p.c, p.r))])
  const startC = Math.max(0, Math.min(cols - 1, target.c))
  const startR = Math.max(0, target.r)
  const free = (c, r) => c >= 0 && c < cols && r >= 0 && r < rows && !used.has(cellKey(c, r))
  if (free(startC, startR)) return { c: startC, r: startR }

  for (let step = 1; step < cols; step++) {
    const left = startC - step
    const right = startC + step
    if (free(left, startR)) return { c: left, r: startR }
    if (free(right, startR)) return { c: right, r: startR }
  }

  for (let ring = 1; ring <= Math.max(cols, rows); ring++) {
    const candidates = []
    for (let dc = -ring; dc <= ring; dc++) {
      for (let dr = -ring; dr <= ring; dr++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring) continue
        const c = startC + dc
        const r = startR + dr
        if (!free(c, r)) continue
        candidates.push({ c, r, d: dc * dc + dr * dr })
      }
    }
    if (candidates.length) {
      candidates.sort((a, b) => a.d - b.d || a.r - b.r || a.c - b.c)
      return { c: candidates[0].c, r: candidates[0].r }
    }
  }
  return { c: startC, r: startR }
}

// Gives every app a cell: the one it was saved in when that is still free,
// otherwise the first free cell, so nothing ever overlaps and old layouts heal.
export function assignCells(ids, stored = {}, { cols, rows = 40, blocked = [] }) {
  const taken = []
  const out = {}
  const blockedSet = new Set((blocked || []).map((p) => cellKey(p.c, p.r)))
  const free = (c, r) => !blockedSet.has(cellKey(c, r)) && !taken.some((p) => p.c === c && p.r === r)
  for (const id of ids) {
    const want = stored[id]
    if (want && Number.isFinite(want.c) && Number.isFinite(want.r) && want.c >= 0 && want.c < cols && want.r >= 0 && free(want.c, want.r)) {
      out[id] = { c: want.c, r: want.r }
      taken.push(out[id])
      continue
    }
    let placed = null
    for (let r = 0; r < rows && !placed; r++) {
      for (let c = 0; c < cols && !placed; c++) {
        if (free(c, r)) placed = { c, r }
      }
    }
    out[id] = placed || { c: 0, r: 0 }
    taken.push(out[id])
  }
  return out
}
