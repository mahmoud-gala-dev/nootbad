// Hit testing for dragging a box onto another box. A drop that lands in the gap
// between two boxes still counts for the nearest one, so a drag is never lost.

export function boxRects(elements) {
  return Array.from(elements || []).map((el) => {
    const r = el.getBoundingClientRect()
    return { id: el.getAttribute('data-app'), left: r.left, top: r.top, right: r.right, bottom: r.bottom, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }
  })
}

export function targetAt(x, y, rects, { maxDistance = 140 } = {}) {
  for (const r of rects || []) {
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return r.id
  }
  let best = null
  let bestD = Infinity
  for (const r of rects || []) {
    const d = (r.cx - x) * (r.cx - x) + (r.cy - y) * (r.cy - y)
    if (d < bestD) { bestD = d; best = r.id }
  }
  return bestD <= maxDistance * maxDistance ? best : null
}

export const DRAG_THRESHOLD = 5

export function passedThreshold(dx, dy, threshold = DRAG_THRESHOLD) {
  return Math.abs(dx) + Math.abs(dy) >= threshold
}
