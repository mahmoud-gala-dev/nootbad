import { exportDatabase, importDatabase, idbGet, idbSet, idbKeys, idbDel, one, run, persistNow } from './db.js'

const STORE = 'backups'
const MAX = 7

export async function makeSnapshot(reason = 'manual') {
  await persistNow()
  const bytes = exportDatabase()
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const ts = new Date().toISOString()
  const key = 'bk-' + ts
  await idbSet(STORE, key, { ts, reason, bytes: buf })
  run("INSERT OR REPLACE INTO settings (key, value) VALUES ('last_backup', ?)", [ts])
  await persistNow()
  const keys = (await idbKeys(STORE)).sort()
  while (keys.length > MAX) await idbDel(STORE, keys.shift())
  await syncToFolder(key).catch(() => {})
  return { key, ts, size: buf.byteLength }
}

export async function listSnapshots() {
  const keys = (await idbKeys(STORE)).sort().reverse()
  const out = []
  for (const k of keys) {
    const v = await idbGet(STORE, k)
    if (v) out.push({ key: k, ts: v.ts, reason: v.reason, size: v.bytes.byteLength })
  }
  return out
}

export async function restoreSnapshot(key) {
  const v = await idbGet(STORE, key)
  if (!v) throw new Error('missing snapshot')
  await importDatabase(v.bytes)
}

export async function downloadSnapshot(key) {
  const v = await idbGet(STORE, key)
  if (!v) return
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([v.bytes], { type: 'application/x-sqlite3' }))
  a.download = 'nootbad-' + v.ts.slice(0, 10) + '.sqlite'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

export function lastBackup() {
  const r = one("SELECT value FROM settings WHERE key = 'last_backup'")
  return r ? r.value : null
}

export async function maybeAutoBackup() {
  const last = lastBackup()
  const today = new Date().toISOString().slice(0, 10)
  if (!last || last.slice(0, 10) !== today) return makeSnapshot('auto')
  return null
}

export function canUseFolder() {
  return typeof window.showDirectoryPicker === 'function'
}

export async function pickBackupFolder() {
  if (!canUseFolder()) throw new Error('unsupported')
  const handle = await window.showDirectoryPicker({ mode: 'readwrite', id: 'nootbad-backups' })
  await idbSet('files', 'backupDir', handle)
  return handle.name
}

export async function backupFolderName() {
  const h = await idbGet('files', 'backupDir')
  return h ? h.name : ''
}

export async function forgetBackupFolder() {
  await idbDel('files', 'backupDir')
}

async function syncToFolder(key) {
  const handle = await idbGet('files', 'backupDir')
  if (!handle) return
  try {
    const perm = await handle.queryPermission({ mode: 'readwrite' })
    if (perm !== 'granted') {
      const asked = await handle.requestPermission({ mode: 'readwrite' })
      if (asked !== 'granted') return
    }
  } catch (e) { return }
  const v = await idbGet(STORE, key)
  if (!v) return
  const fh = await handle.getFileHandle('nootbad-' + v.ts.slice(0, 10) + '.sqlite', { create: true })
  const w = await fh.createWritable()
  await w.write(new Blob([v.bytes]))
  await w.close()
}
