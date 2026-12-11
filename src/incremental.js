// For lists whose rows differ in height (big cards), render a first chunk and
// grow it as the reader approaches the end instead of measuring heights.

export const CHUNK = 40

export function initialCount(total, step = CHUNK) {
  return Math.min(Math.max(0, Number(total) || 0), step)
}

export function nextCount(shown, total, step = CHUNK) {
  const t = Math.max(0, Number(total) || 0)
  return Math.min(t, Math.max(0, Number(shown) || 0) + step)
}

export function nearBottom({ scrollTop = 0, scrollHeight = 0, clientHeight = 0 }, slack = 240) {
  if (!scrollHeight) return false
  return scrollTop + clientHeight >= scrollHeight - slack
}

export function hasMore(shown, total) {
  return (Number(shown) || 0) < (Number(total) || 0)
}
