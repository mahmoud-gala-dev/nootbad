import { all, one } from '../../db.js'
import { matches } from '../../text.js'

export default {
  id: 'sessions',
  kind: 'session',
  app: 'sessions',
  icon: 'ClockIcon',
  label: (lang) => (lang === 'ar' ? 'الجلسات' : 'Sessions'),
  run(q, { lang }) {
    const out = []
    // A session is found by its own name or by anything filed inside it.
    for (const s of all('SELECT * FROM sessions ORDER BY id DESC')) {
      const items = all('SELECT * FROM session_items WHERE session_id = ?', [s.id])
      const titles = []
      for (const it of items) {
        const row = it.kind === 'note' ? one('SELECT title, body FROM notes WHERE id = ?', [it.item_id])
          : it.kind === 'link' ? one('SELECT title, url FROM links WHERE id = ?', [it.item_id])
            : one('SELECT name, note FROM media WHERE id = ?', [it.item_id])
        if (row) titles.push(row.title || row.url || row.name || row.note || row.body || '')
      }
      if (!(matches(s.title, q) || titles.some((x) => matches(x, q)))) continue
      out.push({
        kind: 'session', id: s.id, app: 'sessions', icon: 'ClockIcon',
        title: s.title || (lang === 'ar' ? 'جلسة بدون اسم' : 'Untitled session'),
        sub: titles.filter(Boolean).slice(0, 3).join(' · ') || (lang === 'ar' ? 'جلسة فاضية' : 'empty session'),
        meta: items.length + (lang === 'ar' ? ' عنصر' : ' items'),
      })
    }
    return out
  },
}
