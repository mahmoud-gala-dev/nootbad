import { describe, it, expect } from 'vitest'
import { targetAt, passedThreshold, boxRects } from '../src/drag.js'

const rects = [
  { id: 'a', left: 0, top: 0, right: 100, bottom: 100, cx: 50, cy: 50 },
  { id: 'b', left: 110, top: 0, right: 210, bottom: 100, cx: 160, cy: 50 },
]

describe('drag hit testing', () => {
  it('finds the box under the pointer', () => {
    expect(targetAt(50, 50, rects)).toBe('a')
    expect(targetAt(160, 40, rects)).toBe('b')
  })

  it('still picks the nearest box when the pointer is in the gap', () => {
    expect(targetAt(105, 50, rects)).toBe('a')
    expect(targetAt(107, 50, rects)).toBe('b')
  })

  it('gives up when the pointer is far from every box', () => {
    expect(targetAt(900, 900, rects)).toBe(null)
    expect(targetAt(900, 900, rects, { maxDistance: 2000 })).toBe('b')
  })

  it('only starts a drag after a few pixels of movement', () => {
    expect(passedThreshold(1, 1)).toBe(false)
    expect(passedThreshold(4, 4)).toBe(true)
  })

  it('takes a NodeList as well as an array', () => {
    const el = { getAttribute: () => 'n', getBoundingClientRect: () => ({ left: 1, top: 2, width: 4, height: 6 }) }
    const nodeListish = { length: 1, 0: el, [Symbol.iterator]: function* () { yield el } }
    expect(boxRects(nodeListish).length).toBe(1)
  })

  it('reads rects off the elements', () => {
    const fake = [{ getAttribute: () => 'x', getBoundingClientRect: () => ({ left: 5, top: 6, width: 10, height: 20 }) }]
    expect(boxRects(fake)[0]).toMatchObject({ id: 'x', left: 5, top: 6, cx: 10, cy: 16 })
  })
})
