// The unified search is a registry: every tool declares its own search function
// in src/search/sources, and this file only walks the list. Adding a tool means
// adding one file here, not editing a chain of ifs.
import note from './sources/note.js'
import media from './sources/media.js'
import image from './sources/image.js'
import link from './sources/link.js'
import prompt from './sources/prompt.js'
import snippet from './sources/snippet.js'
import ask from './sources/ask.js'
import error from './sources/error.js'
import idea from './sources/idea.js'
import project from './sources/project.js'
import focus from './sources/focus.js'
import hours from './sources/hours.js'
import session from './sources/session.js'
import clipboard from './sources/clipboard.js'
import api from './sources/api.js'
import transcript from './sources/transcript.js'

export const SOURCES = [note, media, image, link, prompt, snippet, ask, error, idea, project, focus, hours, session, clipboard, api, transcript]

export const KIND_ORDER = ['note', 'audio', 'screen', 'transcript', 'image', 'link', 'prompt', 'snippet', 'ask', 'error', 'idea', 'project', 'hours', 'session', 'focus', 'clip', 'api']

export function sourceForScope(scope, sources = SOURCES) {
  if (!scope || scope === 'all') return sources
  return sources.filter((s) => s.id === scope || (s.aliases || []).includes(scope))
}

export function runSearch(query, { scope = 'all', lang = 'ar', t = (k) => k } = {}, sources = SOURCES) {
  const q = String(query || '').trim()
  if (!q) return []
  const out = []
  for (const s of sourceForScope(scope, sources)) {
    try {
      const rows = s.run(q, { lang, t, scope })
      if (rows && rows.length) out.push(...rows)
    } catch (e) {
      // one broken source must never take the whole search down
    }
  }
  return out
}

export function groupResults(results, sources = SOURCES) {
  const map = new Map()
  for (const r of results || []) {
    if (!map.has(r.kind)) map.set(r.kind, [])
    map.get(r.kind).push(r)
  }
  const order = KIND_ORDER.concat(sources.map((s) => s.kind))
  return [...map.entries()].sort((a, b) => {
    const ia = order.indexOf(a[0])
    const ib = order.indexOf(b[0])
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
  })
}

export function scopeOptions(lang = 'ar') {
  const ar = lang === 'ar'
  const list = [{ id: 'all', label: ar ? 'الكل' : 'All' }]
  for (const s of SOURCES) list.push({ id: s.id, label: s.label(lang) })
  list.push({ id: 'archived', label: ar ? 'المؤرشف' : 'archive' })
  return list
}

export function labelForKind(kind, lang = 'ar') {
  const src = SOURCES.find((s) => s.kind === kind || (s.extraKinds || []).includes(kind))
  if (src) return src.label(lang)
  return kind
}
