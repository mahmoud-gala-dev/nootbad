// External apps: a tile that points at a website instead of an internal tool.

export function normalizeUrl(input) {
  const raw = String(input || '').trim()
  if (!raw) return ''
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : 'https://' + raw
  try {
    const u = new URL(withScheme)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    if (!u.hostname.includes('.')) return ''
    return u.toString()
  } catch (e) {
    return ''
  }
}

export function hostOf(url) {
  try {
    return new URL(String(url || '')).hostname.replace(/^www\./, '')
  } catch (e) {
    return ''
  }
}

export function titleFromUrl(url) {
  const host = hostOf(url)
  if (!host) return 'برنامج خارجي'
  const parts = host.split('.')
  const core = parts.length > 2 ? parts[parts.length - 2] : parts[0]
  return core.charAt(0).toUpperCase() + core.slice(1)
}

export function letterFor(app) {
  const source = String((app && (app.title || hostOf(app.url))) || '?').trim()
  const first = source.replace(/^www\./, '').charAt(0)
  return first ? first.toUpperCase() : '?'
}

// Stable colour per site, so the same link always looks the same.
export function hueFor(seed) {
  const s = String(seed || '')
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360
  return h
}

export function gradientFor(app) {
  const h = hueFor(hostOf(app && app.url) || (app && app.title) || 'x')
  return 'linear-gradient(150deg, hsl(' + h + ' 68% 56%), hsl(' + ((h + 42) % 360) + ' 64% 44%))'
}

// The site's own icon first, then the touch icons, then nothing: the caller
// falls back to a letter tile.
export function iconCandidates(url) {
  try {
    const u = new URL(String(url || ''))
    const origin = u.origin
    return [
      origin + '/favicon.ico',
      origin + '/apple-touch-icon.png',
      origin + '/apple-touch-icon-precomposed.png',
      origin + '/favicon.png',
    ]
  } catch (e) {
    return []
  }
}

export function toApp(row) {
  return {
    id: 'ext:' + row.id,
    external: true,
    rowId: row.id,
    url: row.url,
    title: row.title || titleFromUrl(row.url),
    cat: 'ext',
  }
}
