import { describe, it, expect } from 'vitest'
import { normalizeClip, kindOf, filterClips, preview, counts, pruneIds, shouldStore, CLIP_MAX_TEXT } from '../src/clipboard.js'

describe('clipboard history', () => {
  it('normalises and caps a copy', () => {
    expect(normalizeClip('   ')).toBe('')
    expect(normalizeClip(' مرحبا ')).toBe(' مرحبا ')
    expect(normalizeClip('x'.repeat(CLIP_MAX_TEXT + 50)).length).toBe(CLIP_MAX_TEXT)
  })

  it('recognises what was copied', () => {
    expect(kindOf('https://example.com/a?b=1')).toBe('url')
    expect(kindOf('someone@example.com')).toBe('email')
    expect(kindOf('const x = () => { return 1; }')).toBe('code')
    expect(kindOf('42')).toBe('number')
    expect(kindOf('كلام عادي')).toBe('text')
  })

  it('does not store the same text twice in a row', () => {
    const list = [{ text: 'abc', created_at: '2026-12-11T10:00:00.000Z' }]
    expect(shouldStore(list, 'abc')).toBe(false)
    expect(shouldStore(list, 'abc ')).toBe(false)
    expect(shouldStore(list, 'xyz')).toBe(true)
    expect(shouldStore(list, '   ')).toBe(false)
    expect(shouldStore([], 'xyz')).toBe(true)
  })

  it('filters and sorts pinned first', () => {
    const rows = [
      { id: 1, text: 'hello world', kind: 'text', pinned: 0, created_at: '2026-12-11T10:00:00Z' },
      { id: 2, text: 'https://example.com', kind: 'url', pinned: 1, created_at: '2026-12-11T09:00:00Z' },
      { id: 3, text: 'hello again', kind: 'text', pinned: 0, created_at: '2026-12-11T11:00:00Z' },
    ]
    expect(filterClips(rows, { query: 'hello' }).map((r) => r.id)).toEqual([3, 1])
    expect(filterClips(rows, { kind: 'url' }).map((r) => r.id)).toEqual([2])
    expect(filterClips(rows, { pinnedOnly: true }).map((r) => r.id)).toEqual([2])
    expect(counts(rows)).toEqual({ all: 3, pinned: 1, url: 1, code: 0 })
  })

  it('previews and prunes', () => {
    expect(preview('a  b\n c', 10)).toBe('a b c')
    expect(preview('x'.repeat(50), 10)).toBe('xxxxxxxxxx…')
    const rows = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, pinned: i === 0 ? 1 : 0 }))
    expect(pruneIds(rows, 5)).toEqual([6, 7, 8, 9, 10])
    expect(pruneIds(rows, 20)).toEqual([])
  })
})
