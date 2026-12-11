import { describe, it, expect } from 'vitest'
import { splitStatements, isReadOnly, csvFromRows, tablesFromExec, describeError, SAMPLE_SEED, formatCell } from '../src/sqlbox.js'

describe('sql sandbox helpers', () => {
  it('splits statements on semicolons', () => {
    expect(splitStatements('select 1;\nselect 2;')).toEqual(['select 1', 'select 2'])
    expect(splitStatements('  ')).toEqual([])
  })

  it('tells a write from a read', () => {
    expect(isReadOnly('select * from customers')).toBe(true)
    expect(isReadOnly('  WITH x AS (select 1) select * from x')).toBe(true)
    expect(isReadOnly('delete from customers')).toBe(false)
    expect(isReadOnly('drop table customers')).toBe(false)
  })

  it('turns rows into csv with quoting', () => {
    const csv = csvFromRows(['name', 'note'], [['أحمد', 'a,b'], ['منى', 'say "hi"']])
    expect(csv.split('\n')[0]).toBe('name,note')
    expect(csv).toContain('"a,b"')
    expect(csv).toContain('"say ""hi"""')
  })

  it('reads the shape sql.js returns', () => {
    const tables = tablesFromExec([{ columns: ['a'], values: [[1], [2]] }, { columns: [], values: [] }])
    expect(tables[0].rows).toBe(2)
    expect(tables[0].columns).toEqual(['a'])
  })

  it('explains the common errors in Arabic', () => {
    expect(describeError(new Error('no such table: foo'))).toContain('مفيش جدول')
    expect(describeError(new Error('syntax error near "selct"'))).toContain('صياغة')
  })

  it('ships a seed with two tables', () => {
    expect(SAMPLE_SEED).toContain('CREATE TABLE customers')
    expect(SAMPLE_SEED).toContain('CREATE TABLE orders')
    expect(formatCell(null)).toBe('')
    expect(formatCell(new Uint8Array(4))).toBe('[4 bytes]')
  })
})
