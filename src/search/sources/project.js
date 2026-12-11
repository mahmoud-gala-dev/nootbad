import { all } from '../../db.js'
import { matches } from '../../text.js'

export default {
  id: 'projects',
  kind: 'project',
  app: 'projects',
  icon: 'GridIcon',
  label: (lang) => (lang === 'ar' ? 'المشاريع' : 'Projects'),
  run(q, { lang }) {
    const out = []
    for (const p of all('SELECT * FROM projects ORDER BY updated_at DESC')) {
      const items = all('SELECT * FROM project_items WHERE project_id = ?', [p.id])
      const blob = [p.name, ...items.map((i) => i.text + ' ' + i.url)].join(' ')
      if (!matches(blob, q)) continue
      out.push({
        kind: 'project', id: p.id, app: 'projects', icon: 'GridIcon',
        title: p.name || (lang === 'ar' ? 'مشروع' : 'project'),
        sub: items.filter((i) => !i.done).map((i) => i.text || i.url).filter(Boolean).slice(0, 2).join(' · ') || (lang === 'ar' ? 'مفيش عناصر' : 'no items'),
        meta: p.status === 'active' ? (lang === 'ar' ? 'شغّال' : 'active') : p.status === 'paused' ? (lang === 'ar' ? 'متوقف' : 'paused') : (lang === 'ar' ? 'خلص' : 'done'),
      })
    }
    return out
  },
}
