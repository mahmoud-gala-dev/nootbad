import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'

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

const SCHEMA = `
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  mime TEXT NOT NULL DEFAULT '',
  blob_key TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  duration REAL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'web',
  title TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  thumb TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS note_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  note_id INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  folder TEXT NOT NULL DEFAULT '',
  saved_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS session_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  item_id INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS prompts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  uses INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS snippets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'javascript',
  code TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS dhikr (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  count INTEGER NOT NULL DEFAULT 0,
  target INTEGER NOT NULL DEFAULT 33,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS markers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  link_id INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  t_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS external_apps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS error_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  error TEXT NOT NULL DEFAULT '',
  context TEXT NOT NULL DEFAULT '',
  solution TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  solved INTEGER NOT NULL DEFAULT 0,
  uses INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ideas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'idea',
  status TEXT NOT NULL DEFAULT 'new',
  tags TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS project_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'note',
  text TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ask_cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  folder TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  dir TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ask_folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS focus_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS focus_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER,
  mode TEXT NOT NULL DEFAULT 'timer',
  seconds INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS work_hours (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL DEFAULT '',
  start TEXT NOT NULL DEFAULT '',
  finish TEXT NOT NULL DEFAULT '',
  brk INTEGER NOT NULL DEFAULT 0,
  minutes INTEGER NOT NULL DEFAULT 0,
  task TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS providers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pid TEXT NOT NULL UNIQUE,
  api_key TEXT NOT NULL DEFAULT '',
  account_id TEXT NOT NULL DEFAULT '',
  base_url TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'untested',
  last_test TEXT NOT NULL DEFAULT '',
  last_error TEXT NOT NULL DEFAULT '',
  latency INTEGER NOT NULL DEFAULT 0,
  answered_model TEXT NOT NULL DEFAULT '',
  chain_pos INTEGER NOT NULL DEFAULT 50,
  enabled INTEGER NOT NULL DEFAULT 0
);
`

function ensureColumn(table, name, def) {
  const res = db.exec('PRAGMA table_info(' + table + ')')
  const names = res.length ? res[0].values.map((v) => v[1]) : []
  if (!names.includes(name)) db.run('ALTER TABLE ' + table + ' ADD COLUMN ' + name + ' ' + def)
}

export function migrate() {
  ensureColumn('notes', 'folder', "TEXT NOT NULL DEFAULT ''")
  ensureColumn('media', 'transcript', "TEXT NOT NULL DEFAULT ''")
  ensureColumn('links', 'category', "TEXT NOT NULL DEFAULT ''")
  ensureColumn('links', 'snapshot', "TEXT NOT NULL DEFAULT ''")
  ensureColumn('notes', 'reminder_at', "TEXT NOT NULL DEFAULT ''")
  ensureColumn('notes', 'reminder_done', "INTEGER NOT NULL DEFAULT 0")
  ensureColumn('media', 'summary', "TEXT NOT NULL DEFAULT ''")
  ensureColumn('media', 'ocr', "TEXT NOT NULL DEFAULT ''")
}

export async function initDB() {
  // tests inject the wasm binary so the same code runs under Node
  SQL = globalThis.__SQL_WASM__
    ? await initSqlJs({ wasmBinary: globalThis.__SQL_WASM__ })
    : await initSqlJs({ locateFile: () => wasmUrl })
  const stored = await idbGet('files', DB_KEY)
  db = stored ? new SQL.Database(new Uint8Array(stored)) : new SQL.Database()
  db.run(SCHEMA)
  migrate()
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
  db.run(SCHEMA)
  migrate()
  await persistNow()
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
  db.run(SCHEMA)
  migrate()
  await persistNow()
  for (const k of Object.keys(obj.blobs || {})) {
    const v = obj.blobs[k]
    await idbSet('blobs', k, new Blob([fromB64(v.data)], { type: v.type || 'application/octet-stream' }))
  }
}
