import { all } from '../../db.js'
import { matches } from '../../text.js'
import { fmtShort } from '../../fmt.js'

export default {
  id: 'hours',
  kind: 'hours',
  app: 'hours',
  icon: 'CalcIcon',
  label: (lang) => (lang === 'ar' ? 'الساعات' : 'Hours'),
  run(q, { lang }) {
    const out = []
    for (const h of all('SELECT * FROM work_hours ORDER BY day DESC, id DESC')) {
      if (!(matches(h.task, q) || matches(h.day, q) || matches(h.start, q) || matches(h.finish, q))) continue
      out.push({
        kind: 'hours', id: h.id, app: 'hours', icon: 'CalcIcon',
        title: h.task || (lang === 'ar' ? 'مهمة' : 'task'),
        sub: h.day + ' · ' + h.start + '–' + h.finish,
        meta: fmtShort(h.created_at),
      })
    }
    return out
  },
}
