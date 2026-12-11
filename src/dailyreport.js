// One day, written out as a report the user can copy or download.
// Pure: it only formats rows it is given.

import { fmtMinutes } from './devtools.js'

const line = (s) => String(s || '').replace(/\s+/g, ' ').trim()

export function buildDailyReport({ day = '', hours = [], notes = [], media = [], links = [], sessions = [], next = [], lang = 'ar' } = {}) {
  const ar = lang === 'ar'
  const out = []
  out.push(`# ${ar ? 'تقرير يوم' : 'Daily report'} ${day}`)
  const minutes = hours.reduce((n, h) => n + (h.minutes || 0), 0)
  out.push('')
  out.push(`## ${ar ? 'ساعات العمل' : 'Work hours'}`)
  if (!hours.length) out.push(ar ? '- مفيش ساعات متسجلة.' : '- no hours logged.')
  for (const h of hours) {
    out.push(`- ${h.start}–${h.finish} · ${line(h.task) || (ar ? 'مهمة' : 'task')} · ${fmtMinutes(h.minutes)}`)
  }
  if (hours.length) out.push(`- **${ar ? 'الإجمالي' : 'Total'}: ${fmtMinutes(minutes)} (${Math.round((minutes / 60) * 100) / 100} ${ar ? 'ساعة' : 'h'})**`)

  out.push('')
  out.push(`## ${ar ? 'شغل اتعمل' : 'Work done'}`)
  if (!notes.length && !media.length && !links.length && !sessions.length) out.push(ar ? '- مفيش حاجة اتسجلت النهاردة.' : '- nothing recorded today.')
  for (const n of notes) out.push(`- ${ar ? 'ملاحظة' : 'note'}: ${line(n.title) || (ar ? 'بدون عنوان' : 'untitled')}`)
  for (const m of media) out.push(`- ${m.kind === 'image' ? (ar ? 'صورة' : 'image') : (ar ? 'تسجيل' : 'recording')}: ${line(m.name) || '—'}`)
  for (const l of links) out.push(`- ${ar ? 'رابط' : 'link'}: ${line(l.title) || line(l.url)}`)
  for (const s of sessions) out.push(`- ${ar ? 'جلسة' : 'session'}: ${line(s.title) || '—'}`)

  out.push('')
  out.push(`## ${ar ? 'بكرة' : 'Next'}`)
  if (!next.length) out.push(ar ? '- مفيش حاجة متحددة.' : '- nothing scheduled.')
  for (const item of next) out.push('- ' + line(item))
  return out.join('\n')
}
