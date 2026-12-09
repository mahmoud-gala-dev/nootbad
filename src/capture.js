import { run, nowISO } from './db.js'

const URL_RE = /(https?:\/\/[^\s]+)/i

export function captureText(text, lang) {
  const ar = lang === 'ar'
  const raw = String(text || '').trim()
  if (!raw) return null
  const url = (raw.match(URL_RE) || [])[1] || ''
  const clean = raw.replace(URL_RE, '').trim()
  const title = (clean.split('\n')[0] || url || '').slice(0, 70)
  if (url && !clean) {
    let host = 'web'
    try { host = new URL(url).hostname.replace(/^www\./, '') } catch (e) {}
    run('INSERT INTO links (url, platform, title, author, thumb, description, note, tags, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      [url, host, title || host, '', '', '', '', ar ? 'التقاط' : 'capture', nowISO()])
    return { kind: 'link', title: title || host }
  }
  run('INSERT INTO notes (title, body, tags, pinned, created_at, updated_at) VALUES (?,?,?,?,?,?)',
    [title || (ar ? 'التقاط سريع' : 'Quick capture'), raw, ar ? 'التقاط' : 'capture', 0, nowISO(), nowISO()])
  return { kind: 'note', title: title || (ar ? 'التقاط سريع' : 'Quick capture') }
}
