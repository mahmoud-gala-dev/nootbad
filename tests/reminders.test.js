import { describe, it, expect } from 'vitest'
import { dueNotes, isDue } from '../src/reminders.js'

const now = '2026-12-09T20:00:00.000Z'

describe('reminder trigger', () => {
  it('fires only for reminders that are due and not done', () => {
    const rows = [
      { id: 1, title: 'past', reminder_at: '2026-12-09T19:00:00.000Z', reminder_done: 0 },
      { id: 2, title: 'future', reminder_at: '2026-12-09T21:00:00.000Z', reminder_done: 0 },
      { id: 3, title: 'done', reminder_at: '2026-12-09T18:00:00.000Z', reminder_done: 1 },
      { id: 4, title: 'none', reminder_at: '', reminder_done: 0 },
      { id: 5, title: 'exactly now', reminder_at: now, reminder_done: 0 },
    ]
    expect(dueNotes(rows, now).map((r) => r.id)).toEqual([1, 5])
  })

  it('isDue handles a single note', () => {
    expect(isDue({ reminder_at: '2026-12-09T19:00:00.000Z', reminder_done: 0 }, now)).toBe(true)
    expect(isDue({ reminder_at: '2026-12-09T21:00:00.000Z', reminder_done: 0 }, now)).toBe(false)
    expect(isDue({ reminder_at: '2026-12-09T19:00:00.000Z', reminder_done: 1 }, now)).toBe(false)
    expect(isDue(null, now)).toBe(false)
  })
})
