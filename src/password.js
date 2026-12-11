// Password Forge: strong passwords made in the page and never stored.

export const SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/',
}
export const AMBIGUOUS = 'O0oIl1|`"\'' + "'"

export const DEFAULTS = { length: 20, lower: true, upper: true, digits: true, symbols: true, avoidAmbiguous: true }

export const WORDS = ('حبر قلم مكتب شمس قمر بحر نهر جبل وادي سحاب مطر ريح نار نور ظل باب شباك كرسي طاولة ورق دفتر ساعة دقيقة طريق جسر سفينة قطار سيارة دراجة سوق حديقة شجرة زهرة عصفور سمكة قهوة شاي سكر ملح خبز جبن عسل تفاح برتقال ليمون عنب تين زيتون قمح أرز فول عدس').split(' ')

const alphabetFor = (opts) => {
  let out = ''
  for (const key of ['lower', 'upper', 'digits', 'symbols']) if (opts[key]) out += SETS[key]
  if (opts.avoidAmbiguous) out = out.split('').filter((c) => !AMBIGUOUS.includes(c)).join('')
  return out
}

const pick = (chars, rand) => chars[Math.floor(rand() * chars.length) % chars.length]

export function generatePassword(opts = {}, rand = Math.random) {
  const o = { ...DEFAULTS, ...opts }
  const length = Math.max(4, Math.min(128, Number(o.length) || 20))
  const pool = alphabetFor(o)
  if (!pool) return { ok: false, error: 'اختار نوع حرف واحد على الأقل' }
  const classes = ['lower', 'upper', 'digits', 'symbols']
    .filter((k) => o[k])
    .map((k) => SETS[k].split('').filter((c) => !o.avoidAmbiguous || !AMBIGUOUS.includes(c)).join(''))
    .filter(Boolean)
  const out = []
  for (const cls of classes) out.push(pick(cls, rand))
  while (out.length < length) out.push(pick(pool, rand))
  // shuffle so the guaranteed characters are not stuck at the front
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1)) % (i + 1)
    const tmp = out[i]; out[i] = out[j]; out[j] = tmp
  }
  const password = out.slice(0, length).join('')
  return { ok: true, password, bits: entropyBits({ ...o, length }), pool: pool.length }
}

export function entropyBits(opts = {}) {
  const o = { ...DEFAULTS, ...opts }
  const pool = alphabetFor(o).length || 1
  return Math.round((Number(o.length) || 20) * Math.log2(pool))
}

export function strengthLabel(bits, lang = 'ar') {
  const ar = lang === 'ar'
  if (bits >= 110) return ar ? 'قوية جدًا' : 'very strong'
  if (bits >= 80) return ar ? 'قوية' : 'strong'
  if (bits >= 55) return ar ? 'مقبولة' : 'fair'
  if (bits >= 36) return ar ? 'ضعيفة' : 'weak'
  return ar ? 'سهلة التخمين' : 'guessable'
}

export function strengthTone(bits) {
  if (bits >= 80) return 'good'
  if (bits >= 55) return 'ok'
  return 'bad'
}

export function generatePassphrase({ words = 4, separator = '-', capitalize = false, number = false } = {}, rand = Math.random) {
  const n = Math.max(2, Math.min(12, Number(words) || 4))
  const picked = []
  for (let i = 0; i < n; i++) picked.push(WORDS[Math.floor(rand() * WORDS.length) % WORDS.length])
  let phrase = picked.join(separator)
  if (capitalize) phrase = phrase.replace(/(^|[-_ ])(\S)/g, (m, a, b) => a + b.toUpperCase())
  if (number) phrase += separator + Math.floor(rand() * 90 + 10)
  const bits = Math.round(n * Math.log2(WORDS.length))
  return { ok: true, password: phrase, bits }
}

export function rulesSummary(opts = {}) {
  const o = { ...DEFAULTS, ...opts }
  const parts = []
  if (o.lower) parts.push('a-z')
  if (o.upper) parts.push('A-Z')
  if (o.digits) parts.push('0-9')
  if (o.symbols) parts.push('!@#')
  if (o.avoidAmbiguous) parts.push('no O0Il1')
  return parts.join(' · ')
}
