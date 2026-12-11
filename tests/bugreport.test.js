import { describe, it, expect } from 'vitest'
import { buildBugReport, envFacts, numberedSteps, severityLabel } from '../src/bugreport.js'
import { diffLines, inlineDiff, diffToText, hoursCsv } from '../src/devtools.js'

describe('bug report builder', () => {
  it('numbers steps and drops bullets the user typed', () => {
    expect(numberedSteps('افتح المفكرة\n2. اكتب ملاحظة\n- دوس حفظ\n\n')).toEqual([
      '1. افتح المفكرة',
      '2. اكتب ملاحظة',
      '3. دوس حفظ',
    ])
  })

  it('fills a placeholder instead of an empty steps block', () => {
    const r = buildBugReport({ title: 'حفظ' })
    expect(r).toContain('1. (اكتب الخطوات)')
    expect(r).toContain('بلاغ: حفظ')
  })

  it('carries severity, environment and screenshots', () => {
    const env = envFacts({ ua: 'Mozilla/5.0 Chrome/121.0 Safari/537.36', w: 390, h: 844, lang: 'ar', tz: 'Africa/Cairo', theme: 'dark', version: 'v1.9' })
    const r = buildBugReport({ title: 'زرار', steps: 'a', expected: 'يبقى شغال', actual: 'مش شغال', severity: 'high', env, shots: ['shot.png'] })
    expect(env.browser).toBe('Chrome 121')
    expect(r).toContain('Chrome 121 · 390×844 · عربي (RTL) · Africa/Cairo · غامق · Nootbad v1.9')
    expect(r).toContain('مانعة للشغل')
    expect(r).toContain('shot.png')
    expect(r).toContain('**المتوقع:** يبقى شغال')
  })

  it('speaks English when asked', () => {
    expect(severityLabel('med', 'en')).toBe('normal')
    expect(buildBugReport({ title: 'x', lang: 'en' })).toContain('**Expected:**')
  })
})

describe('diff extras', () => {
  it('ignores whitespace only when asked', () => {
    const strict = diffLines('a  b\nc', 'a b\nc')
    const loose = diffLines('a  b\nc', 'a b\nc', { ignoreWhitespace: true })
    expect(strict.stats.added).toBe(1)
    expect(loose.stats.added).toBe(0)
    expect(loose.identical).toBe(true)
  })

  it('marks the words that changed', () => {
    const segs = inlineDiff('const x = 1', 'const y = 1')
    const added = segs.filter((s) => s.t === 'add').map((s) => s.s).join('')
    const removed = segs.filter((s) => s.t === 'del').map((s) => s.s).join('')
    expect(added).toBe('y')
    expect(removed).toBe('x')
  })

  it('prints a unified-ish text diff', () => {
    const d = diffLines('a\nb', 'a\nc')
    expect(diffToText(d)).toBe('  a\n- b\n+ c')
  })
})

describe('hours csv', () => {
  it('writes a header and one row per entry', () => {
    const csv = hoursCsv([{ day: '2026-12-11', start: '09:00', finish: '17:00', brk: 30, minutes: 450, task: 'مراجعة, كود' }])
    const lines = csv.split('\n')
    expect(lines[0]).toBe('day,start,finish,break_minutes,minutes,hours,task')
    expect(lines[1]).toBe('2026-12-11,09:00,17:00,30,450,7.5,"مراجعة, كود"')
  })

  it('handles an empty list', () => {
    expect(hoursCsv([]).split('\n').length).toBe(1)
  })
})
