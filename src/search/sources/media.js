import { all } from '../../db.js'
import { matches } from '../../text.js'
import { formatBytes, formatTime } from '../../recorder.js'

export default {
  id: 'media',
  kind: 'media',
  extraKinds: ['audio', 'screen'],
  app: 'audio',
  icon: 'MicIcon',
  label: (lang) => (lang === 'ar' ? 'التسجيلات' : 'Recordings'),
  run(q, { lang, t }) {
    const out = []
    for (const m of all("SELECT * FROM media WHERE kind != 'image' ORDER BY id DESC")) {
      const inTranscript = matches(m.transcript, q)
      if (!(matches(m.name, q) || matches(m.note, q) || matches(m.tags, q) || inTranscript)) continue
      out.push({
        kind: m.kind, id: m.id, app: m.kind === 'audio' ? 'audio' : 'screen',
        icon: m.kind === 'audio' ? 'MicIcon' : 'FilmIcon',
        title: m.name || t('untitled'),
        sub: inTranscript && m.transcript ? (lang === 'ar' ? 'من النص: ' : 'transcript: ') + m.transcript.slice(0, 110) : (m.note || ''),
        meta: (m.duration ? formatTime(m.duration) + ' · ' : '') + formatBytes(m.size),
      })
    }
    return out
  },
}
