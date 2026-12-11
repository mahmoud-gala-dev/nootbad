import { exportDatabase, importDatabase, idbGet, idbSet, idbKeys, idbDel, one, run, persistNow } from './db.js'
import { zipStore, unzipStore, unzipText } from './zip.js'

const STORE = 'backups'
const MAX = 7

const toBytes = (buf) => (buf instanceof Uint8Array ? buf : new Uint8Array(buf))

// Every image and the wallpaper live in the blob store, not in the database.
// A backup that only carries the database therefore loses the files, so a
// backup here is one zip: the sqlite file, every blob, and a manifest.
export async function buildBackupZip({ reason = 'manual', dbBytes = null, blobKeys = null } = {}) {
  await persistNow()
  const sqlite = dbBytes ? toBytes(dbBytes) : toBytes(exportDatabase())
  const keys = blobKeys || (await idbKeys('blobs'))
  const files = []
  const found = []
  for (const key of keys) {
    const blob = await idbGet('blobs', key)
    if (!blob) continue
    const data = new Uint8Array(await blob.arrayBuffer())
    files.push({ name: 'blobs/' + key, data })
    found.push({ key, type: blob.type || '', bytes: data.length })
  }
  files.push({ name: 'nootbad.sqlite', data: sqlite })
  const manifest = {
    app: 'nootbad',
    version: 2,
    kind: 'full',
    reason,
    exported_at: new Date().toISOString(),
    blobs: found,
  }
  files.push({ name: 'manifest.json', data: JSON.stringify(manifest, null, 2) })
  const zip = zipStore(files)
  return { zip, manifest, size: zip.length, blobCount: found.length }
}

export function backupFileName(stamp = new Date()) {
  return 'nootbad-' + stamp.toISOString().slice(0, 10) + '.zip'
}

export function downloadBytes(bytes, filename, type = 'application/zip') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([bytes], { type }))
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

export async function makeSnapshot(reason = 'manual') {
  await persistNow()
  const bytes = exportDatabase()
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const blobKeys = await idbKeys('blobs')
  const ts = new Date().toISOString()
  const key = 'bk-' + ts
  await idbSet(STORE, key, { ts, reason, bytes: buf, blobKeys })
  run("INSERT OR REPLACE INTO settings (key, value) VALUES ('last_backup', ?)", [ts])
  await persistNow()
  const keys = (await idbKeys(STORE)).sort()
  while (keys.length > MAX) await idbDel(STORE, keys.shift())
  await syncToFolder(key).catch(() => {})
  return { key, ts, size: buf.byteLength, blobCount: blobKeys.length }
}

export async function listSnapshots() {
  const keys = (await idbKeys(STORE)).sort().reverse()
  const out = []
  for (const k of keys) {
    const v = await idbGet(STORE, k)
    if (v) out.push({ key: k, ts: v.ts, reason: v.reason, size: v.bytes.byteLength, blobCount: (v.blobKeys || []).length })
  }
  return out
}

export async function restoreSnapshot(key) {
  const v = await idbGet(STORE, key)
  if (!v) throw new Error('missing snapshot')
  await importDatabase(v.bytes)
  // the blobs are shared between snapshots on this device; bring back any that
  // were deleted after this snapshot was taken is not possible, so say what is
  // there instead of pretending
  const have = new Set(await idbKeys('blobs'))
  const missing = (v.blobKeys || []).filter((k) => !have.has(k))
  return { missing: missing.length }
}

// Downloads the snapshot as a full zip: that snapshot's database plus the
// files it points at.
export async function downloadSnapshot(key) {
  const v = await idbGet(STORE, key)
  if (!v) return null
  const { zip, size, blobCount } = await buildBackupZip({ reason: 'snapshot:' + key, dbBytes: v.bytes, blobKeys: v.blobKeys || [] })
  downloadBytes(zip, 'nootbad-' + v.ts.slice(0, 10) + '.zip')
  return { size, blobCount }
}

// One download for everything, without creating a snapshot first.
export async function exportBackup() {
  const built = await buildBackupZip({ reason: 'export' })
  downloadBytes(built.zip, backupFileName())
  return built
}

export async function importBackupBuffer(buffer) {
  const bytes = toBytes(buffer)
  let files = null
  try { files = unzipStore(bytes) } catch (e) { files = null }
  if (files) {
    const sqlite = files.find((f) => f.name === 'nootbad.sqlite')
    if (!sqlite) throw new Error('الملف المضغوط مش نسخة نوتباد — مفيش قاعدة بيانات جواه')
    await importDatabase(sqlite.data.buffer.slice(sqlite.data.byteOffset, sqlite.data.byteOffset + sqlite.data.byteLength))
    let restored = 0
    for (const f of files) {
      if (!f.name.startsWith('blobs/')) continue
      const key = f.name.slice('blobs/'.length)
      const type = guessType(key)
      await idbSet('blobs', key, new Blob([f.data], { type }))
      restored += 1
    }
    const manifest = unzipText(files, 'manifest.json')
    return { kind: 'zip', restored, manifest: manifest ? JSON.parse(manifest) : null }
  }
  // an older backup: a bare sqlite file
  await importDatabase(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  return { kind: 'sqlite', restored: 0, manifest: null }
}

function guessType(key) {
  const k = String(key || '').toLowerCase()
  if (k.endsWith('.png')) return 'image/png'
  if (k.endsWith('.jpg') || k.endsWith('.jpeg')) return 'image/jpeg'
  if (k.endsWith('.webp')) return 'image/webp'
  if (k.endsWith('.gif')) return 'image/gif'
  return 'application/octet-stream'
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
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function'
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

// The daily copy written to the chosen folder is the same full zip, so the
// folder copy carries the images too.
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
  const { zip } = await buildBackupZip({ reason: 'folder', dbBytes: v.bytes, blobKeys: v.blobKeys || [] })
  const fh = await handle.getFileHandle('nootbad-' + v.ts.slice(0, 10) + '.zip', { create: true })
  const w = await fh.createWritable()
  await w.write(new Blob([zip], { type: 'application/zip' }))
  await w.close()
}
