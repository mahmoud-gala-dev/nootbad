// Desktop layout: where each icon sits, which apps are hidden, and the
// background. Pure helpers so the rules can be tested without a browser.

export const GRADIENTS = {
  dusk: 'linear-gradient(160deg,#0b1224 0%,#1b2a4a 45%,#2b1f4a 100%)',
  ocean: 'linear-gradient(160deg,#04121f 0%,#0e2b46 55%,#12455c 100%)',
  forest: 'linear-gradient(160deg,#06170f 0%,#123326 55%,#1c4a33 100%)',
  ember: 'linear-gradient(160deg,#2a0f1f 0%,#4a1b2e 55%,#7a2f34 100%)',
  graphite: 'linear-gradient(160deg,#0c0d10 0%,#191b21 55%,#24272f 100%)',
  sand: 'linear-gradient(160deg,#f6efe4 0%,#e8dcc8 55%,#d9c9ae 100%)',
}

export const SOLIDS = ['#0b1224', '#101826', '#161616', '#1d2a35', '#2b2136', '#12312a', '#f4f1ea', '#e9eef5']

export function emptyLayout() {
  return { pos: {}, hidden: [], closed: [], order: [], cells: {} }
}

export function parseLayout(raw) {
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw || {}
    const pos = {}
    for (const [id, p] of Object.entries(v.pos || {})) {
      if (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))) pos[id] = { x: Math.max(0, Math.round(Number(p.x))), y: Math.max(0, Math.round(Number(p.y))) }
    }
    const hidden = Array.isArray(v.hidden) ? v.hidden.filter((x) => typeof x === 'string') : []
    // groups folded shut on the desktop, so a crowded desk stays readable
    const closed = Array.isArray(v.closed) ? v.closed.filter((x) => typeof x === 'string') : []
    // the order the boxes sit in on the desktop and in the start menu
    const order = Array.isArray(v.order) ? v.order.filter((x) => typeof x === 'string') : []
    // free placement: the cell each box sits in on the desktop grid
    const cells = {}
    for (const [id, p] of Object.entries(v.cells || {})) {
      if (!p) continue
      const c = Number(p.c)
      const r = Number(p.r)
      if (Number.isFinite(c) && Number.isFinite(r) && c >= 0 && r >= 0) cells[id] = { c: Math.round(c), r: Math.round(r) }
    }
    return { pos, hidden: [...new Set(hidden)], closed: [...new Set(closed)], order: [...new Set(order)], cells }
  } catch (e) {
    return emptyLayout()
  }
}

export function serializeLayout(layout) {
  const l = parseLayout(layout)
  return JSON.stringify(l)
}

export function withPos(layout, id, x, y) {
  const l = parseLayout(layout)
  return { ...l, pos: { ...l.pos, [id]: { x: Math.max(0, Math.round(Number(x) || 0)), y: Math.max(0, Math.round(Number(y) || 0)) } } }
}

export function resetPositions(layout) {
  return { ...parseLayout(layout), pos: {} }
}

export function toggleHidden(layout, id) {
  const l = parseLayout(layout)
  const hidden = l.hidden.includes(id) ? l.hidden.filter((x) => x !== id) : [...l.hidden, id]
  return { ...l, hidden }
}

// Drag one box onto another: the dragged one takes that slot and everything
// between them shifts, so no box ever lands on top of another.
export function withOrder(layout, fromId, toId, allIds = []) {
  const l = parseLayout(layout)
  if (typeof fromId !== 'string' || typeof toId !== 'string') return l
  if (!fromId || !toId || fromId === toId) return l
  // start from the whole grid, not just the two boxes being dragged, so the
  // rest of the boxes never jump when the first drag happens
  const order = l.order.length ? [...l.order] : [...(allIds || [])]
  for (const id of allIds || []) if (!order.includes(id)) order.push(id)
  if (!order.includes(fromId)) order.push(fromId)
  if (!order.includes(toId)) order.push(toId)
  const target = order.indexOf(toId)
  order.splice(order.indexOf(fromId), 1)
  order.splice(Math.max(0, Math.min(order.length, target)), 0, fromId)
  return { ...l, order }
}

