import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import initSqlJsReal from 'sql.js/dist/sql-wasm.js'
import { initDB, all, run, exportAll, importAll, exportDatabase, importDatabase, getSetting, setSetting, storageStats } from '../src/db.js'

beforeAll(async () => {
  const wasm = fs.readFileSync(path.resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
  globalThis.__SQL_WASM__ = wasm
  await initDB()
})

describe('database export / import round trip', () => {
  it('keeps notes, links and settings through a full export and import', async () => {
    run('INSERT INTO notes (title, body, tags, pinned, created_at, updated_at) VALUES (?,?,?,?,?,?)',
      ['ملاحظة اختبار', 'نص عربي للتصدير', 'وسم', 0, '2026-12-09T20:00:00.000Z', '2026-12-09T20:00:00.000Z'])
    run('INSERT INTO links (url, platform, title, author, thumb, description, note, tags, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      ['https://example.com/a', 'example', 'رابط اختبار', '', '', '', '', '', '2026-12-09T20:01:00.000Z'])
    setSetting('sync.gist', 'abc123')
    const before = storageStats()

    const dump = await exportAll()
    expect(dump.app).toBe('nootbad')
    expect(typeof dump.db).toBe('string')

    run('DELETE FROM notes')
    run('DELETE FROM links')
    setSetting('sync.gist', '')
    expect(storageStats().notes).toBe(0)

    await importAll(dump)
    expect(storageStats().notes).toBe(before.notes)
    expect(storageStats().links).toBe(before.links)
    expect(all('SELECT title FROM notes WHERE title = ?', ['ملاحظة اختبار']).length).toBe(1)
    expect(getSetting('sync.gist')).toBe('abc123')
  })

  it('round-trips the raw sqlite bytes', async () => {
    run('INSERT INTO notes (title, body, tags, pinned, created_at, updated_at) VALUES (?,?,?,?,?,?)',
      ['ملاحظة خام', 'خام', '', 0, '2026-12-09T20:02:00.000Z', '2026-12-09T20:02:00.000Z'])
    const bytes = exportDatabase()
    expect(bytes.length).toBeGreaterThan(1000)
    await importDatabase(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
    expect(all('SELECT title FROM notes WHERE title = ?', ['ملاحظة خام']).length).toBe(1)
  })

  it('rejects a file that is not a Nootbad backup', async () => {
    await expect(importAll({ app: 'other' })).rejects.toThrow()
  })
})
