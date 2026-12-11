import { all } from '../../db.js'
import { matches } from '../../text.js'

export default {
  id: 'links',
  kind: 'link',
  app: 'links',
  icon: 'LinkIcon',
  label: (lang) => (lang === 'ar' ? 'الروابط' : 'Links'),
  run(q) {
    const out = []
    for (const l of all('SELECT * FROM links ORDER BY id DESC')) {
      const hit = matches(l.title, q) || matches(l.url, q) || matches(l.tags, q) || matches(l.note, q) || matches(l.category, q) || matches(l.snapshot, q)
      if (!hit) continue
      out.push({
        kind: 'link', id: l.id, app: 'links', icon: 'LinkIcon',
        title: l.title || l.url,
        sub: (l.note || l.url) + (l.category ? ' · ' + l.category : ''),
        meta: l.platform,
      })
    }
    return out
  },
}
