import { all } from '../../db.js'
import { matches } from '../../text.js'
import { formatBytes } from '../../recorder.js'

export default {
  id: 'images',
  kind: 'image',
  app: 'images',
  icon: 'ImageIcon',
  label: (lang) => (lang === 'ar' ? 'الصور' : 'Images'),
  run(q, { lang, t }) {
    const out = []
    for (const m of all("SELECT * FROM media WHERE kind = 'image' ORDER BY id DESC")) {
      const inOcr = matches(m.ocr, q)
      if (!(matches(m.name, q) || matches(m.note, q) || matches(m.tags, q) || inOcr)) continue
      out.push({
        kind: 'image', id: m.id, app: 'images', icon: 'ImageIcon',
        title: m.name || t('untitled'),
        sub: inOcr && m.ocr ? (lang === 'ar' ? 'من نص الصورة: ' : 'from image text: ') + m.ocr.replace(/\s+/g, ' ').slice(0, 90) : [m.note, m.tags].filter(Boolean).join(' · '),
        meta: formatBytes(m.size),
      })
    }
    return out
  },
}
