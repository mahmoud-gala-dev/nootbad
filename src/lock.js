const enc = new TextEncoder()
const HASH_KEY = 'nootbad.lock.hash'
const SALT_KEY = 'nootbad.lock.salt'

async function derive(pw, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' }, key, 256)
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const toHex = (arr) => [...arr].map((b) => b.toString(16).padStart(2, '0')).join('')
const fromHex = (hex) => new Uint8Array((hex.match(/.{2}/g) || []).map((x) => parseInt(x, 16)))

export function hasPassword() {
  return !!localStorage.getItem(HASH_KEY)
}

export async function setPassword(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derive(pw, salt)
  localStorage.setItem(SALT_KEY, toHex(salt))
  localStorage.setItem(HASH_KEY, hash)
}

export async function checkPassword(pw) {
  const hash = localStorage.getItem(HASH_KEY)
  const salt = localStorage.getItem(SALT_KEY)
  if (!hash || !salt) return true
  return (await derive(pw, fromHex(salt))) === hash
}

export function clearPassword() {
  localStorage.removeItem(HASH_KEY)
  localStorage.removeItem(SALT_KEY)
}
