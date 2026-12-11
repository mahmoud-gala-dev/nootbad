import { all } from '../../db.js'
import { matches } from '../../text.js'

export default {
  id: 'ideas',
  kind: 'idea',
  app: 'ideas',
  icon: 'SparkIcon',
  label: (lang) => (lang === 'ar' ? 'الأفكار' : 'Ideas'),
  run(q, { lang }) {
    const out = []
    for (const i of all('SELECT * FROM ideas ORDER BY created_at DESC')) {
      if (!(matches(i.text, q) || matches(i.tags, q))) continue
      out.push({
        kind: 'idea', id: i.id, app: 'ideas', icon: 'SparkIcon',
        title: (i.text || '').slice(0, 70),
        sub: i.kind === 'task' ? (lang === 'ar' ? 'مهمة' : 'task') : (lang === 'ar' ? 'فكرة' : 'idea'),
        meta: i.status === 'done' ? (lang === 'ar' ? 'منجز' : 'done') : i.status === 'later' ? (lang === 'ar' ? 'مؤجل' : 'later') : (lang === 'ar' ? 'جديد' : 'new'),
      })
    }
    return out
  },
}
