import { describe, it, expect } from 'vitest'
import { parseTags, tagsText, cardMatches, sortCards, filterCards, folderNames, copyAllText, cardTitle, counts } from '../src/ask.js'

const cards = [
  { id: 1, title: 'مراجعة كود', body: 'راجع الكود ده', tags: 'كود, مراجعة', folder: 'عمل', pinned: 1, archived: 0, updated_at: '2026-12-11T10:00:00.000Z' },
  { id: 2, title: '', body: 'نص برومبت طويل\nسطر تاني', tags: 'برومبت', folder: '', pinned: 0, archived: 0, updated_at: '2026-12-11T11:00:00.000Z' },
  { id: 3, title: 'قديمة', body: 'مؤرشفة', tags: '', folder: 'عمل', pinned: 0, archived: 1, updated_at: '2026-12-10T09:00:00.000Z' },
]

describe('tags', () => {
  it('splits on commas, hashes and newlines without duplicates', () => {
    expect(parseTags('كود, مراجعة,كود\n#عمل')).toEqual(['كود', 'مراجعة', 'عمل'])
    expect(parseTags('')).toEqual([])
    expect(tagsText({ tags: 'a,b' })).toBe('a, b')
  })
})

describe('filtering', () => {
  it('matches title, body, tags and folder, all words required', () => {
    expect(cardMatches(cards[0], 'مراجعة')).toBe(true)
    expect(cardMatches(cards[0], 'عمل')).toBe(true)
    expect(cardMatches(cards[0], 'مراجعة كود')).toBe(true)
    expect(cardMatches(cards[0], 'مراجعة ناقص')).toBe(false)
    expect(cardMatches(cards[0], '')).toBe(true)
  })

  it('hides archived cards unless the archive view is open', () => {
    expect(filterCards(cards, { view: 'all' }).map((c) => c.id)).toEqual([1, 2])
    expect(filterCards(cards, { view: 'archived' }).map((c) => c.id)).toEqual([3])
  })

  it('shows pinned cards first', () => {
    expect(sortCards(cards).map((c) => c.id)).toEqual([1, 2, 3])
  })

  it('filters by folder', () => {
    expect(filterCards(cards, { view: 'all', folder: 'عمل' }).map((c) => c.id)).toEqual([1])
  })

  it('counts what each view holds', () => {
    expect(counts(cards)).toEqual({ all: 2, pinned: 1, archived: 1 })
  })
})

describe('folders and export text', () => {
  it('collects folder names from cards and the folder table', () => {
    expect(folderNames(cards, [{ name: 'أرشيف' }])).toEqual(['أرشيف', 'عمل'])
  })

  it('builds the copy-all text with titles and separators', () => {
    const text = copyAllText([{ title: 'أ', body: 'نص' }, { title: '', body: 'تاني' }])
    expect(text).toBe('### أ\nنص\n\n---\n\nتاني')
  })

  it('falls back to the first line as a title', () => {
    expect(cardTitle({ title: '', body: 'سطر أول\nسطر تاني' })).toBe('سطر أول')
    expect(cardTitle({ title: '', body: '' })).toBe('بطاقة بدون عنوان')
    expect(cardTitle({ title: '', body: '' }, 'en')).toBe('Untitled card')
  })
})
