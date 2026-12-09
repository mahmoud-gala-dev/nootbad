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

const STOP = new Set(['امتي', 'متي', 'هل', 'ايه', 'كيف', 'ازاي', 'ليه', 'لماذا', 'هو', 'هي', 'في', 'من', 'علي', 'عن', 'مع', 'كان', 'كانت', 'و', 'ثم', 'اكون', 'هت', 'هو', 'اي', 'ايش', 'when', 'what', 'how', 'the', 'a', 'is'])

const PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'هن', 'سن', 'بي', 'يت', 'تن', 'ان', 'است']

function stems(w) {
  const out = new Set([w])
  for (const pre of PREFIXES) {
    if (w.startsWith(pre) && w.length - pre.length >= 3) out.add(w.slice(pre.length))
  }
  return [...out]
}

export function retrieveScore(text, query) {
  const t = normAr(text)
  if (!t) return 0
  const words = normWords(query).filter((w) => !STOP.has(w) && w.length > 1)
  if (!words.length) return 0
  let hit = 0
  for (const w of words) {
    if (stems(w).some((v) => t.includes(v))) hit += 1
  }
  if (!hit) return 0
  return hit / words.length + hit * 0.01
}
