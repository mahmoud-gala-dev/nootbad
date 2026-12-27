import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { initDB, run, all, one, setSetting } from '../src/db.js'
import { askAI, activeProvider, providerSummary, chainRows } from '../src/ai.js'

beforeAll(async () => {
  globalThis.__SQL_WASM__ = fs.readFileSync(path.resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
  await initDB()
})

let seq = 0
function addKey(pid, model = 'model-' + pid, key = 'key-' + pid, label = '') {
  seq++
  run('INSERT INTO ai_keys (pid, label, api_key, account_id, base_url, model, status, last_test, last_error, latency, answered_model, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    [pid, label, key, '', '', model, 'untested', '', '', 0, '', new Date().toISOString()])
  const row = one('SELECT id FROM ai_keys ORDER BY id DESC LIMIT 1')
  return row ? row.id : 0
}

function setActive(pid) {
  setSetting('ai.active', pid || '')
}

function setActiveKey(pid, id) {
  setSetting('ai.key.' + pid, String(id))
}

beforeEach(() => {
  run('DELETE FROM ai_keys')
  run("DELETE FROM settings WHERE key LIKE 'ai.%'")
  vi.restoreAllMocks()
})

describe('AI Console test and fallback', () => {
  it('reports no provider when nothing is configured', async () => {
    const r = await askAI('اهلا')
    expect(r.ok).toBe(false)
    expect(r.code).toBe('no_provider')
    expect(activeProvider()).toBe(null)
    expect(chainRows()).toEqual([])
  })

  it('falls back to the next provider on 429 and returns the answer', async () => {
    addKey('groq', 'model-groq')
    addKey('openrouter', 'model-openrouter')
    setActive('groq')
    const calls = []
    globalThis.fetch = vi.fn(async (url, opts) => {
      calls.push({ url: String(url), body: JSON.parse(opts.body) })
      if (calls.length === 1) return { ok: false, status: 429, text: async () => JSON.stringify({ error: 'rate limited' }) }
      return { ok: true, status: 200, text: async () => JSON.stringify({ model: 'model-openrouter', choices: [{ message: { content: '  رد ناجح  ' } }] }) }
    })
    const r = await askAI('سؤال')
    expect(r.ok).toBe(true)
    expect(r.text).toBe('رد ناجح')
    expect(r.attempts.length).toBe(1)
    expect(r.attempts[0].code).toBe(429)
    expect(calls.length).toBe(2)
    expect(calls[1].body.messages[1].content).toBe('سؤال')
    expect(all("SELECT status FROM ai_keys WHERE pid = 'groq'")[0].status).toBe('failed')
    expect(all("SELECT status FROM ai_keys WHERE pid = 'openrouter'")[0].status).toBe('working')
  })

  it('uses the second key of the same provider before moving on', async () => {
    const first = addKey('groq', 'model-groq', 'key-one', 'أساسي')
    const second = addKey('groq', 'model-groq', 'key-two', 'احتياطي')
    addKey('openrouter', 'model-openrouter')
    setActive('groq')
    const keys = []
    globalThis.fetch = vi.fn(async (url, opts) => {
      keys.push(opts.headers.Authorization)
      if (keys.length === 1) return { ok: false, status: 429, text: async () => '{}' }
      return { ok: true, status: 200, text: async () => JSON.stringify({ model: 'model-groq', choices: [{ message: { content: 'من المفتاح التاني' } }] }) }
    })
    const r = await askAI('سؤال')
    expect(r.ok).toBe(true)
    expect(keys).toEqual(['Bearer key-one', 'Bearer key-two'])
    expect(r.keyId).toBe(second)
    expect(r.text).toBe('من المفتاح التاني')
    expect(chainRows().map((k) => k.id)).toEqual([first, second, expect.any(Number)])
  })

  it('starts with the key marked active for that provider', async () => {
    addKey('groq', 'model-groq', 'key-one')
    const second = addKey('groq', 'model-groq', 'key-two')
    setActive('groq')
    setActiveKey('groq', second)
    const keys = []
    globalThis.fetch = vi.fn(async (url, opts) => {
      keys.push(opts.headers.Authorization)
      return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: 'ok' } }] }) }
    })
    const r = await askAI('x')
    expect(r.ok).toBe(true)
    expect(keys).toEqual(['Bearer key-two'])
  })

  it('falls back on 401 as well', async () => {
    addKey('gemini')
    addKey('groq')
    setActive('gemini')
    let n = 0
    globalThis.fetch = vi.fn(async () => {
      n++
      if (n === 1) return { ok: false, status: 401, text: async () => '{}' }
      return { ok: true, status: 200, text: async () => JSON.stringify({ model: 'm2', choices: [{ message: { content: 'ok' } }] }) }
    })
    const r = await askAI('x')
    expect(r.ok).toBe(true)
    expect(r.pid).toBe('groq')
  })

  it('reports all_failed when every provider fails', async () => {
    addKey('groq')
    addKey('gemini')
    setActive('groq')
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 500, text: async () => '{}' }))
    const r = await askAI('x')
    expect(r.ok).toBe(false)
    expect(r.code).toBe('all_failed')
    expect(r.attempts.length).toBe(2)
  })

  it('surfaces the provider own error message', async () => {
    addKey('groq')
    setActive('groq')
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 429, text: async () => JSON.stringify({ error: { message: 'Rate limit exceeded for this key' } }) }))
    const r = await askAI('x')
    expect(r.ok).toBe(false)
    expect(r.error).toContain('HTTP 429')
    expect(r.error).toContain('Rate limit exceeded for this key')
  })

  it('skips a key that has no value and keeps the active provider first', async () => {
    addKey('groq', 'model-groq', 'key-groq')
    addKey('openrouter', 'model-openrouter', '')
    setActive('openrouter')
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ model: 'g', choices: [{ message: { content: 'g' } }] }) }))
    const r = await askAI('x')
    expect(r.ok).toBe(true)
    expect(r.pid).toBe('groq')
  })

  it('providerSummary describes the active key', () => {
    const id = addKey('groq', 'model-groq', 'key-groq', 'أساسي')
    setActive('groq')
    const s = providerSummary()
    expect(s.pid).toBe('groq')
    expect(s.hasKey).toBe(true)
    expect(s.model).toBe('model-groq')
    expect(s.keyId).toBe(id)
  })
})
