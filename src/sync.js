// Encrypted sync through a secret GitHub Gist.
// The whole sqlite file is encrypted in the browser (AES-GCM 256, PBKDF2 200k) and the
// ciphertext is the only thing that leaves the device. GitHub only ever sees the blob.
import { exportDatabase, importDatabase } from './db.js'

const enc = new TextEncoder()
const API = 'https://api.github.com'
export const SYNC_FILE = 'nootbad.enc.json'

const b64 = (u8) => {
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000))
  return btoa(s)
}
const unb64 = (str) => {
  const bin = atob(str)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function deriveKey(passphrase, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  )
}

export async function encryptBytes(bytes, passphrase) {
  if (!passphrase || passphrase.length < 6) throw new Error('كلمة سر التشفير لازم 6 حروف على الأقل')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(passphrase, salt)
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes))
  return JSON.stringify({
    v: 1,
    app: 'nootbad',
    alg: 'AES-GCM-256/PBKDF2-SHA256-200k',
    salt: b64(salt),
    iv: b64(iv),
    data: b64(ct),
    at: new Date().toISOString(),
  })
}

export async function decryptPayload(text, passphrase) {
  let box
  try { box = JSON.parse(text) } catch (e) { throw new Error('الملف مش صالح') }
  if (!box || !box.salt || !box.iv || !box.data) throw new Error('الملف مش صالح')
  const key = await deriveKey(passphrase, unb64(box.salt))
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.data))
    return new Uint8Array(pt)
  } catch (e) {
    throw new Error('كلمة السر غلط أو الملف اتغيّر')
  }
}

async function gh(token, path, opts = {}) {
  const res = await fetch(API + path, {
    ...opts,
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
  })
  if (!res.ok) {
    let msg = ''
    try { msg = (await res.json()).message || '' } catch (e) {}
    if (res.status === 401) throw new Error('التوكن مرفوض (401) — اتأكد إنه صح ومش منتهي')
    if (res.status === 404) throw new Error('الجيست مش موجود (404) — اتأكد من الـ ID أو اعمل نسخة جديدة')
    if (res.status === 403) throw new Error('جيت هاب رفض الطلب (403) — يمكن وصلت حد الاستخدام')
    throw new Error('GitHub ' + res.status + (msg ? ' — ' + msg : ''))
  }
  return res.json()
}

export async function checkToken(token) {
  const u = await gh(token, '/user')
  return u.login
}

export async function pushSync({ token, gistId, passphrase, keepHistory = false }) {
  const payload = await encryptBytes(exportDatabase(), passphrase)
  const files = { [SYNC_FILE]: { content: payload } }
  if (gistId) {
    const g = await gh(token, '/gists/' + gistId, { method: 'PATCH', body: JSON.stringify({ files }) })
    return { id: g.id, url: g.html_url, size: payload.length, updated: g.updated_at }
  }
  const g = await gh(token, '/gists', {
    method: 'POST',
    body: JSON.stringify({
      description: 'Nootbad encrypted sync' + (keepHistory ? ' · ' + new Date().toISOString() : ''),
      public: false,
      files,
    }),
  })
  return { id: g.id, url: g.html_url, size: payload.length, updated: g.updated_at }
}

export async function pullSync({ token, gistId, passphrase }) {
  const g = await gh(token, '/gists/' + gistId)
  const file = g.files && g.files[SYNC_FILE]
  if (!file) throw new Error('مفيش ملف نسخة في الجيست ده')
  let content = file.content
  if (file.truncated && file.raw_url) content = await (await fetch(file.raw_url)).text()
  const bytes = await decryptPayload(content, passphrase)
  await importDatabase(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  return { bytes: bytes.length, updated: g.updated_at, url: g.html_url }
}
