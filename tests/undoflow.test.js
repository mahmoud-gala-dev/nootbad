import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { initDB, run, all } from '../src/db.js'
import { deleteRow, restoreRow, subscribeUndo } from '../src/undoBus.js'

beforeAll(async () => {
  const wasm = fs.readFileSync(path.resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
  globalThis.__SQL_WASM__ = wasm
  await initDB()
})

describe('delete with one shared undo', () => {
  it('removes the row, offers the toast, and puts the same row back', () => {
    run("INSERT INTO ideas (text, kind, status, tags, created_at) VALUES ('فكرة هتتمسح','idea','new','','2026-12-11T10:00:00Z')")
    const row = all("SELECT * FROM ideas WHERE text = 'فكرة هتتمسح'")[0]

    let seen = null
    const off = subscribeUndo((entry) => { seen = entry })
    let refreshed = 0
    const entry = deleteRow('ideas', row, { refresh: () => { refreshed += 1 } })
    off()

    expect(seen).toBeTruthy()
    expect(seen.label).toContain('فكرة هتتمسح')
    expect(all("SELECT * FROM ideas WHERE text = 'فكرة هتتمسح'").length).toBe(0)
    expect(refreshed).toBe(1)

    expect(restoreRow(entry)).toBe(true)
    const back = all("SELECT * FROM ideas WHERE text = 'فكرة هتتمسح'")
    expect(back.length).toBe(1)
    expect(back[0].id).toBe(row.id)
    expect(refreshed).toBe(2)
  })

  it('ignores a row without an id and never deletes a table it does not know', () => {
    expect(deleteRow('ideas', { text: 'no id' })).toBe(null)
    expect(() => deleteRow('ideas; drop table ideas', { id: 1 })).toThrow()
  })
})
