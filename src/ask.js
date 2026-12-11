// Card library rules: tags, filtering, ordering and the "copy all" text.
// Pure so the behaviour can be tested without a browser.

export function parseTags(value) {
  const parts = String(value || '')
    .split(/[,#\n]/)
    .map((t) => t.trim())
    .filter(Boolean)
  return [...new Set(parts)]
}

export function tagsText(card) {
  return parseTags(card && card.tags).join(', ')
}

export function cardMatches(card, query) {
  const q = String(query || '').trim().toLowerCase()
  if (!q) return true
  const hay = [card.title, card.body, card.tags, card.folder].filter(Boolean).join(' ').toLowerCase()
  return q.split(/\s+/).every((w) => hay.includes(w))
}

// Pinned cards float to the top, then the most recently touched.
export function sortCards(cards) {
  return [...(cards || [])].sort((a, b) => {
    if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1
    return String(b.updated_at || '').localeCompare(String(a.updated_at || ''))
  })
}

export function filterCards(cards, { query = '', view = 'all', folder = '' } = {}) {
  const list = (cards || []).filter((c) => {
    if (view === 'archived' && !c.archived) return false
    if (view === 'pinned' && !c.pinned) return false
    if (view !== 'archived' && c.archived) return false
    if (folder && (c.folder || '') !== folder) return false
    return cardMatches(c, query)
  })
  return sortCards(list)
}

export function folderNames(cards, folders = []) {
  const set = new Set((folders || []).map((f) => f.name).filter(Boolean))
  for (const c of cards || []) if (c.folder) set.add(c.folder)
  return [...set].sort((a, b) => a.localeCompare(b))
}

export function copyAllText(cards) {
  return (cards || [])
    .map((c) => {
      const title = String(c.title || '').trim()
      const body = String(c.body || '').trim()
      return (title ? '### ' + title + '\n' : '') + body
    })
    .filter(Boolean)
    .join('\n\n---\n\n')
}

export function cardTitle(card, lang = 'ar') {
  const t = String((card && card.title) || '').trim()
  if (t) return t
  const body = String((card && card.body) || '').trim()
  if (body) return body.split('\n')[0].slice(0, 48)
  return lang === 'ar' ? 'بطاقة بدون عنوان' : 'Untitled card'
}

export function counts(cards) {
  const list = cards || []
  return {
    all: list.filter((c) => !c.archived).length,
    pinned: list.filter((c) => c.pinned && !c.archived).length,
    archived: list.filter((c) => c.archived).length,
  }
}
