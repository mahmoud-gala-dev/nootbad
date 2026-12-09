import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { initDB, all, run } from '../src/db.js'
import { saveRevision, listRevisions, restoreRevision, snapshotDue, resetRevisionClock, REVISION_KEEP } from '../src/revisions.js'

beforeAll(async () => {
  const wasm = fs.readFileSync(path.resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
  globalThis.__SQL_WASM__ = wasm
  await initDB()
})

describe('note version history', () => {
  let id = 0
  beforeEach(() => {
    resetRevisionClock()
    run('INSERT INTO notes (title, body, tags, pinned, created_at, updated_at) VALUES (?,?,?,?,?,?)',
      ['سجل', 'النسخة الأولى', '', 0, '2026-12-09T20:00:00.000Z', '2026-12-09T20:00:00.000Z'])
    id = all('SELECT last_insert_rowid() AS id')[0].id
  })

  it('snapshots the first save, then throttles to one a minute', () => {
    const t0 = Date.parse('2026-12-09T20:00:00.000Z')
    expect(saveRevision(id, { title: 'سجل', body: 'النسخة الأولى' }, t0)).toBe(true)
    expect(saveRevision(id, { title: 'سجل', body: 'النسخة التانية' }, t0 + 5000)).toBe(false)
    expect(saveRevision(id, { title: 'سجل', body: 'النسخة التالتة' }, t0 + 61000)).toBe(true)
    expect(listRevisions(id).length).toBe(2)
  })

  it('does not snapshot when nothing changed', () => {
    const t0 = Date.parse('2026-12-09T20:00:00.000Z')
    saveRevision(id, { title: 'سجل', body: 'نفس النص' }, t0)
    expect(saveRevision(id, { title: 'سجل', body: 'نفس النص' }, t0 + 120000)).toBe(false)
  })

  it('restores an older revision into the note', () => {
    const t0 = Date.parse('2026-12-09T20:00:00.000Z')
    saveRevision(id, { title: 'سجل', body: 'النسخة القديمة' }, t0)
    run('UPDATE notes SET body = ? WHERE id = ?', ['النسخة الجديدة', id])
    const revs = listRevisions(id)
    expect(revs.length).toBeGreaterThan(0)
    restoreRevision(id, revs[0])
    expect(all('SELECT body FROM notes WHERE id = ?', [id])[0].body).toBe('النسخة القديمة')
  })

  it('keeps at most the configured number of revisions', () => {
    const t0 = Date.parse('2026-12-09T20:00:00.000Z')
    for (let i = 0; i < REVISION_KEEP + 8; i++) saveRevision(id, { title: 'سجل', body: 'نسخة ' + i }, t0 + i * 120000)
    expect(listRevisions(id, 100).length).toBeLessThanOrEqual(REVISION_KEEP)
  })

  it('snapshotDue is pure', () => {
    expect(snapshotDue({ last: null, draft: { body: 'x' }, lastAtMs: 0, nowMs: 1 })).toBe(true)
    expect(snapshotDue({ last: { body: 'x', title: '' }, draft: { body: 'x' }, lastAtMs: 0, nowMs: 1 })).toBe(false)
    expect(snapshotDue({ last: { body: 'x', title: '' }, draft: { body: 'y' }, lastAtMs: 0, nowMs: 1 })).toBe(true)
    expect(snapshotDue({ last: { body: 'x', title: '' }, draft: { body: 'y' }, lastAtMs: 1000, nowMs: 2000 })).toBe(false)
  })
})
