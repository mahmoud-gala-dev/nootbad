import { all } from '../../db.js'
import { matches } from '../../text.js'
import { fmtShort } from '../../fmt.js'

export default {
  id: 'api',
  kind: 'api',
  app: 'apiclient',
  icon: 'ArrowUpIcon',
  label: (lang) => (lang === 'ar' ? 'عميل API' : 'API client'),
  run(q) {
    const out = []
    for (const r of all('SELECT * FROM api_requests ORDER BY updated_at DESC')) {
      if (!(matches(r.name, q) || matches(r.url, q) || matches(r.method, q) || matches(r.body, q))) continue
      out.push({
        kind: 'api', id: r.id, app: 'apiclient', icon: 'ArrowUpIcon',
        title: r.name || r.url,
        sub: r.method + ' ' + r.url,
        meta: fmtShort(r.updated_at),
      })
    }
    return out
  },
}
