import { all } from '../../db.js'
import { matches } from '../../text.js'

export default {
  id: 'ask',
  kind: 'ask',
  app: 'ask',
  icon: 'NotepadIcon',
  aliases: ['archived'],
  label: (lang) => (lang === 'ar' ? 'Ask' : 'Ask'),
  run(q, { lang, t, scope }) {
    const out = []
    for (const a of all('SELECT * FROM ask_cards ORDER BY id DESC')) {
      const archived = !!a.archived
      if (scope === 'archived' && !archived) continue
      if (scope !== 'archived' && archived && scope !== 'all') continue
      if (!(matches(a.title, q) || matches(a.body, q) || matches(a.tags, q) || matches(a.folder, q))) continue
      out.push({
        kind: 'ask', id: a.id, app: 'ask', icon: 'NotepadIcon',
        title: a.title || (a.body || '').split('\n')[0].slice(0, 48) || t('untitled'),
        sub: a.title ? (a.body || '').replace(/\s+/g, ' ').slice(0, 110) : [a.folder, a.tags].filter(Boolean).join(' · ') || (lang === 'ar' ? 'بطاقة نصية' : 'text card'),
        meta: (archived ? (lang === 'ar' ? 'مؤرشف · ' : 'archived · ') : '') + (a.folder || a.tags || ''),
      })
    }
    return out
  },
}
