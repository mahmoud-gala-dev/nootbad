// Window bookkeeping for the desktop shell, kept pure so it can be tested
// without a browser: open, focus, minimize, maximize, cycle, close.

export const BASE_Z = 10

export function topZ(wins) {
  return (wins || []).reduce((m, w) => Math.max(m, Number(w.z) || 0), BASE_Z)
}

export function nextZ(wins) {
  return topZ(wins) + 1
}

export function findWindow(wins, id) {
  return (wins || []).find((w) => w.id === id) || null
}

export function windowForApp(wins, appId) {
  return (wins || []).find((w) => w.appId === appId) || null
}

export function openWindow(wins, { id, appId, geom, z }) {
  const existing = windowForApp(wins, appId)
  if (existing) return focusWindow(wins, existing.id, z)
  const g = geom || {}
  return [...(wins || []), {
    id,
    appId,
    x: Number(g.x) || 24,
    y: Number(g.y) || 24,
    w: Number(g.w) || 820,
    h: Number(g.h) || 600,
    max: !!g.max,
    min: false,
    z: z == null ? nextZ(wins) : z,
  }]
}

export function focusWindow(wins, id, z) {
  const top = z == null ? nextZ(wins) : z
  return (wins || []).map((w) => (w.id === id ? { ...w, min: false, z: top } : w))
}

export function closeWindow(wins, id) {
  return (wins || []).filter((w) => w.id !== id)
}

export function minimizeWindow(wins, id) {
  return (wins || []).map((w) => (w.id === id ? { ...w, min: true } : w))
}

export function toggleMaximize(wins, id, z) {
  const top = z == null ? nextZ(wins) : z
  return (wins || []).map((w) => (w.id === id ? { ...w, max: !w.max, min: false, z: top } : w))
}

// Show desktop hides every window; pressing it again brings them all back.
export function toggleShowDesktop(wins) {
  const list = wins || []
  const allMin = list.length > 0 && list.every((w) => w.min)
  return list.map((w) => ({ ...w, min: !allMin }))
}

// Alt+Tab: bring the window that has been in the background the longest to the
// front, ignoring minimized ones.
export function cycleTarget(wins) {
  const visible = (wins || []).filter((w) => !w.min)
  if (visible.length < 2) return null
  return [...visible].sort((a, b) => (a.z || 0) - (b.z || 0))[0].id
}

export function visibleCount(wins) {
  return (wins || []).filter((w) => !w.min).length
}

export function geometryKey(appId) {
  return 'nootbad.geom.' + appId
}

export function clampGeom(g, { width = 1440, height = 900 } = {}) {
  const w = Math.max(300, Math.min(Number(g.w) || 820, width))
  const h = Math.max(220, Math.min(Number(g.h) || 600, height))
  const x = Math.max(-w + 160, Math.min(Number(g.x) || 0, width - 160))
  const y = Math.max(0, Math.min(Number(g.y) || 0, height - 120))
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
}