// Store a whole grid placement at once, so the boxes that did not move keep the
// cells they were already showing.
export function withCells(layout, cells) {
  const l = parseLayout(layout)
  const next = {}
  for (const [id, p] of Object.entries(cells || {})) {
    const c = Number(p && p.c)
    const r = Number(p && p.r)
    if (Number.isFinite(c) && Number.isFinite(r) && c >= 0 && r >= 0) next[id] = { c: Math.round(c), r: Math.round(r) }
  }
  return { ...l, cells: next }
}

// Put a box in a cell of the free grid.
export function withCell(layout, id, c, r) {
  const l = parseLayout(layout)
  if (typeof id !== 'string' || !Number.isFinite(Number(c)) || !Number.isFinite(Number(r))) return l
  return { ...l, cells: { ...l.cells, [id]: { c: Math.max(0, Math.round(Number(c))), r: Math.max(0, Math.round(Number(r))) } } }
}

// Move a box one slot earlier or later, for the menu and the keyboard.
export function moveBy(layout, id, delta, allIds = []) {
  const l = parseLayout(layout)
  if (typeof id !== 'string') return l
  const order = l.order.length ? [...l.order] : [...allIds]
  if (!order.includes(id)) order.push(id)
  const from = order.indexOf(id)
  const to = Math.max(0, Math.min(order.length - 1, from + delta))
  if (to === from) return l
  order.splice(from, 1)
  order.splice(to, 0, id)
  return { ...l, order }
}

export function applyOrder(list, order) {
  const rows = list || []
  const seq = Array.isArray(order) ? order : []
  if (!seq.length) return rows
  const rank = new Map(seq.map((id, i) => [id, i]))
  return rows
    .map((row, i) => ({ row, i, r: rank.has(row.id) ? rank.get(row.id) : 1000 + i }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.row)
}

export function toggleGroup(layout, cat) {
  const l = parseLayout(layout)
  const closed = l.closed.includes(cat) ? l.closed.filter((x) => x !== cat) : [...l.closed, cat]
  return { ...l, closed }
}

export function isGroupClosed(layout, cat) {
  return parseLayout(layout).closed.includes(cat)
}

export function isHidden(layout, id) {
  return parseLayout(layout).hidden.includes(id)
}

// Keep a tile fully on the desk, whatever the window size.
export function clampPos(x, y, { width = 0, height = 0, tileW = 104, tileH = 114 } = {}) {
  const maxX = Math.max(0, width - tileW)
  const maxY = Math.max(0, height - tileH)
  return { x: Math.min(Math.max(0, Math.round(x)), maxX), y: Math.min(Math.max(0, Math.round(y)), maxY) }
}

export function parseWallpaper(raw) {
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw || 'null') : raw
    if (!v || !v.kind) return null
    if (v.kind === 'gradient' && GRADIENTS[v.value]) return { kind: 'gradient', value: v.value }
    if (v.kind === 'color' && /^#[0-9a-f]{6}$/i.test(String(v.value))) return { kind: 'color', value: v.value }
    if (v.kind === 'image' && v.key) return { kind: 'image', key: String(v.key) }
    return null
  } catch (e) {
    return null
  }
}

// The inline style for the desktop element.
export function wallpaperCss(wallpaper, imageUrl = '') {
  const w = parseWallpaper(wallpaper)
  if (!w) return undefined
  if (w.kind === 'gradient') return { background: GRADIENTS[w.value] }
  if (w.kind === 'color') return { background: w.value }
  if (w.kind === 'image' && imageUrl) return { backgroundColor: '#0b1224', backgroundImage: 'url("' + imageUrl + '")', backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }
  return undefined
}
