import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { initDB, run } from '../src/db.js'
import { SOURCES, runSearch, groupResults, scopeOptions, sourceForScope, labelForKind, KIND_ORDER } from '../src/search/index.js'

const t = (k) => k

beforeAll(async () => {
  const wasm = fs.readFileSync(path.resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
  globalThis.__SQL_WASM__ = wasm
  await initDB()
  run("INSERT INTO notes (title, body, tags, folder, pinned, created_at, updated_at) VALUES ('تسعير العميل','سعر الساعة ٢٠٠ جنيه','تسعير','عمل','0','2026-12-11T10:00:00Z','2026-12-11T10:00:00Z')")
  run("INSERT INTO links (url, platform, title, author, thumb, description, note, tags, category, snapshot, created_at) VALUES ('https://vitejs.dev/guide','vite','دليل فيت','','','','','build','','', '2026-12-11T10:01:00Z')")
  run("INSERT INTO ideas (text, kind, status, tags, created_at) VALUES ('فكرة ساحة SQL','idea','new','sql','2026-12-11T10:02:00Z')")
  run("INSERT INTO error_entries (error, context, solution, tags, solved, uses, created_at, updated_at) VALUES ('TypeError: undefined is not a function','vite build','اتأكد من الاستيراد','react',1,0,'2026-12-11T10:03:00Z','2026-12-11T10:03:00Z')")
  run("INSERT INTO clipboard_items (kind, text, pinned, uses, created_at) VALUES ('code','const total = price * hours;',0,0,'2026-12-11T10:04:00Z')")
  run("INSERT INTO api_requests (name, method, url, headers, body, created_at, updated_at) VALUES ('طلبات العملاء','GET','https://api.example.com/customers','','', '2026-12-11T10:05:00Z','2026-12-11T10:05:00Z')")
})

describe('search registry', () => {
  it('declares one source per tool with a unique id', () => {
    const ids = SOURCES.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual(expect.arrayContaining(['notes', 'links', 'ideas', 'errors', 'clipboard', 'api']))
    expect(SOURCES.every((s) => typeof s.run === 'function' && typeof s.label === 'function')).toBe(true)
  })

  it('finds a note by its body', () => {
    const hits = runSearch('سعر الساعة', { t })
    expect(hits.some((h) => h.kind === 'note' && h.title === 'تسعير العميل')).toBe(true)
  })

  it('finds the new tools too', () => {
    expect(runSearch('price * hours', { t }).some((h) => h.kind === 'clip')).toBe(true)
    expect(runSearch('customers', { t }).some((h) => h.kind === 'api')).toBe(true)
  })

  it('narrows to one scope', () => {
    const onlyLinks = runSearch('vite', { scope: 'links', t })
    expect(onlyLinks.length).toBeGreaterThan(0)
    expect(onlyLinks.every((h) => h.kind === 'link')).toBe(true)
    expect(runSearch('vite', { scope: 'ideas', t })).toEqual([])
  })

  it('keeps the archived alias working', () => {
    expect(sourceForScope('archived').map((s) => s.id)).toEqual(['ask'])
  })

  it('returns nothing for an empty query and survives a broken source', () => {
    expect(runSearch('   ', { t })).toEqual([])
    const broken = [{ id: 'x', kind: 'x', label: () => 'x', run() { throw new Error('boom') } }, ...SOURCES]
    expect(runSearch('vite', { t }, broken).length).toBeGreaterThan(0)
  })

  it('groups results in a stable order', () => {
    const groups = groupResults(runSearch('vite', { t }))
    const kinds = groups.map(([k]) => k)
    const positions = kinds.map((k) => KIND_ORDER.indexOf(k))
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    expect(labelForKind('audio', 'ar')).toBe('التسجيلات')
  })

  it('offers a chip per source plus all and archived', () => {
    const opts = scopeOptions('ar')
    expect(opts[0].id).toBe('all')
    expect(opts.at(-1).id).toBe('archived')
    expect(opts.length).toBe(SOURCES.length + 2)
  })
})
