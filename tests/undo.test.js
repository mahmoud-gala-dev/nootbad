import { describe, it, expect } from 'vitest'
import { createUndo, buildReinsert, deletePlan, isSafeTable, UNDO_MS } from '../src/undo.js'

describe('unified undo', () => {
  it('keeps one entry alive for the undo window', () => {
    let clock = 1000
    const undo = createUndo(() => clock)
    undo.push({ table: 'notes', row: { id: 1 } })
    expect(undo.alive()).toBe(true)
    clock += UNDO_MS + 1
    expect(undo.alive()).toBe(false)
    expect(undo.peek()).toBeTruthy()
    expect(undo.take()).toBeTruthy()
    expect(undo.peek()).toBe(null)
  })

  it('builds the exact insert that puts a deleted row back', () => {
    const row = { id: 7, title: 'ملاحظة', body: 'نص', pinned: 0 }
    const { sql, params } = buildReinsert('notes', row)
    expect(sql).toBe('INSERT OR REPLACE INTO notes (id, title, body, pinned) VALUES (?, ?, ?, ?)')
    expect(params).toEqual([7, 'ملاحظة', 'نص', 0])
  })

  it('refuses table names that are not plain identifiers', () => {
    expect(isSafeTable('notes')).toBe(true)
    expect(isSafeTable('notes; drop table x')).toBe(false)
    expect(() => buildReinsert('notes; drop', { id: 1 })).toThrow()
  })

  it('labels the toast with something recognisable', () => {
    const plan = deletePlan('ideas', { id: 3, text: 'فكرة عن ساحة SQL' })
    expect(plan.label).toContain('ساحة SQL')
    expect(plan.undo.sql).toContain('INSERT OR REPLACE INTO ideas')
  })
})
