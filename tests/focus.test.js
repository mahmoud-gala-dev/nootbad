import { describe, it, expect } from 'vitest'
import { fmtClock, minutesOf, elapsedSeconds, remainingSeconds, progress, parseRun, summarize, dayOf, humanDuration, lastNDays, weeklySummary, perTaskTotals } from '../src/focus.js'

describe('focus clock', () => {
  it('prints minutes:seconds and hours when needed', () => {
    expect(fmtClock(0)).toBe('0:00')
    expect(fmtClock(65)).toBe('1:05')
    expect(fmtClock(600)).toBe('10:00')
    expect(fmtClock(3725)).toBe('1:02:05')
    expect(fmtClock(-5)).toBe('0:00')
    expect(fmtClock('oops')).toBe('0:00')
  })

  it('counts whole minutes', () => {
    expect(minutesOf(59)).toBe(1)
    expect(minutesOf(60)).toBe(1)
    expect(minutesOf(1500)).toBe(25)
    expect(minutesOf(0)).toBe(0)
  })
})

describe('human duration', () => {
  it('says seconds under a minute instead of "0 minutes"', () => {
    expect(humanDuration(12)).toBe('12 ثانية')
    expect(humanDuration(90)).toBe('1 دقيقة و30 ثانية')
    expect(humanDuration(1500)).toBe('25 دقيقة')
    expect(humanDuration(3900)).toBe('1 ساعة و5 دقيقة')
    expect(humanDuration(12, 'en')).toBe('12s')
    expect(humanDuration(3720, 'en')).toBe('1h 2m')
  })
})

describe('elapsed time', () => {
  const t0 = Date.parse('2026-12-11T10:00:00.000Z')

  it('adds the banked seconds to the running stretch', () => {
    expect(elapsedSeconds(0, '2026-12-11T10:00:00.000Z', t0 + 65_000)).toBe(65)
    expect(elapsedSeconds(120, '2026-12-11T10:00:00.000Z', t0 + 60_000)).toBe(180)
  })

  it('returns the banked seconds when paused', () => {
    expect(elapsedSeconds(90, null, t0)).toBe(90)
  })

  it('ignores a broken start stamp', () => {
    expect(elapsedSeconds(30, 'nonsense', t0)).toBe(30)
  })

  it('counts down and stops at zero', () => {
    expect(remainingSeconds(1500, 100)).toBe(1400)
    expect(remainingSeconds(1500, 1600)).toBe(0)
    expect(remainingSeconds(1500, -20)).toBe(1500)
  })

  it('reports progress as a 0..1 fraction', () => {
    expect(progress(100, 25)).toBe(0.25)
    expect(progress(100, 300)).toBe(1)
    expect(progress(0, 10)).toBe(0)
  })
})

describe('saved run state', () => {
  it('reads a run back so a closed window can resume', () => {
    const run = parseRun(JSON.stringify({ mode: 'timer', target: 1500, base: 60, startedAt: '2026-12-11T10:00:00.000Z', taskId: 3 }))
    expect(run).toMatchObject({ mode: 'timer', target: 1500, base: 60, taskId: 3 })
  })

  it('refuses junk instead of resuming a broken run', () => {
    expect(parseRun('')).toBe(null)
    expect(parseRun('{')).toBe(null)
    expect(parseRun(JSON.stringify({ mode: 'timer', target: 0 }))).toBe(null)
    expect(parseRun(JSON.stringify({ mode: 'stopwatch', base: 0 }))).toBe(null)
  })

  it('keeps a paused stopwatch that already has time', () => {
    expect(parseRun(JSON.stringify({ mode: 'stopwatch', base: 42 }))).toMatchObject({ mode: 'stopwatch', base: 42 })
  })
})

describe('today summary', () => {
  it('totals the sessions and finds the longest', () => {
    const s = summarize([{ seconds: 1500 }, { seconds: 600 }, { seconds: 300 }])
    expect(s.count).toBe(3)
    expect(s.totalSeconds).toBe(2400)
    expect(s.minutes).toBe(40)
    expect(s.longest).toBe(1500)
  })

  it('copes with an empty day', () => {
    expect(summarize([])).toEqual({ count: 0, totalSeconds: 0, minutes: 0, longest: 0 })
    expect(summarize(null).count).toBe(0)
  })

  it('takes the day from an ISO stamp', () => {
    expect(dayOf('2026-12-11T10:00:00.000Z')).toBe('2026-12-11')
    expect(dayOf('')).toBe('')
  })
})

describe('week view', () => {
  const now = Date.parse('2026-12-11T12:00:00.000Z')

  it('builds the last seven days, oldest first', () => {
    const days = lastNDays(7, now, 'en')
    expect(days.length).toBe(7)
    expect(days[6].day).toBe(days[6].day)
    expect(new Set(days.map((d) => d.day)).size).toBe(7)
  })

  it('adds up the sessions per day and in total', () => {
    const sessions = [
      { started_at: '2026-12-11T09:00:00.000Z', seconds: 1500, task_id: 1 },
      { started_at: '2026-12-11T11:00:00.000Z', seconds: 600, task_id: 1 },
      { started_at: '2026-12-09T08:00:00.000Z', seconds: 300, task_id: 2 },
      { started_at: '2026-11-01T08:00:00.000Z', seconds: 9999, task_id: 2 },
    ]
    const w = weeklySummary(sessions, { nowMs: now, days: 7, lang: 'en' })
    expect(w.totalSeconds).toBe(2400)
    expect(w.count).toBe(3)
    expect(w.longest).toBe(1500)
    expect(w.days.reduce((n, d) => n + d.seconds, 0)).toBe(2400)
  })

  it('ranks the tasks by time', () => {
    const totals = perTaskTotals([{ task_id: 1, seconds: 600 }, { task_id: 1, seconds: 300 }, { task_id: 2, seconds: 1200 }], [{ id: 1, title: 'مراجعة' }, { id: 2, title: 'تقرير' }])
    expect(totals[0]).toMatchObject({ id: 2, title: 'تقرير', seconds: 1200 })
    expect(totals[1]).toMatchObject({ id: 1, title: 'مراجعة', seconds: 900 })
  })
})
