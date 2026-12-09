const LS = 'nootbad.vault'
const enc = new TextEncoder()
const dec = new TextDecoder()
let passKey = null

const b64 = (buf) => {
  const b = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000))
  return btoa(s)
}
const unb64 = (str) => {
  const bin = atob(str)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function vaultConfig() {
  try { return JSON.parse(localStorage.getItem(LS) || 'null') } catch (e) { return null }
}
export const vaultExists = () => !!vaultConfig()
export const vaultUnlocked = () => !!passKey

async function derive(passphrase, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 210000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  )
}

async function seal(key, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text))
  return b64(iv) + '.' + b64(ct)
}

async function open(key, payload) {
  const [ivB, ctB] = String(payload).split('.')
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(ivB) }, key, unb64(ctB))
  return dec.decode(pt)
}

export async function createVault(passphrase) {
  if (!passphrase || passphrase.length < 6) throw new Error('كلمة السر لازم 6 حروف على الأقل')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await derive(passphrase, salt)
  const check = await seal(key, 'nootbad-ok')
  localStorage.setItem(LS, JSON.stringify({ salt: b64(salt), check, created_at: new Date().toISOString() }))
  passKey = key
  return true
}

export async function unlockVault(passphrase) {
  const cfg = vaultConfig()
  if (!cfg) throw new Error('مفيش خزنة')
  const key = await derive(passphrase, unb64(cfg.salt))
  try {
    const ok = await open(key, cfg.check)
    if (ok !== 'nootbad-ok') return false
  } catch (e) {
    return false
  }
  passKey = key
  return true
}

export function lockVault() { passKey = null }

export function removeVault() {
  localStorage.removeItem(LS)
  passKey = null
}

export const isEncrypted = (v) => typeof v === 'string' && v.startsWith('enc1.')

export async function encryptText(text) {
  if (!text) return ''
  if (!passKey) return text
  return 'enc1.' + await seal(passKey, text)
}

export async function decryptText(value) {
  if (!value) return ''
  if (!isEncrypted(value)) return value
  if (!passKey) throw new Error('الخزنة مقفولة — افتحها الأول')
  return open(passKey, value.slice(5))
}
