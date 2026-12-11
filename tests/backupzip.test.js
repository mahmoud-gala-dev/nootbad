import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { initDB, idbSet, idbGet, idbKeys, run, all } from '../src/db.js'
import { buildBackupZip, importBackupBuffer, makeSnapshot, listSnapshots } from '../src/backup.js'
import { unzipStore, unzipText } from '../src/zip.js'

beforeAll(async () => {
  const wasm = fs.readFileSync(path.resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
  globalThis.__SQL_WASM__ = wasm
  await initDB()
})

describe('full backup zip', () => {
  it('carries the database and every stored file', async () => {
    await idbSet('blobs', 'wp-test1', new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' }))
    await idbSet('blobs', 'img-test2', new Blob([new Uint8Array([9, 9, 9])], { type: 'image/jpeg' }))
    run("INSERT INTO notes (title, body, tags, pinned, created_at, updated_at) VALUES ('قبل النسخة','نص','',0,'2026-12-11','2026-12-11')")

    const built = await buildBackupZip({ reason: 'test' })
    const files = unzipStore(built.zip)
    const names = files.map((f) => f.name)
    expect(names).toContain('nootbad.sqlite')
    expect(names).toContain('manifest.json')
    expect(names).toContain('blobs/wp-test1')
    expect(names).toContain('blobs/img-test2')
    const manifest = JSON.parse(unzipText(files, 'manifest.json'))
    expect(manifest.app).toBe('nootbad')
    expect(manifest.blobs.length).toBeGreaterThanOrEqual(2)
    expect(built.blobCount).toBeGreaterThanOrEqual(2)
  })

  it('restores the database and the files from the zip', async () => {
    const built = await buildBackupZip({ reason: 'roundtrip' })
    run('DELETE FROM notes')
    for (const key of await idbKeys('blobs')) await idbSet('blobs', key, null)
    const res = await importBackupBuffer(built.zip)
    expect(res.kind).toBe('zip')
    expect(res.restored).toBeGreaterThanOrEqual(2)
    expect(all("SELECT title FROM notes WHERE title = 'قبل النسخة'").length).toBe(1)
    const blob = await idbGet('blobs', 'wp-test1')
    expect(blob).toBeTruthy()
    expect(new Uint8Array(await blob.arrayBuffer())[0]).toBe(1)
  })

  it('still opens a bare sqlite file from the old backups', async () => {
    const built = await buildBackupZip({ reason: 'sqlite-only' })
    const sqlite = unzipStore(built.zip).find((f) => f.name === 'nootbad.sqlite')
    const res = await importBackupBuffer(sqlite.data)
    expect(res.kind).toBe('sqlite')
  })

  it('records how many files a snapshot points at', async () => {
    const snap = await makeSnapshot('test')
    expect(snap.blobCount).toBeGreaterThanOrEqual(2)
    const list = await listSnapshots()
    expect(list[0].blobCount).toBeGreaterThanOrEqual(2)
  })

  it('rejects a zip that is not a Nootbad backup', async () => {
    const { zipStore } = await import('../src/zip.js')
    const junk = zipStore([{ name: 'hello.txt', data: 'hi' }])
    await expect(importBackupBuffer(junk)).rejects.toThrow()
  })
})
