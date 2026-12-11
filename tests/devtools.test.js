import { describe, it, expect } from 'vitest'
import { formatJson, parseCsv, csvToJson, jsonToCsv, diffLines, diffSummary, buildDiffAiPrompt, hoursBetween, fmtMinutes } from '../src/devtools.js'

describe('json', () => {
  it('pretty prints and minifies', () => {
    expect(formatJson('{"a":1}').text).toBe('{\n  "a": 1\n}')
    expect(formatJson('{ "a": 1 }', { minify: true }).text).toBe('{"a":1}')
  })
  it('reports the line of a syntax error', () => {
    const r = formatJson('{\n  "a": 1,\n  "b": }\n')
    expect(r.ok).toBe(false)
    expect(r.line).toBe(3)
  })
  it('counts keys', () => {
    expect(formatJson('{"a":{"b":1},"c":[{"d":2}]}').keys).toBe(4)
  })
})

describe('csv', () => {
  it('parses quotes and commas inside fields', () => {
    const rows = parseCsv('name,note\n"حسن, علي","قال ""تمام"""\n')
    expect(rows).toEqual([['name', 'note'], ['حسن, علي', 'قال "تمام"']])
  })
  it('converts csv to json objects', () => {
    const r = csvToJson('a,b\n1,2\n3,4')
    expect(r.ok).toBe(true)
    expect(r.rows).toBe(2)
    expect(JSON.parse(r.json)[1]).toEqual({ a: '3', b: '4' })
  })
  it('converts json back to csv and escapes', () => {
    const r = jsonToCsv('[{"a":"x,y","b":1},{"a":"z"}]')
    expect(r.ok).toBe(true)
    expect(r.csv.split('\n')[0]).toBe('a,b')
    expect(r.csv).toContain('"x,y"')
  })
  it('refuses non object arrays', () => {
    expect(jsonToCsv('[1,2]').ok).toBe(false)
  })
})

describe('diff', () => {
  it('marks added and removed lines', () => {
    const d = diffLines('a\nb\nc', 'a\nB\nc')
    expect(d.ok).toBe(true)
    expect(d.stats.removed).toBe(1)
    expect(d.stats.added).toBe(1)
    expect(d.stats.same).toBe(2)
  })
  it('detects identical text', () => {
    expect(diffLines('x\ny', 'x\ny').identical).toBe(true)
  })
  it('summarises only changed lines', () => {
    const d = diffLines('a\nb', 'a\nc')
    const s = diffSummary(d)
    expect(s).toContain('- b')
    expect(s).toContain('+ c')
    expect(s).not.toContain('- a')
  })
})

describe('ai prompt', () => {
  it('carries the diff and the question', () => {
    const p = buildDiffAiPrompt({ mode: 'review', diffText: '- a\n+ b', question: 'ده آمن؟' })
    expect(p).toContain('PR')
    expect(p).toContain('- a')
    expect(p).toContain('ده آمن؟')
  })
})

describe('hours', () => {
  it('computes a normal day minus break', () => {
    const r = hoursBetween('09:00', '17:30', 45)
    expect(r.minutes).toBe(465)
    expect(r.decimal).toBe(7.75)
    expect(r.text).toContain('7 ساعة')
  })
  it('handles a shift past midnight', () => {
    expect(hoursBetween('22:00', '02:00').minutes).toBe(240)
  })
  it('rejects a break longer than the shift', () => {
    expect(hoursBetween('09:00', '10:00', 90).ok).toBe(false)
  })
  it('formats minutes', () => {
    expect(fmtMinutes(60)).toBe('1 ساعة')
    expect(fmtMinutes(90)).toBe('1 ساعة و30 دقيقة')
  })
})
