import { describe, it, expect } from 'vitest'
import {
  emptyLayout, parseLayout, serializeLayout, withPos, resetPositions,
  toggleHidden, isHidden, clampPos, parseWallpaper, wallpaperCss, GRADIENTS, SOLIDS,
} from '../src/desk.js'

describe('desktop layout', () => {
  it('starts empty', () => {
    expect(emptyLayout()).toEqual({ pos: {}, hidden: [], closed: [], order: [], cells: {} })
  })

  it('survives junk instead of throwing', () => {
    expect(parseLayout('not json')).toEqual({ pos: {}, hidden: [], closed: [], order: [], cells: {} })
    expect(parseLayout('{"pos":{"a":{"x":"oops"}},"hidden":"nope"}')).toEqual({ pos: {}, hidden: [], closed: [], order: [], cells: {} })
  })

  it('round-trips positions and hidden apps', () => {
    let l = withPos(emptyLayout(), 'notepad', 120.4, -5)
    l = toggleHidden(l, 'dhikr')
    const back = parseLayout(serializeLayout(l))
    expect(back.pos.notepad).toEqual({ x: 120, y: 0 })
    expect(back.hidden).toEqual(['dhikr'])
    expect(isHidden(back, 'dhikr')).toBe(true)
  })

  it('hides and shows again', () => {
    let l = toggleHidden(emptyLayout(), 'links')
    expect(isHidden(l, 'links')).toBe(true)
    l = toggleHidden(l, 'links')
    expect(isHidden(l, 'links')).toBe(false)
  })

  it('auto arrange keeps the hidden list', () => {
    let l = withPos(toggleHidden(emptyLayout(), 'links'), 'notepad', 40, 60)
    l = resetPositions(l)
    expect(l.pos).toEqual({})
    expect(l.hidden).toEqual(['links'])
  })

  it('keeps a tile inside the desk', () => {
    expect(clampPos(-30, -10, { width: 400, height: 300 })).toEqual({ x: 0, y: 0 })
    expect(clampPos(9999, 9999, { width: 400, height: 300 })).toEqual({ x: 296, y: 186 })
  })
})

describe('wallpaper', () => {
  it('accepts the built-in gradients and colours only', () => {
    expect(parseWallpaper(JSON.stringify({ kind: 'gradient', value: 'ocean' }))).toEqual({ kind: 'gradient', value: 'ocean' })
    expect(parseWallpaper(JSON.stringify({ kind: 'gradient', value: 'nope' }))).toBe(null)
    expect(parseWallpaper(JSON.stringify({ kind: 'color', value: SOLIDS[0] }))).toEqual({ kind: 'color', value: SOLIDS[0] })
    expect(parseWallpaper(JSON.stringify({ kind: 'color', value: 'red' }))).toBe(null)
    expect(parseWallpaper(JSON.stringify({ kind: 'image', key: 'wp-1' }))).toEqual({ kind: 'image', key: 'wp-1' })
    expect(parseWallpaper('')).toBe(null)
  })

  it('turns a wallpaper into the desktop style', () => {
    expect(wallpaperCss({ kind: 'gradient', value: 'dusk' })).toEqual({ background: GRADIENTS.dusk })
    expect(wallpaperCss({ kind: 'color', value: '#101826' })).toEqual({ background: '#101826' })
    expect(wallpaperCss({ kind: 'image', key: 'wp-1' }, 'blob:x')).toMatchObject({ backgroundImage: 'url("blob:x")', backgroundSize: 'cover' })
    expect(wallpaperCss({ kind: 'image', key: 'wp-1' }, '')).toBe(undefined)
    expect(wallpaperCss(null)).toBe(undefined)
  })
})

