import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import initSqlJs from 'sql.js/dist/sql-wasm.js'
import { MIGRATIONS, LATEST_VERSION, applyMigrations, schemaVersion, tableColumns } from '../src/migrations.js'

let SQL
beforeAll(async () => {
  const wasm = fs.readFileSync(path.resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
  SQL = await initSqlJs({ wasmBinary: wasm })
})

describe('numbered schema migrations', () => {
  it('brings an empty database to the latest version and stamps it', () => {
    const db = new SQL.Database()
    expect(schemaVersion(db)).toBe(0)
    const res = applyMigrations(db)
    expect(res.from).toBe(0)
    expect(res.to).toBe(LATEST_VERSION)
    expect(res.applied).toEqual(MIGRATIONS.map((m) => m.version))
    expect(tableColumns(db, 'notes')).toContain('folder')
    expect(tableColumns(db, 'api_requests')).toContain('url')
  })

  it('does nothing on a second run', () => {
    const db = new SQL.Database()
    applyMigrations(db)
    const again = applyMigrations(db)
    expect(again.applied).toEqual([])
    expect(again.to).toBe(LATEST_VERSION)
  })

  it('upgrades a database that has the old tables but version 0, and keeps its rows', () => {
    const db = new SQL.Database()
    MIGRATIONS[0].up(db)
    db.run("INSERT INTO notes (title, body, tags, pinned, created_at, updated_at) VALUES ('قديمة','نص','',0,'2026-01-01','2026-01-01')")
    const res = applyMigrations(db)
    expect(res.from).toBe(0)
    expect(res.to).toBe(LATEST_VERSION)
    const rows = db.exec('SELECT title FROM notes')
    expect(rows[0].values[0][0]).toBe('قديمة')
  })

  it('stops at a requested version so an old build can still open a new file', () => {
    const db = new SQL.Database()
    const res = applyMigrations(db, MIGRATIONS.slice(0, 2))
    expect(res.to).toBe(2)
    expect(tableColumns(db, 'api_requests')).toEqual([])
    const rest = applyMigrations(db)
    expect(rest.applied).toEqual(MIGRATIONS.slice(2).map((m) => m.version))
  })
})
