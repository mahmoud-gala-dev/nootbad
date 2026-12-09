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
}

export async function initDB() {
  SQL = await initSqlJs({ locateFile: () => wasmUrl })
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

export function nowISO() {
  return new Date().toISOString()
}
