import { describe, it, expect } from 'vitest'
import { openWindow, focusWindow, closeWindow, minimizeWindow, toggleMaximize, toggleShowDesktop, cycleTarget, visibleCount, clampGeom, nextZ, BASE_Z } from '../src/windows.js'

const win = (id, appId, z, extra = {}) => ({ id, appId, z, min: false, max: false, x: 10, y: 10, w: 800, h: 600, ...extra })

describe('window bookkeeping', () => {
  it('opens a new window above the others', () => {
    const wins = openWindow([], { id: 'w1', appId: 'notes', geom: { x: 40, y: 50, w: 700, h: 500 } })
    expect(wins).toHaveLength(1)
    expect(wins[0].z).toBe(BASE_Z + 1)
    expect(wins[0].x).toBe(40)
    expect(nextZ(wins)).toBe(BASE_Z + 2)
  })

  it('focuses the existing window instead of opening a second copy', () => {
    let wins = openWindow([], { id: 'w1', appId: 'notes' })
    wins = openWindow(wins, { id: 'w2', appId: 'notes' })
    expect(wins).toHaveLength(1)
    expect(wins[0].z).toBe(BASE_Z + 2)
  })

  it('un-minimizes a window when it is focused', () => {
    let wins = [win('w1', 'notes', 11, { min: true })]
    wins = focusWindow(wins, 'w1')
    expect(wins[0].min).toBe(false)
    expect(wins[0].z).toBe(BASE_Z + 2)
  })

  it('closes, minimizes and toggles maximize', () => {
    let wins = [win('w1', 'notes', 11), win('w2', 'diff', 12)]
    expect(closeWindow(wins, 'w1').map((w) => w.id)).toEqual(['w2'])
    expect(minimizeWindow(wins, 'w2')[1].min).toBe(true)
    const maxed = toggleMaximize(wins, 'w2')
    expect(maxed[1].max).toBe(true)
    expect(maxed[1].z).toBe(BASE_Z + 3)
    expect(toggleMaximize(maxed, 'w2')[1].max).toBe(false)
  })

  it('show desktop hides everything, and again brings it back', () => {
    const wins = [win('w1', 'notes', 11), win('w2', 'diff', 12)]
    const hidden = toggleShowDesktop(wins)
    expect(hidden.every((w) => w.min)).toBe(true)
    expect(visibleCount(hidden)).toBe(0)
    expect(toggleShowDesktop(hidden).some((w) => w.min)).toBe(false)
  })

  it('cycles to the window that has been in the background longest', () => {
    const wins = [win('w1', 'notes', 30), win('w2', 'diff', 11), win('w3', 'ask', 12, { min: true })]
    expect(cycleTarget(wins)).toBe('w2')
    expect(cycleTarget([win('w1', 'notes', 11)])).toBe(null)
  })

  it('clamps a saved geometry to the visible screen', () => {
    expect(clampGeom({ x: -5000, y: -20, w: 99999, h: 20 }, { width: 1280, height: 800 }))
      .toEqual({ x: -1120, y: 0, w: 1280, h: 220 })
  })
})
