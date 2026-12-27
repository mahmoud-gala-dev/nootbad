import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { initDB, run } from '../src/db.js'
import {
  engineStates, engineChain, engineState, groqTranscribe, geminiTranscribe, transcribeFile,
  transcribeWith, geminiPrompt, GEMINI_DEFAULT_MODEL,
} from '../src/asr.js'

beforeAll(async () => {
  globalThis.__SQL_WASM__ = fs.readFileSync(path.resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
  await initDB()
})

const addProvider = (pid, key, model = '') => run(
  'INSERT INTO ai_keys (pid, label, api_key, account_id, base_url, model, status, last_test, last_error, latency, answered_model, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
  [pid, '', key, '', '', model, 'untested', '', '', 0, '', new Date().toISOString()]
)

const audioBlob = (bytes = 4096) => new Blob([new Uint8Array(bytes).fill(7)], { type: 'audio/webm' })

const groqOk = (text = ' كلام مفرّغ ', language = 'Arabic') => ({
  ok: true,
  status: 200,
  text: async () => JSON.stringify({
    text,
    language,
    model: 'whisper-large-v3',
    segments: [{ start: 0, end: 2.4, text: ' كلام ' }, { start: 2.4, end: 5, text: 'مفرّغ' }],
  }),
})

beforeEach(() => {
  run('DELETE FROM ai_keys')
  run("DELETE FROM settings WHERE key LIKE 'ai.%'")
  vi.restoreAllMocks()
})

describe('engine availability', () => {
  it('reports no ready engine without keys', () => {
    const states = engineStates()
    expect(states.length).toBe(3)
    expect(states.every((s) => s.ready === false)).toBe(true)
    expect(engineChain('groq-large')).toEqual([])
  })

  it('marks Groq ready once the AI Console has its key', () => {
    addProvider('groq', 'gsk_test')
    const state = engineState('groq-large')
    expect(state.ready).toBe(true)
    expect(state.model).toBe('whisper-large-v3')
    expect(state.keysUrl).toContain('console.groq.com')
  })

  it('puts the chosen engine first and the rest behind it', () => {
    addProvider('groq', 'gsk_test')
    addProvider('gemini', 'AIza_test')
    expect(engineChain('gemini').map((e) => e.id)).toEqual(['gemini', 'groq-large', 'groq-turbo'])
    expect(engineChain('groq-large').map((e) => e.id)).toEqual(['groq-large', 'groq-turbo', 'gemini'])
  })

  it('falls back to the first ready engine when the chosen one has no key', () => {
    addProvider('gemini', 'AIza_test')
    expect(engineChain('groq-large')[0].id).toBe('gemini')
  })

  it('uses the Gemini model stored in AI Console, or the default', () => {
    addProvider('gemini', 'AIza_test', 'gemini-2.5-pro')
    expect(engineState('gemini').model).toBe('gemini-2.5-pro')
    run('DELETE FROM ai_keys')
    addProvider('gemini', 'AIza_test')
    expect(engineState('gemini').model).toBe(GEMINI_DEFAULT_MODEL)
  })
})

describe('groq transcription', () => {
  it('sends whisper-large-v3 with timings and reads the answer', async () => {
    const calls = []
    const fetchImpl = vi.fn(async (url, opts) => { calls.push({ url: String(url), opts }); return groqOk() })
    const out = await groqTranscribe(audioBlob(), { key: 'gsk_test', model: 'whisper-large-v3', language: 'ar', fetchImpl })
    expect(out.ok).toBe(true)
    expect(out.text).toBe('كلام مفرّغ')
    expect(out.language).toBe('Arabic')
    expect(out.segments.length).toBe(2)
    expect(calls[0].url).toBe('https://api.groq.com/openai/v1/audio/transcriptions')
    expect(calls[0].opts.headers.Authorization).toBe('Bearer gsk_test')
    const form = calls[0].opts.body
    expect(form.get('model')).toBe('whisper-large-v3')
    expect(form.get('response_format')).toBe('verbose_json')
    expect(form.get('timestamp_granularities[]')).toBe('segment')
    expect(form.get('language')).toBe('ar')
  })

  it('omits the language when it is auto', async () => {
    const calls = []
    const fetchImpl = vi.fn(async (url, opts) => { calls.push(opts); return groqOk() })
    await groqTranscribe(audioBlob(), { key: 'k', model: 'whisper-large-v3', language: '', fetchImpl })
    expect(calls[0].body.get('language')).toBe(null)
  })

  it('surfaces a rate limit with the provider message', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false, status: 429,
      text: async () => JSON.stringify({ error: { message: 'Rate limit reached for audio seconds' } }),
    }))
    const out = await groqTranscribe(audioBlob(), { key: 'k', model: 'whisper-large-v3', fetchImpl })
    expect(out.ok).toBe(false)
    expect(out.code).toBe(429)
    expect(out.message).toContain('Rate limit reached')
  })

  it('treats an empty transcript as a miss', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ text: '   ' }) }))
    const out = await groqTranscribe(audioBlob(), { key: 'k', model: 'whisper-large-v3', fetchImpl })
    expect(out.ok).toBe(false)
    expect(out.code).toBe('empty')
  })
})

