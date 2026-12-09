const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g
const TATWEEL = /\u0640/g

export function normAr(s) {
  if (!s) return ''
  let t = String(s).toLowerCase()
  t = t.replace(TASHKEEL, '').replace(TATWEEL, '')
  t = t.replace(/[أإآٱ]/g, 'ا')
  t = t.replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و')
  t = t.replace(/ة/g, 'ه')
  t = t.replace(/[\u200c-\u200f\u202a-\u202e]/g, '')
  t = t.replace(/\s+/g, ' ')
  return t.trim()
}

export function normWords(s) {
  return normAr(s).split(' ').filter(Boolean)
}

export function matches(haystack, query) {
  const q = normAr(query)
  if (!q) return false
  return normAr(haystack).includes(q)
}

export function score(haystack, query) {
  const h = normAr(haystack)
  const words = normWords(query)
  if (!words.length) return 0
  let s = 0
  for (const w of words) {
    let idx = h.indexOf(w)
    let hits = 0
    while (idx !== -1 && hits < 20) { hits += 1; idx = h.indexOf(w, idx + w.length) }
    if (!hits) return 0
    s += hits
  }
  return s
}
