import { all } from '../../db.js'
import { matches } from '../../text.js'

export default {
  id: 'prompts',
  kind: 'prompt',
  app: 'prompts',
  icon: 'SparkIcon',
  label: (lang) => (lang === 'ar' ? 'البرومبتات' : 'Prompts'),
  run(q, { lang, t }) {
    const out = []
    for (const p of all('SELECT * FROM prompts ORDER BY id DESC')) {
      if (!(matches(p.title, q) || matches(p.body, q) || matches(p.tags, q))) continue
      out.push({
        kind: 'prompt', id: p.id, app: 'prompts', icon: 'SparkIcon',
        title: p.title || t('untitled'),
        sub: (p.body || '').replace(/\s+/g, ' ').slice(0, 110),
        meta: (p.uses || 0) + (lang === 'ar' ? ' استخدام' : ' uses'),
      })
    }
    return out
  },
}
