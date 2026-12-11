import { all } from '../../db.js'
import { matches } from '../../text.js'

export default {
  id: 'snippets',
  kind: 'snippet',
  app: 'snippets',
  icon: 'NotepadIcon',
  label: (lang) => (lang === 'ar' ? 'الأكواد' : 'Snippets'),
  run(q, { t }) {
    const out = []
    for (const s of all('SELECT * FROM snippets ORDER BY id DESC')) {
      if (!(matches(s.title, q) || matches(s.code, q) || matches(s.note, q) || matches(s.lang, q))) continue
      out.push({
        kind: 'snippet', id: s.id, app: 'snippets', icon: 'NotepadIcon',
        title: s.title || t('untitled'),
        sub: (s.code || s.note || '').replace(/\s+/g, ' ').slice(0, 110),
        meta: s.lang || '',
      })
    }
    return out
  },
}
