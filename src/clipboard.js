// Clipboard history rules: what counts as a new copy, what it looks like, and
// how the list is filtered. Everything stays in the local database.

export const CLIP_LIMIT = 400
export const CLIP_MAX_TEXT = 20000

export function normalizeClip(text) {
  const s = String(text == null ? '' : text)
  if (!s.trim()) return ''
  return s.length > CLIP_MAX_TEXT ? s.slice(0, CLIP_MAX_TEXT) : s
}

export function kindOf(text) {
  const s = String(text || '').trim()
  if (!s) return 'text'
  if (/^https?:\/\/\S+$/i.test(s)) return 'url'
  if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(s)) return 'email'
  if (/(function |=>|;\s*$|<\/?[a-z][\w-]*>|\{[\s\S]*\})/i.test(s) && /[{};()]/.test(s)) return 'code'
  if (/^-?\d+([.,]\d+)?$/.test(s)) return 'number'
  return 'text'
}

// The newest copy wins: copying the same text again bumps that row to the top
// instead of adding a second one.
export function shouldStore(list, text) {
  const clean = normalizeClip(text)
  if (!clean) return false
  const top = (list || [])[0]
  if (top && normalizeClip(top.text).trim() === clean.trim()) return false
  return true
}

export function filterClips(list, { query = '', kind = 'all', pinnedOnly = false } = {}) {
  const q = String(query || '').trim().toLowerCase()
  return (list || [])
    .filter((i) => (pinnedOnly ? !!i.pinned : true))
    .filter((i) => (kind === 'all' ? true : i.kind === kind))
    .filter((i) => (!q ? true : String(i.text || '').toLowerCase().includes(q)))
    .sort((a, b) => (b.pinned - a.pinned) || String(b.created_at || '').localeCompare(String(a.created_at || '')))
}

export function preview(text, max = 120) {
  const s = String(text || '').replace(/\s+/g, ' ').trim()
  return s.length > max ? s.slice(0, max) + '…' : s
}

export function counts(list) {
  const rows = list || []
  return {
    all: rows.length,
    pinned: rows.filter((i) => i.pinned).length,
    url: rows.filter((i) => i.kind === 'url').length,
    code: rows.filter((i) => i.kind === 'code').length,
  }
}

// Keeps the table from growing without limit: the oldest unpinned rows go.
export function pruneIds(list, limit = CLIP_LIMIT) {
  const rows = list || []
  if (rows.length <= limit) return []
  const pinned = rows.filter((i) => i.pinned)
  const rest = rows.filter((i) => !i.pinned)
  const keep = Math.max(0, limit - pinned.length)
  return rest.slice(keep).map((i) => i.id)
}
