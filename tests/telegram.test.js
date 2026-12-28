import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import initSqlJs from 'sql.js/dist/sql-wasm.js'
import { applyMigrations, LATEST_VERSION, tableColumns } from '../src/migrations.js'
import {
  DEFAULT_PROMPT, MODES, MODE_ORDER, BUILTIN_SKILLS, MAX_LEN, HISTORY_LIMIT,
  buildSystem, splitText, providerErrorText, maskToken, claimChat, planFor,
  readUpdates, pickMessage, pushHistory, askProvider, readiness, describeStatus,
} from '../src/tgbot.js'

let SQL
beforeAll(async () => {
  const wasm = fs.readFileSync(path.resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
  SQL = await initSqlJs({ wasmBinary: wasm })
})

describe('telegram: the prompt the model sees', () => {
  it('puts the base prompt first, then the mode, then the skill', () => {
    const sys = buildSystem({ basePrompt: 'برومبتي', mode: 'code', skillPrompt: 'سكيل المراجع' })
    const iBase = sys.indexOf('برومبتي')
    const iMode = sys.indexOf('الوضع الحالي')
    const iSkill = sys.indexOf('سكيل المراجع')
    expect(iBase).toBe(0)
    expect(iMode).toBeGreaterThan(iBase)
    expect(iSkill).toBeGreaterThan(iMode)
  })

  it('falls back to the default prompt when the box is empty', () => {
    expect(buildSystem({ basePrompt: '   ' }).startsWith(DEFAULT_PROMPT)).toBe(true)
  })

  it('keeps the mode instruction even when a skill is active', () => {
    const sys = buildSystem({ mode: 'translate', skillPrompt: 'باحث' })
    expect(sys).toContain(MODES.translate.prompt)
  })

  it('has the five modes the buttons offer', () => {
    expect(MODE_ORDER).toEqual(['ask', 'translate', 'code', 'teach', 'web'])
    for (const k of MODE_ORDER) expect(MODES[k].label && MODES[k].prompt).toBeTruthy()
  })

  it('ships the five built-in skills with a name and a prompt', () => {
    expect(BUILTIN_SKILLS.length).toBe(5)
    for (const s of BUILTIN_SKILLS) {
      expect(s.name.length).toBeGreaterThan(1)
      expect(s.prompt.length).toBeGreaterThan(60)
    }
    expect(BUILTIN_SKILLS.map((s) => s.name)).toContain('مراجع كود')
  })
})

describe('telegram: splitting a long answer', () => {
  it('leaves a short answer alone', () => {
    expect(splitText('مرحبا')).toEqual(['مرحبا'])
  })

  it('never sends a part over the limit', () => {
    const long = Array.from({ length: 400 }, (_, i) => 'سطر رقم ' + i + ' فيه كلام كتير شوية').join('\n')
    const parts = splitText(long, MAX_LEN)
    expect(parts.length).toBeGreaterThan(1)
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(MAX_LEN)
    expect(parts.join('').replace(/\s/g, '')).toBe(long.replace(/\s/g, ''))
  })

  it('cuts on a line break when there is one near the end', () => {
    const long = 'أ'.repeat(3000) + '\n' + 'ب'.repeat(3000)
    const parts = splitText(long, 4000)
    expect(parts[0]).toBe('أ'.repeat(3000))
  })

  it('answers an empty reply with something instead of nothing', () => {
    expect(splitText('')).toEqual(['(رد فاضي)'])
  })
})

describe('telegram: provider errors read like a person wrote them', () => {
  it('names the likely cause for each status', () => {
    expect(providerErrorText(401, null)).toContain('المفتاح مرفوض')
    expect(providerErrorText(429, null)).toContain('حد الاستخدام')
    expect(providerErrorText(400, null)).toContain('الموديل')
    expect(providerErrorText(503, null)).toContain('المزود')
  })

  it('keeps the provider detail when it sends one', () => {
    expect(providerErrorText(400, { error: { message: 'model not found' } })).toContain('model not found')
  })
})

describe('telegram: who the bot answers', () => {
  it('gives the bot to the first chat and keeps everyone else out', () => {
    const first = claimChat('', '555')
    expect(first.allowed).toBe(true)
    expect(first.owner).toBe('555')
    expect(first.claimed).toBe(true)
    expect(claimChat('555', '555').allowed).toBe(true)
    const other = claimChat('555', '999')
    expect(other.allowed).toBe(false)
    expect(other.owner).toBe('555')
  })

  it('never claims on an empty chat id', () => {
    expect(claimChat('', null)).toEqual({ allowed: false, owner: '', claimed: false })
  })
})

describe('telegram: what a message means', () => {
  it('reads the commands', () => {
    expect(planFor('/start')).toEqual({ kind: 'menu' })
    expect(planFor('/clear')).toEqual({ kind: 'clear' })
    expect(planFor('امسح')).toEqual({ kind: 'clear' })
    expect(planFor('/skill')).toEqual({ kind: 'skills' })
    expect(planFor('/settings')).toEqual({ kind: 'settings' })
    expect(planFor('  ')).toEqual({ kind: 'empty' })
  })

  it('answers anything else', () => {
    expect(planFor('ازيك')).toEqual({ kind: 'answer', text: 'ازيك' })
  })

  it('wants a real link in the web mode', () => {
    expect(planFor('شوف ده', { mode: 'web' })).toEqual({ kind: 'web-bad-url' })
    expect(planFor('https://example.com', { mode: 'web' })).toEqual({ kind: 'web', url: 'https://example.com' })
  })
})

describe('telegram: reading the poll answer', () => {
  it('moves the offset past the last update', () => {
    const r = readUpdates({ ok: true, result: [{ update_id: 5 }, { update_id: 9 }] }, 5)
    expect(r.ok).toBe(true)
    expect(r.offset).toBe(10)
  })

  it('keeps the offset when nothing arrived', () => {
    expect(readUpdates({ ok: true, result: [] }, 7).offset).toBe(7)
  })

  it('carries the telegram error back', () => {
    const r = readUpdates({ ok: false, error_code: 401, description: 'Unauthorized' }, 3)
    expect(r.ok).toBe(false)
    expect(r.code).toBe(401)
    expect(r.error).toBe('Unauthorized')
    expect(r.offset).toBe(3)
  })

  it('pulls the chat and the text out of an update', () => {
    const m = pickMessage({ update_id: 1, message: { chat: { id: 42 }, text: ' هاي ', from: { username: 'mahmoud' } } })
    expect(m).toEqual({ updateId: 1, chatId: '42', text: 'هاي', from: 'mahmoud', date: 0 })
    expect(pickMessage({ update_id: 2 })).toBeNull()
  })

  it('keeps only the last turns of history', () => {
    let h = []
    for (let i = 0; i < 20; i++) h = pushHistory(h, 'user', 'm' + i)
    expect(h.length).toBe(HISTORY_LIMIT)
    expect(h[h.length - 1].text).toBe('m19')
  })
})

describe('telegram: talking to the provider', () => {
  it('sends the system prompt first and returns the text', async () => {
    let sent = null
    const fetchImpl = async (url, init) => {
      sent = { url, init }
      return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: ' رد ' } }], model: 'm1' }) }
    }
    const res = await askProvider({ base: 'https://api.test/v1/', apiKey: 'k', model: 'm1', system: 'SYS', messages: [{ role: 'user', text: 'Q' }], fetchImpl })
    expect(res).toEqual({ ok: true, text: 'رد', status: 200, model: 'm1' })
    expect(sent.url).toBe('https://api.test/v1/chat/completions')
    const body = JSON.parse(sent.init.body)
    expect(body.messages[0]).toEqual({ role: 'system', content: 'SYS' })
    expect(body.messages[1]).toEqual({ role: 'user', content: 'Q' })
    expect(sent.init.headers.Authorization).toBe('Bearer k')
  })

  it('turns a 401 into a readable error and does not throw', async () => {
    const res2 = await askProvider({
      base: 'https://api.test/v1', apiKey: 'k', model: 'm', system: 's', messages: [],
      fetchImpl: async () => ({ ok: false, status: 401, text: async () => JSON.stringify({ error: { message: 'bad key' } }) }),
    })
    expect(res2.ok).toBe(false)
    expect(res2.status).toBe(401)
    expect(res2.error).toContain('المفتاح مرفوض')
  })

  it('says so when the provider sends nothing', async () => {
    const res = await askProvider({
      base: 'https://api.test/v1', apiKey: 'k', model: 'm', system: 's', messages: [],
      fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: '   ' } }] }) }),
    })
    expect(res.ok).toBe(false)
    expect(res.error).toContain('رد فاضي')
  })

  it('survives a network that is not there', async () => {
    const res = await askProvider({
      base: 'https://api.test/v1', apiKey: 'k', model: 'm', system: 's', messages: [],
      fetchImpl: async () => { throw new Error('offline') },
    })
    expect(res.ok).toBe(false)
    expect(res.error).toContain('offline')
  })

  it('refuses without a base url', async () => {
    const res = await askProvider({ base: '', apiKey: 'k', model: 'm', system: 's', messages: [], fetchImpl: async () => ({ ok: true, status: 200, text: async () => '{}' }) })
    expect(res.ok).toBe(false)
  })
})

