// Token toolkit: read a JWT without trusting it, sign an HMAC, and compare
// hashes. Nothing leaves the page; the crypto is the browser's own.

const enc = (s) => new TextEncoder().encode(String(s))
const dec = (b) => new TextDecoder().decode(b)

export function b64urlEncode(text) {
  const bytes = text instanceof Uint8Array ? text : enc(text)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function b64urlDecode(text) {
  const s = String(text || '').replace(/-/g, '+').replace(/_/g, '/')
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : ''
  const bin = atob(s + pad)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return dec(bytes)
}

export function b64Encode(text) {
  const bytes = text instanceof Uint8Array ? text : enc(text)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}

export function b64Decode(text) {
  const bin = atob(String(text || '').replace(/\s+/g, ''))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return dec(bytes)
}

// A JWT is three base64url parts. Decoding proves what it says, never that it
// was signed by who it claims: the screen says so too.
export function decodeJwt(token) {
  const parts = String(token || '').trim().split('.')
  if (parts.length < 2) return { ok: false, error: 'التوكن مش JWT — لازم يكون ثلاث أجزاء بينهم نقط' }
  try {
    const header = JSON.parse(b64urlDecode(parts[0]))
    const payload = JSON.parse(b64urlDecode(parts[1]))
    return { ok: true, header, payload, signature: parts[2] || '', parts: parts.length }
  } catch (e) {
    return { ok: false, error: 'مقدرتش أفك التوكن: ' + (e.message || '') }
  }
}

export function jwtState(payload, now = Date.now()) {
  const secs = Math.floor(now / 1000)
  const exp = payload && typeof payload.exp === 'number' ? payload.exp : null
  const nbf = payload && typeof payload.nbf === 'number' ? payload.nbf : null
  const iat = payload && typeof payload.iat === 'number' ? payload.iat : null
  return {
    expired: exp != null && exp <= secs,
    notYet: nbf != null && nbf > secs,
    exp,
    iat,
    expiresInSeconds: exp == null ? null : exp - secs,
    issuedSecondsAgo: iat == null ? null : secs - iat,
  }
}

export function humanDuration(seconds, lang = 'ar') {
  if (seconds == null) return '—'
  const ar = lang === 'ar'
  const s = Math.abs(Math.round(seconds))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const parts = []
  if (d) parts.push(d + (ar ? ' يوم' : 'd'))
  if (h) parts.push(h + (ar ? ' ساعة' : 'h'))
  if (!d && !h && m) parts.push(m + (ar ? ' دقيقة' : 'm'))
  if (!parts.length) parts.push(s + (ar ? ' ثانية' : 's'))
  return parts.slice(0, 2).join(' ')
}

const ALGOS = { 'SHA-256': 'SHA-256', 'SHA-384': 'SHA-384', 'SHA-512': 'SHA-512', 'SHA-1': 'SHA-1' }

const subtle = () => (globalThis.crypto && globalThis.crypto.subtle) || null

const toHex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')

export async function hashText(text, algo = 'SHA-256') {
  const s = subtle()
  if (!s) throw new Error('التشفير مش متاح في المتصفح ده')
  const digest = await s.digest(ALGOS[algo] || 'SHA-256', enc(text))
  return toHex(digest)
}

export async function hmacSign(secret, message, algo = 'SHA-256') {
  const s = subtle()
  if (!s) throw new Error('التشفير مش متاح في المتصفح ده')
  const key = await s.importKey('raw', enc(secret), { name: 'HMAC', hash: ALGOS[algo] || 'SHA-256' }, false, ['sign'])
  const sig = await s.sign('HMAC', key, enc(message))
  return toHex(sig)
}

// Constant-time comparison for two hex digests of the same length.
export function sameDigest(a, b) {
  const x = String(a || '').trim().toLowerCase()
  const y = String(b || '').trim().toLowerCase()
  if (!x || x.length !== y.length) return false
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i)
  return diff === 0
}

export function normalizeHash(text) {
  return String(text || '').trim().toLowerCase().replace(/^0x/, '').replace(/[\s:]/g, '')
}

export function hashLooksLike(text) {
  const h = normalizeHash(text)
  if (!/^[0-9a-f]+$/.test(h)) return 'unknown'
  const sizes = { 32: 'MD5', 40: 'SHA-1', 56: 'SHA-224', 64: 'SHA-256', 96: 'SHA-384', 128: 'SHA-512' }
  return sizes[h.length] || 'unknown'
}
