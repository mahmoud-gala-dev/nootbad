import { describe, it, expect } from 'vitest'
import { maskKey, keyLabel, groupKeys, buildChain, summarize, storageCheck, describeTest } from '../src/aikeys.js'

const key = (id, pid, apiKey = 'k' + id, label = '') => ({ id, pid, api_key: apiKey, label, status: 'untested', model: 'm' })

describe('masking and labels', () => {
  it('never shows a key whole', () => {
    const full = 'gsk_1234567890abcdef'
    const masked = maskKey(full)
    expect(masked).not.toBe(full)
    expect(masked).toContain('gsk_')
    expect(masked).toContain('cdef')
    expect(masked).toContain('••••')
  })

  it('masks short values without leaking them', () => {
    expect(maskKey('abc123')).toBe('••••23')
    expect(maskKey('')).toBe('')
    expect(maskKey(null)).toBe('')
  })

  it('names a key by its label, or by its position', () => {
    expect(keyLabel({ label: 'أساسي', order: 2 }, 'ar')).toBe('أساسي')
    expect(keyLabel({ label: '', order: 2 }, 'ar')).toBe('مفتاح 2')
    expect(keyLabel({ label: '', order: 1 }, 'en')).toBe('key 1')
  })
})

describe('grouping', () => {
  it('keeps each provider keys in the order they were added', () => {
    const groups = groupKeys([key(2, 'groq'), key(1, 'groq'), key(3, 'gemini')])
    expect(groups.map((g) => g.pid)).toEqual(['groq', 'gemini'])
    expect(groups[0].keys.map((k) => k.id)).toEqual([1, 2])
    expect(groups[0].keys.map((k) => k.order)).toEqual([1, 2])
  })

  it('marks the chosen key, and falls back to the first one', () => {
    const groups = groupKeys([key(1, 'groq'), key(2, 'groq')], { activeByPid: { groq: '2' } })
    expect(groups[0].activeId).toBe(2)
    const other = groupKeys([key(1, 'gemini'), key(2, 'gemini')])
    expect(other[0].activeId).toBe(1)
  })
})

describe('the chain every tool walks', () => {
  it('is empty when nothing has a key', () => {
    expect(buildChain([])).toEqual([])
    expect(buildChain([key(1, 'groq', '')])).toEqual([])
  })

  it('puts the active provider first, then the rest of its keys', () => {
    const chain = buildChain([key(1, 'groq'), key(2, 'groq'), key(3, 'gemini')], { activePid: 'gemini' })
    expect(chain.map((k) => k.id)).toEqual([3, 1, 2])
  })

  it('starts a provider with its active key', () => {
    const chain = buildChain([key(1, 'groq'), key(2, 'groq'), key(3, 'groq')], { activePid: 'groq', activeByPid: { groq: '2' } })
    expect(chain.map((k) => k.id)).toEqual([2, 1, 3])
  })

  it('keeps a provider that needs no key in the chain', () => {
    const chain = buildChain([{ id: 9, pid: 'ollama', api_key: '', keyless: true }], {})
    expect(chain.map((k) => k.pid)).toEqual(['ollama'])
  })
})

describe('the summary line', () => {
  it('counts keys, providers and states', () => {
    const s = summarize([
      { pid: 'groq', status: 'working' },
      { pid: 'groq', status: 'failed' },
      { pid: 'gemini', status: 'untested' },
    ])
    expect(s).toEqual({ total: 3, providers: 2, working: 1, failed: 1, untested: 1 })
    expect(summarize([])).toEqual({ total: 0, providers: 0, working: 0, failed: 0, untested: 0 })
  })
})

describe('where a key may be stored', () => {
  it('allows it encrypted when the vault is open', () => {
    expect(storageCheck({ vaultExists: true, vaultUnlocked: true })).toEqual({ ok: true, encrypted: true, note: '' })
  })

  it('refuses when the vault exists but is locked', () => {
    expect(storageCheck({ vaultExists: true, vaultUnlocked: false })).toEqual({ ok: false, encrypted: false, code: 'locked' })
  })

  it('allows it in the clear only when there is no vault at all', () => {
    expect(storageCheck({ vaultExists: false, vaultUnlocked: false })).toEqual({ ok: true, encrypted: false, code: 'plain' })
  })
})

describe('reading a test result', () => {
  it('reports success with latency and model', () => {
    expect(describeTest({ ok: true, ms: 220, model: 'llama-3.3-70b' }, 'ar')).toBe('نجح · 220ms · llama-3.3-70b')
  })

  it('names a rejected key', () => {
    expect(describeTest({ ok: false, code: 401, error: 'Invalid API Key' }, 'ar')).toContain('المفتاح غلط')
  })

  it('names a rate limit', () => {
    expect(describeTest({ ok: false, code: 429, error: 'rate limit' }, 'en')).toContain('429')
    expect(describeTest({ ok: false, code: 429, error: 'rate limit' }, 'en')).toContain('rate limited')
  })

  it('names a missing model and a network failure', () => {
    expect(describeTest({ ok: false, code: 404, error: 'model not found' }, 'ar')).toContain('الموديل مش موجود')
    expect(describeTest({ ok: false, code: 0, error: 'Failed to fetch' }, 'en')).toContain('network')
  })

  it('keeps the provider message', () => {
    expect(describeTest({ ok: false, code: 500, error: 'boom' }, 'en')).toContain('boom')
  })
})