describe('folded groups on a crowded desktop', () => {
  it('remembers which groups are folded shut', async () => {
    const { toggleGroup, parseLayout, emptyLayout } = await import('../src/desk.js')
    const l = toggleGroup(emptyLayout(), 'tools')
    expect(l.closed).toEqual(['tools'])
    expect(parseLayout(JSON.stringify(l)).closed).toEqual(['tools'])
    expect(toggleGroup(l, 'tools').closed).toEqual([])
  })

  it('reads an old layout that never had groups', async () => {
    const { parseLayout } = await import('../src/desk.js')
    const l = parseLayout('{"pos":{"notepad":{"x":10,"y":20}},"hidden":["links"]}')
    expect(l.closed).toEqual([])
    expect(l.pos.notepad).toEqual({ x: 10, y: 20 })
  })
})

describe('box order', () => {
  it('moves a dragged box into the slot it was dropped on', async () => {
    const { withOrder, applyOrder, emptyLayout } = await import('../src/desk.js')
    let l = withOrder(emptyLayout(), 'notepad', 'diff')
    // السحب بيحط الصف في مكان الهدف بعد ما يتشال من مكانه القديم
    expect(l.order).toEqual(['diff', 'notepad'])
    l = withOrder(l, 'settings', 'notepad')
    expect(l.order).toEqual(['diff', 'settings', 'notepad'])
    const apps = [{ id: 'diff' }, { id: 'notepad' }, { id: 'settings' }, { id: 'links' }]
    expect(applyOrder(apps, l.order).map((a) => a.id)).toEqual(['diff', 'settings', 'notepad', 'links'])
  })

  it('keeps every box, never duplicates one', async () => {
    const { withOrder, emptyLayout } = await import('../src/desk.js')
    let l = emptyLayout()
    for (const id of ['a', 'b', 'c', 'd']) l = withOrder(l, id, 'a')
    expect(l.order.slice().sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(withOrder(l, 'a', 'a').order).toEqual(l.order)
  })
})

describe('moving a box one step', () => {
  it('moves earlier and later and stops at the ends', async () => {
    const { moveBy, emptyLayout } = await import('../src/desk.js')
    const ids = ['a', 'b', 'c']
    let l = moveBy(emptyLayout(), 'b', -1, ids)
    expect(l.order).toEqual(['b', 'a', 'c'])
    l = moveBy(l, 'b', 1, ids)
    expect(l.order).toEqual(['a', 'b', 'c'])
    expect(moveBy(l, 'a', -1, ids).order).toEqual(['a', 'b', 'c'])
    expect(moveBy(l, 'c', 1, ids).order).toEqual(['a', 'b', 'c'])
  })
})

describe('bad input never corrupts the order', () => {
  it('ignores anything that is not an id', async () => {
    const { withOrder, emptyLayout, moveBy } = await import('../src/desk.js')
    const l = emptyLayout()
    expect(withOrder(l, { id: 'notepad' }, 'diff').order).toEqual([])
    expect(withOrder(l, 'notepad', undefined).order).toEqual([])
    expect(moveBy(l, { id: 'x' }, 1, ['a', 'b']).order).toEqual([])
    expect(withOrder(l, 'a', 'b').order).toEqual(['b', 'a'])
  })
})

describe('the rest of the grid never jumps', () => {
  it('keeps every other box where it was when one box is dragged', async () => {
    const { withOrder, applyOrder, emptyLayout } = await import('../src/desk.js')
    const ids = ['a', 'b', 'c', 'd', 'e']
    const l = withOrder(emptyLayout(), 'a', 'c', ids)
    expect(l.order).toEqual(['b', 'c', 'a', 'd', 'e'])
    expect(applyOrder(ids.map((id) => ({ id })), l.order).map((x) => x.id)).toEqual(['b', 'c', 'a', 'd', 'e'])
  })
})

describe('free cells', () => {
  it('saves a whole placement and ignores junk', async () => {
    const { withCells, parseLayout, emptyLayout } = await import('../src/desk.js')
    const l = withCells(emptyLayout(), { a: { c: 2, r: 1 }, b: { c: -1, r: 0 }, c: { c: 'x' } })
    expect(l.cells).toEqual({ a: { c: 2, r: 1 } })
    expect(parseLayout(JSON.stringify(l)).cells).toEqual({ a: { c: 2, r: 1 } })
  })
})
