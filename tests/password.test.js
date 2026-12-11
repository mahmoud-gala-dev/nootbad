import { describe, it, expect } from 'vitest'
import { generatePassword, entropyBits, strengthLabel, generatePassphrase, rulesSummary, SETS, AMBIGUOUS } from '../src/password.js'

// a deterministic stand-in for Math.random so the tests never flake
const seq = (values) => { let i = 0; return () => values[i++ % values.length] }

describe('password forge', () => {
  it('makes a password of the requested length', () => {
    const res = generatePassword({ length: 24 })
    expect(res.ok).toBe(true)
    expect(res.password.length).toBe(24)
  })

  it('uses at least one character from every chosen class', () => {
    for (let i = 0; i < 40; i++) {
      const p = generatePassword({ length: 12 }).password
      expect(/[a-z]/.test(p)).toBe(true)
      expect(/[A-Z]/.test(p)).toBe(true)
      expect(/[0-9]/.test(p)).toBe(true)
      expect(/[!@#$%^&*()\-_=+[\]{};:,.?/]/.test(p)).toBe(true)
    }
  })

  it('respects a narrow alphabet and drops the look-alike characters', () => {
    const only = generatePassword({ length: 30, upper: false, symbols: false, digits: false })
    expect(/^[a-z]+$/.test(only.password)).toBe(true)
    const clean = generatePassword({ length: 200, avoidAmbiguous: true }).password
    expect(clean.split('').some((c) => AMBIGUOUS.includes(c))).toBe(false)
    const messy = generatePassword({ length: 400, avoidAmbiguous: false }).password
    expect(messy.split('').some((c) => AMBIGUOUS.includes(c))).toBe(true)
  })

  it('refuses a rule set with nothing selected', () => {
    expect(generatePassword({ lower: false, upper: false, digits: false, symbols: false }).ok).toBe(false)
  })

  it('is deterministic when the random source is', () => {
    const a = generatePassword({ length: 10 }, seq([0.1, 0.4, 0.7, 0.2, 0.9])).password
    const b = generatePassword({ length: 10 }, seq([0.1, 0.4, 0.7, 0.2, 0.9])).password
    expect(a).toBe(b)
  })

  it('scores entropy and names the strength', () => {
    expect(entropyBits({ length: 8 })).toBeLessThan(entropyBits({ length: 20 }))
    expect(strengthLabel(120)).toBe('قوية جدًا')
    expect(strengthLabel(20)).toBe('سهلة التخمين')
    expect(rulesSummary({ symbols: false })).toContain('a-z')
    expect(rulesSummary({ symbols: false })).not.toContain('!@#')
  })

  it('builds a passphrase from the word list', () => {
    const res = generatePassphrase({ words: 4, separator: '-' })
    expect(res.password.split('-').length).toBe(4)
    expect(res.bits).toBeGreaterThan(20)
    expect(generatePassphrase({ words: 3, number: true }).password).toMatch(/-\d\d$/)
  })
})
