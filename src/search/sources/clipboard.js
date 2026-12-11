import { all } from '../../db.js'
import { matches } from '../../text.js'
import { preview } from '../../clipboard.js'
import { fmtShort } from '../../fmt.js'

export default {
  id: 'clipboard',
  kind: 'clip',
  app: 'clipboard',
  icon: 'CopyIcon',
  label: (lang) => (lang === 'ar' ? 'سجل الحافظة' : 'Clipboard'),
  run(q) {
    const out = []
    for (const c of all('SELECT * FROM clipboard_items ORDER BY id DESC LIMIT 500')) {
      if (!matches(c.text, q)) continue
      out.push({
        kind: 'clip', id: c.id, app: 'clipboard', icon: 'CopyIcon',
        title: preview(c.text, 70),
        sub: preview(c.text, 110),
        meta: c.kind === 'url' ? 'URL' : fmtShort(c.created_at),
      })
    }
    return out
  },
}