describe('gemini transcription', () => {
  it('sends inline audio and reads the first candidate', async () => {
    const calls = []
    const fetchImpl = vi.fn(async (url, opts) => {
      calls.push({ url: String(url), body: JSON.parse(opts.body) })
      return { ok: true, status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: ' نص من Gemini ' }] } }] }) }
    })
    const out = await geminiTranscribe(audioBlob(64), { key: 'AIza_x', language: 'ar', fetchImpl })
    expect(out.ok).toBe(true)
    expect(out.text).toBe('نص من Gemini')
    expect(calls[0].url).toContain(':generateContent?key=AIza_x')
    expect(calls[0].body.contents[0].parts[0].inline_data.mime_type).toBe('audio/webm')
    expect(typeof calls[0].body.contents[0].parts[0].inline_data.data).toBe('string')
    expect(calls[0].body.contents[0].parts[1].text).toBe(geminiPrompt('ar'))
  })

  it('refuses a file over the inline limit before uploading', async () => {
    const fetchImpl = vi.fn()
    const big = { size: 20 * 1024 * 1024, type: 'audio/mp3', arrayBuffer: async () => new ArrayBuffer(0) }
    const out = await geminiTranscribe(big, { key: 'AIza_x', fetchImpl })
    expect(out.ok).toBe(false)
    expect(out.code).toBe('too_big')
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})

describe('the whole file', () => {
  it('says so when no key is configured', async () => {
    const out = await transcribeFile(audioBlob())
    expect(out.ok).toBe(false)
    expect(out.code).toBe('no_engine')
  })

  it('transcribes through the selected engine and detects the language', async () => {
    addProvider('groq', 'gsk_test')
    globalThis.fetch = vi.fn(async () => groqOk('كلام مفرّغ', ''))
    const out = await transcribeFile(audioBlob(), { engineId: 'groq-large', language: 'auto', duration: 12 })
    expect(out.ok).toBe(true)
    expect(out.text).toBe('كلام مفرّغ')
    expect(out.language).toBe('ar')
    expect(out.engine).toBe('groq-large')
    expect(out.engineLabel).toContain('Whisper large-v3')
    expect(out.fallback).toBe(false)
    expect(out.duration).toBe(12)
  })

  it('falls back to Gemini when Groq answers 429', async () => {
    addProvider('groq', 'gsk_test')
    addProvider('gemini', 'AIza_test')
    let n = 0
    globalThis.fetch = vi.fn(async () => {
      n++
      if (n === 1) return { ok: false, status: 429, text: async () => JSON.stringify({ error: { message: 'slow down' } }) }
      return { ok: true, status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: 'من Gemini' }] } }] }) }
    })
    const out = await transcribeFile(audioBlob(), { engineId: 'groq-large' })
    expect(out.ok).toBe(true)
    expect(out.engine).toBe('gemini')
    expect(out.fallback).toBe(true)
    expect(out.attempts[0].code).toBe(429)
    expect(out.text).toBe('من Gemini')
  })

  it('reports every attempt when all of them fail', async () => {
    addProvider('groq', 'gsk_test')
    addProvider('gemini', 'AIza_test')
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 500, text: async () => '{}' }))
    const out = await transcribeFile(audioBlob(), { engineId: 'groq-large' })
    expect(out.ok).toBe(false)
    expect(out.attempts.length).toBe(3)
    expect(out.code).toBe(500)
  })

  it('reports progress for a single upload', async () => {
    addProvider('groq', 'gsk_test')
    globalThis.fetch = vi.fn(async () => groqOk())
    const seen = []
    const out = await transcribeWith(engineState('groq-large'), audioBlob(), { onProgress: (p) => seen.push(p) })
    expect(out.ok).toBe(true)
    expect(out.chunks).toBe(1)
    expect(seen[0].stage).toBe('upload')
    expect(seen[seen.length - 1]).toMatchObject({ stage: 'done', percent: 100 })
  })
})
