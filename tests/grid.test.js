import { describe, it, expect } from 'vitest'
import { gridMetrics, cellFromPoint, nearestFreeCell, assignCells, blockedCells, cellKey } from '../src/grid.js'

const metrics = { cols: 6, cellW: 108, cellH: 118, gap: 10, pad: 14 }

describe('free placement grid', () => {
  it('works out how many boxes fit across', () => {
    expect(gridMetrics(1440).cols).toBeGreaterThan(6)
    expect(gridMetrics(200).cols).toBe(1)
  })

  it('turns a pointer position into a cell', () => {
    expect(cellFromPoint(14 + 5, 14 + 5, metrics)).toEqual({ c: 0, r: 0 })
    expect(cellFromPoint(14 + 118 + 5, 14 + 5, metrics)).toEqual({ c: 1, r: 0 })
    expect(cellFromPoint(14 + 5, 14 + 128 + 5, metrics)).toEqual({ c: 0, r: 1 })
    expect(cellFromPoint(-500, -500, metrics)).toEqual({ c: 0, r: 0 })
  })

  it('keeps a free cell as it is', () => {
    expect(nearestFreeCell({ c: 2, r: 1 }, { cols: 6, taken: [] })).toEqual({ c: 2, r: 1 })
  })

  it('moves to the closest free cell instead of stacking', () => {
    const taken = [{ c: 2, r: 1 }]
    expect(nearestFreeCell({ c: 2, r: 1 }, { cols: 6, taken })).toEqual({ c: 1, r: 1 })
    expect(nearestFreeCell({ c: 0, r: 0 }, { cols: 6, taken: [{ c: 0, r: 0 }] })).toEqual({ c: 1, r: 0 })
  })

  it('never uses a cell the clock widget covers', () => {
    const blocked = [{ c: 0, r: 0 }, { c: 1, r: 0 }]
    expect(nearestFreeCell({ c: 0, r: 0 }, { cols: 6, blocked })).toEqual({ c: 2, r: 0 })
  })

  it('keeps saved cells, heals duplicates, and leaves gaps where the user left them', () => {
    const ids = ['a', 'b', 'c']
    const stored = { a: { c: 3, r: 1 }, b: { c: 3, r: 1 }, c: { c: 0, r: 2 } }
    const cells = assignCells(ids, stored, { cols: 6 })
    expect(cells.a).toEqual({ c: 3, r: 1 })
    expect(cells.b).toEqual({ c: 0, r: 0 })
    expect(cells.c).toEqual({ c: 0, r: 2 })
    expect(new Set(Object.values(cells).map((p) => cellKey(p.c, p.r))).size).toBe(3)
  })

  it('maps the widget rectangle to the cells it covers', () => {
    const cells = blockedCells({ left: 0, top: 0, width: 200, height: 160 }, metrics)
    expect(cells).toContainEqual({ c: 0, r: 0 })
    expect(cells).toContainEqual({ c: 1, r: 1 })
  })
})
