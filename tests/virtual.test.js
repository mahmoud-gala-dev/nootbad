import { describe, it, expect } from 'vitest'
import { windowRange, shouldVirtualize, sliceWindow } from '../src/virtual.js'

describe('virtual list windowing', () => {
  it('renders the visible rows plus overscan', () => {
    const r = windowRange({ scrollTop: 0, viewport: 600, rowHeight: 60, count: 1000, overscan: 5 })
    expect(r.start).toBe(0)
    expect(r.end).toBe(15)
    expect(r.height).toBe(900)
    expect(r.total).toBe(60000)
  })

  it('moves the window with the scroll position', () => {
    const r = windowRange({ scrollTop: 6000, viewport: 600, rowHeight: 60, count: 1000, overscan: 5 })
    expect(r.start).toBe(95)
    expect(r.end).toBe(115)
    expect(r.top).toBe(5700)
  })

  it('never runs past the end of the list', () => {
    const r = windowRange({ scrollTop: 60000, viewport: 600, rowHeight: 60, count: 1000, overscan: 5 })
    expect(r.end).toBe(1000)
    expect(sliceWindow(Array.from({ length: 1000 }, (_, i) => i), r).at(-1)).toBe(999)
  })

  it('handles an empty list and a zero row height', () => {
    expect(windowRange({ count: 0 }).end).toBe(0)
    expect(windowRange({ count: 10, rowHeight: 0 }).end).toBe(0)
  })

  it('only switches on for long lists', () => {
    expect(shouldVirtualize(59)).toBe(false)
    expect(shouldVirtualize(61)).toBe(true)
  })
})

describe('incremental chunks for tall rows', () => {
  it('starts with one chunk and grows by one', async () => {
    const { initialCount, nextCount, hasMore, nearBottom } = await import('../src/incremental.js')
    expect(initialCount(500)).toBe(40)
    expect(initialCount(12)).toBe(12)
    expect(nextCount(40, 500)).toBe(80)
    expect(nextCount(480, 500)).toBe(500)
    expect(hasMore(40, 500)).toBe(true)
    expect(hasMore(500, 500)).toBe(false)
    expect(nearBottom({ scrollTop: 900, scrollHeight: 1400, clientHeight: 600 })).toBe(true)
    expect(nearBottom({ scrollTop: 0, scrollHeight: 4000, clientHeight: 600 })).toBe(false)
  })
})
