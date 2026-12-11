import { describe, it, expect } from 'vitest'
import { searchGlossary, exactTerm, glossaryCount, GLOSSARY } from '../src/glossary.js'

describe('side translator glossary', () => {
  it('holds a real dictionary', () => {
    expect(glossaryCount()).toBeGreaterThan(150)
    expect(GLOSSARY.every(([en, ar]) => en && ar)).toBe(true)
  })

  it('finds a term from either side, ignoring Arabic spelling variants', () => {
    expect(exactTerm('cache').ar).toBe('ذاكرة مؤقتة')
    expect(exactTerm('ذاكرة مؤقتة').en).toBe('cache')
    // ة vs ه and أ vs ا are normalised, so a sloppy spelling still lands
    expect(exactTerm('ذاكره مؤقته').en).toBe('cache')
    expect(exactTerm('Deploy').ar).toBe('نشر')
  })

  it('suggests terms for a partial query', () => {
    const hits = searchGlossary('tok')
    expect(hits.length).toBeGreaterThan(0)
    expect(hits[0].en).toContain('tok')
    expect(searchGlossary('').length).toBe(0)
  })

  it('includes the user\'s own added terms', () => {
    const custom = [{ en: 'shipping lane', ar: 'مسار الشحن' }]
    expect(exactTerm('shipping lane', custom).ar).toBe('مسار الشحن')
    expect(searchGlossary('مسار', { custom })[0].en).toBe('shipping lane')
  })

  it('returns nothing for a word it does not know', () => {
    expect(searchGlossary('qqqqzzzz').length).toBe(0)
    expect(exactTerm('')).toBe(null)
  })
})
