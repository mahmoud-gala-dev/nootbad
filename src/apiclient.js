// API client logic: header text <-> pairs, request building, and a response
// comparison that says what actually changed between two calls.

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

export function validUrl(raw) {
  const s = String(raw || '').trim()
  if (!s) return false
  try {
    const u = new URL(s)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch (e) {
    return false
  }
}

// "Accept: application/json" per line. A line without a colon is reported
// instead of being silently dropped.
export function parseHeaders(text) {
  const pairs = []
  const bad = []
  for (const rawLine of String(text || '').split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    const at = line.indexOf(':')
    if (at < 1) { bad.push(line); continue }
    pairs.push([line.slice(0, at).trim(), line.slice(at + 1).trim()])
  }
  return { pairs, bad }
}

export function headersObject(pairs) {
  const out = {}
  for (const [k, v] of pairs || []) if (k) out[k] = v
  return out
}

export function formatHeaders(headers) {
  if (!headers) return ''
  if (Array.isArray(headers)) return headers.map(([k, v]) => k + ': ' + v).join('\n')
  return Object.keys(headers).map((k) => k + ': ' + headers[k]).join('\n')
}

export function buildRequest({ method = 'GET', url = '', headers = '', body = '' } = {}) {
  const clean = String(url || '').trim()
  if (!validUrl(clean)) return { ok: false, error: 'الرابط مش صحيح — لازم يبدأ بـ http أو https' }
  const m = String(method || 'GET').toUpperCase()
  if (!METHODS.includes(m)) return { ok: false, error: 'الطريقة مش معروفة: ' + method }
  const { pairs, bad } = parseHeaders(headers)
  if (bad.length) return { ok: false, error: 'هيدر غلط: ' + bad[0] }
  const hasBody = !(m === 'GET' || m === 'HEAD')
  return { ok: true, request: { method: m, url: clean, headers: headersObject(pairs), body: hasBody ? String(body || '') : '' } }
}

export function statusTone(status) {
  const s = Number(status) || 0
  if (!s) return 'bad'
  if (s < 300) return 'good'
  if (s < 400) return 'ok'
  return 'bad'
}

export function prettyBody(text) {
  const s = String(text || '')
  if (!s) return ''
  try { return JSON.stringify(JSON.parse(s), null, 2) } catch (e) { return s }
}

export function looksJson(text) {
  const s = String(text || '').trim()
  if (!s || (s[0] !== '{' && s[0] !== '[')) return false
  try { JSON.parse(s); return true } catch (e) { return false }
}

const flat = (value, prefix = '', out = {}) => {
  if (value && typeof value === 'object') {
    if (Array.isArray(value)) {
      out[prefix || '$'] = JSON.stringify(value)
      value.forEach((v, i) => flat(v, (prefix ? prefix + '[' + i + ']' : '[' + i + ']'), out))
      return out
    }
    const keys = Object.keys(value)
    if (!keys.length) { out[prefix || '$'] = '{}'; return out }
    for (const k of keys) flat(value[k], prefix ? prefix + '.' + k : k, out)
    return out
  }
  out[prefix || '$'] = value
  return out
}

// Compares two responses by their JSON shape, not their text, so key order and
// whitespace do not count as a change.
export function compareResponses(a, b) {
  const pa = typeof a === 'string' ? safeJson(a) : a
  const pb = typeof b === 'string' ? safeJson(b) : b
  if (pa === undefined || pb === undefined) {
    const same = String(a || '') === String(b || '')
    return { mode: 'text', same, added: [], removed: [], changed: [] }
  }
  const fa = flat(pa)
  const fb = flat(pb)
  const added = Object.keys(fb).filter((k) => !(k in fa))
  const removed = Object.keys(fa).filter((k) => !(k in fb))
  const changed = Object.keys(fa).filter((k) => k in fb && JSON.stringify(fa[k]) !== JSON.stringify(fb[k]))
    .map((k) => ({ path: k, from: fa[k], to: fb[k] }))
  return { mode: 'json', same: !added.length && !removed.length && !changed.length, added, removed, changed }
}

function safeJson(text) {
  try { return JSON.parse(String(text)) } catch (e) { return undefined }
}

export function summaryLine(result, lang = 'ar') {
  const ar = lang === 'ar'
  if (result.same) return ar ? 'مفيش أي فرق' : 'no difference'
  const bits = []
  if (result.added.length) bits.push((ar ? 'زاد ' : '+') + result.added.length)
  if (result.removed.length) bits.push((ar ? 'نقص ' : '-') + result.removed.length)
  if (result.changed.length) bits.push((ar ? 'اتغير ' : '~') + result.changed.length)
  return bits.join(' · ')
}
