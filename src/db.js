import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import { applyMigrations, schemaVersion, LATEST_VERSION } from './migrations.js'

const IDB_NAME = 'nootbad'
const IDB_VERSION = 2
const DB_KEY = 'main.sqlite'

let SQL = null
let db = null
let saveTimer = null

function openIDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION)
    req.onupgradeneeded = () => {
      const d = req.result
      if (!d.objectStoreNames.contains('files')) d.createObjectStore('files')
      if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs')
      if (!d.objectStoreNames.contains('backups')) d.createObjectStore('backups')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function idbGet(store, key) {
  const d = await openIDB()
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, 'readonly')
    const rq = tx.objectStore(store).get(key)
    rq.onsuccess = () => resolve(rq.result)
    rq.onerror = () => reject(rq.error)
  })
}

export async function idbSet(store, key, value) {
  const d = await openIDB()
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, 'readwrite')
    tx.objectStore(store).put(value, key)
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => reject(tx.error)
  })
}

export async function idbDel(store, key) {
  const d = await openIDB()
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, 'readwrite')
    tx.objectStore(store).delete(key)
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => reject(tx.error)
  })
}

export async function idbKeys(store) {
  const d = await openIDB()
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, 'readonly')
    const rq = tx.objectStore(store).getAllKeys()
    rq.onsuccess = () => resolve(rq.result)
    rq.onerror = () => reject(rq.error)
  })
}

export async function initDB() {
  // tests inject the wasm binary so the same code runs under Node
  SQL = globalThis.__SQL_WASM__
    ? await initSqlJs({ wasmBinary: globalThis.__SQL_WASM__ })
    : await initSqlJs({ locateFile: () => wasmUrl })
  const stored = await idbGet('files', DB_KEY)
  db = stored ? new SQL.Database(new Uint8Array(stored)) : new SQL.Database()
  applyMigrations(db)
  await persistNow()
  return db
}

export function all(sql, params = []) {
  const stmt = db.prepare(sql)
  stmt.bind(params)
  const rows = []
  while (stmt.step()) rows.push(stmt.getAsObject())
  stmt.free()
  return rows
}

export function one(sql, params = []) {
  const rows = all(sql, params)
  return rows[0] || null
}

export function run(sql, params = []) {
  db.run(sql, params)
  schedulePersist()
}

export function lastId() {
  const r = one('SELECT last_insert_rowid() AS id')
  return r ? r.id : null
}

export function schedulePersist() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => { persistNow() }, 350)
}

export async function persistNow() {
  if (!db) return
  const data = db.export()
  await idbSet('files', DB_KEY, data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
}

export function exportDatabase() {
  return db.export()
}

export async function importDatabase(arrayBuffer) {
  db.close()
  db = new SQL.Database(new Uint8Array(arrayBuffer))
  applyMigrations(db)
  await persistNow()
}

// Which schema the open database is on. Settings shows it, and the backup
// screen uses it to say whether an old file had to be upgraded.
export function dbVersion() {
  try { return { version: schemaVersion(db), latest: LATEST_VERSION } } catch (e) { return { version: 0, latest: LATEST_VERSION } }
}

export function storageStats() {
  const notes = one('SELECT COUNT(*) AS c FROM notes')
  const media = one('SELECT COUNT(*) AS c FROM media')
  const links = one('SELECT COUNT(*) AS c FROM links')
  const bytes = one('SELECT (SELECT IFNULL(SUM(size),0) FROM media) AS b')
  return { notes: notes.c, media: media.c, links: links.c, mediaBytes: bytes.b }
}

export function getSetting(key) {
  const r = one('SELECT value FROM settings WHERE key = ?', [key])
  return r ? r.value : ''
}

export function setSetting(key, value) {
  run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, String(value == null ? '' : value)])
}

export function nowISO() {
  return new Date().toISOString()
}

const toB64 = (buf) => {
  const bytes = new Uint8Array(buf)
  let out = ''
  const CH = 0x8000
  for (let i = 0; i < bytes.length; i += CH) out += String.fromCharCode.apply(null, bytes.subarray(i, i + CH))
  return btoa(out)
}

const fromB64 = (str) => {
  const bin = atob(str || '')
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export async function exportAll() {
  const keys = await idbKeys('blobs')
  const blobs = {}
  for (const k of keys) {
    const b = await idbGet('blobs', k)
    if (!b) continue
    blobs[k] = { type: b.type || '', data: toB64(await b.arrayBuffer()) }
  }
  const bytes = db.export()
  return {
    app: 'nootbad', version: 1, exported_at: new Date().toISOString(),
    counts: { blobs: Object.keys(blobs).length },
    db: toB64(bytes), blobs,
  }
}

export async function importAll(obj) {
  if (!obj || obj.app !== 'nootbad' || !obj.db) throw new Error('مش ملف نسخة احتياطية من نوتباد')
  db.close()
  db = new SQL.Database(fromB64(obj.db))
  applyMigrations(db)
  await persistNow()
  for (const k of Object.keys(obj.blobs || {})) {
    const v = obj.blobs[k]
    await idbSet('blobs', k, new Blob([fromB64(v.data)], { type: v.type || 'application/octet-stream' }))
  }
}