describe('telegram: the status line', () => {
  it('lists what is still missing before start', () => {
    expect(readiness({}).missing).toEqual(['توكن البوت', 'المزود', 'مفتاح الـAPI'])
    expect(readiness({ token: 't', provider: 'gemini', hasKey: true }).ready).toBe(true)
  })

  it('describes running, stopped and broken states', () => {
    expect(describeStatus({ token: '' }).tone).toBe('off')
    expect(describeStatus({ token: 't', running: true, polling: true }).tone).toBe('on')
    expect(describeStatus({ token: 't', lastError: 'x' }).tone).toBe('error')
  })

  it('masks a token instead of showing it', () => {
    expect(maskToken('123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw')).toBe('123456••••Dsaw')
    expect(maskToken('')).toBe('')
  })
})

describe('telegram: the tables it needs', () => {
  it('creates the chat log and the skills tables', () => {
    const db = new SQL.Database()
    applyMigrations(db)
    expect(LATEST_VERSION).toBeGreaterThanOrEqual(6)
    expect(tableColumns(db, 'tg_messages')).toContain('direction')
    expect(tableColumns(db, 'tg_messages')).toContain('text')
    expect(tableColumns(db, 'tg_skills')).toContain('prompt')
    expect(tableColumns(db, 'tg_skills')).toContain('builtin')
  })
})
