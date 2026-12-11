import { all } from '../../db.js'
import { matches } from '../../text.js'
import { fmtShort } from '../../fmt.js'

// One search source per tool. The unified search only iterates this list; a new
// tool adds a file here and it is searchable everywhere at once.
export default {
  id: 'notes',
  kind: 'note',
  app: 'notepad',
  icon: 'NotepadIcon',
  label: (lang) => (lang === 'ar' ? 'المفكرة' : 'Notes'),
  run(q, { t }) {
    const out = []
    for (const n of all('SELECT * FROM notes ORDER BY updated_at DESC')) {
      if (!(matches(n.title, q) || matches(n.body, q) || matches(n.tags, q) || matches(n.folder, q))) continue
      out.push({
        kind: 'note', id: n.id, app: 'notepad', icon: 'NotepadIcon',
        title: n.title || t('untitled'),
        sub: (n.folder ? n.folder + ' · ' : '') + (n.body || '').replace(/\s+/g, ' ').slice(0, 110),
        meta: fmtShort(n.updated_at),
      })
    }
    return out
  },
}
