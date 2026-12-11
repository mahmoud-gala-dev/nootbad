import { all } from '../../db.js'
import { matches } from '../../text.js'
import { fmtShort } from '../../fmt.js'

export default {
  id: 'focus',
  kind: 'focus',
  app: 'focus',
  icon: 'ClockIcon',
  label: (lang) => (lang === 'ar' ? 'التركيز' : 'Focus'),
  run(q, { lang }) {
    const out = []
    const tasks = all('SELECT * FROM focus_tasks')
    for (const t of tasks) {
      if (!matches(t.title, q)) continue
      out.push({
        kind: 'focus', id: 'task-' + t.id, app: 'focus', icon: 'ClockIcon',
        title: t.title || (lang === 'ar' ? 'مهمة تركيز' : 'focus task'),
        sub: lang === 'ar' ? 'مهمة تركيز' : 'focus task',
        meta: t.done ? (lang === 'ar' ? 'خلصت' : 'done') : (lang === 'ar' ? 'مفتوحة' : 'open'),
      })
    }
    const name = (id) => (tasks.find((t) => t.id === Number(id)) || {}).title || ''
    for (const f of all('SELECT * FROM focus_sessions ORDER BY started_at DESC LIMIT 400')) {
      const title = name(f.task_id) || (lang === 'ar' ? 'جلسة بدون مهمة' : 'session')
      const day = (f.started_at || '').slice(0, 10)
      if (!(matches(title, q) || matches(day, q))) continue
      out.push({
        kind: 'focus', id: f.id, app: 'focus', icon: 'ClockIcon',
        title,
        sub: day + ' · ' + fmtShort(f.started_at),
        meta: Math.round((f.seconds || 0) / 60) + (lang === 'ar' ? ' د' : 'm'),
      })
    }
    return out
  },
}
