import { all } from '../../db.js'
import { matches } from '../../text.js'
import { fmtShort } from '../../fmt.js'
import { clock } from '../../speech.js'

export default {
  id: 'transcript',
  kind: 'transcript',
  app: 'voicetext',
  icon: 'VoiceTextIcon',
  label: (lang) => (lang === 'ar' ? 'التفريغات الصوتية' : 'Audio transcripts'),
  run(q, { lang }) {
    const out = []
    for (const row of all('SELECT * FROM transcripts ORDER BY id DESC LIMIT 500')) {
      if (!(matches(row.title, q) || matches(row.text, q))) continue
      out.push({
        kind: 'transcript', id: row.id, app: 'voicetext', icon: 'VoiceTextIcon',
        title: row.title || (lang === 'ar' ? 'تفريغ صوتي' : 'transcript'),
        sub: (row.text || '').replace(/\s+/g, ' ').slice(0, 110),
        meta: [row.duration ? clock(row.duration) : '', row.language || '', fmtShort(row.created_at)].filter(Boolean).join(' · '),
      })
    }
    return out
  },
}
