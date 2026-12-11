import { all } from '../../db.js'
import { matches } from '../../text.js'

export default {
  id: 'errors',
  kind: 'error',
  app: 'errors',
  icon: 'WrenchIcon',
  label: (lang) => (lang === 'ar' ? 'بنك الأخطاء' : 'Error bank'),
  run(q, { lang }) {
    const out = []
    for (const e of all('SELECT * FROM error_entries ORDER BY updated_at DESC')) {
      if (!(matches(e.error, q) || matches(e.solution, q) || matches(e.tags, q) || matches(e.context, q))) continue
      out.push({
        kind: 'error', id: e.id, app: 'errors', icon: 'WrenchIcon',
        title: (e.error || '').split('\n')[0].slice(0, 70) || (lang === 'ar' ? 'خطأ' : 'error'),
        sub: (e.solution || '').replace(/\s+/g, ' ').slice(0, 110) || (lang === 'ar' ? 'من غير حل' : 'no fix'),
        meta: e.solved ? (lang === 'ar' ? 'محلول' : 'solved') : (lang === 'ar' ? 'معلّق' : 'open'),
      })
    }
    return out
  },
}
