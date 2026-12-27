import { all, run, nowISO } from './db.js'
import { byPid, resolvedBase } from './providers.js'
import { decryptText } from './vault.js'
import { buildChain } from './aikeys.js'

// Every tool reads the same chain: the active provider's active key first, then
// the rest of its keys (a second key survives a rate limit), then the other
// providers the same way.
export function allKeys() {
  try {
    return all('SELECT * FROM ai_keys ORDER BY id').map((k) => ({ ...k, keyless: (byPid(k.pid) || {}).needsKey === false }))
  } catch (e) {
    return []
  }
}

export function activePid() {
  const rows = all("SELECT value FROM settings WHERE key = 'ai.active'")
  return rows.length ? rows[0].value : ''
}

export function activeByPid() {
  const map = {}
  try {
    for (const row of all("SELECT key, value FROM settings WHERE key LIKE 'ai.key.%'")) {
      map[String(row.key).slice('ai.key.'.length)] = row.value
    }
  } catch (e) {}
  return map
}

export function chainRows() {
  return buildChain(allKeys(), { activePid: activePid(), activeByPid: activeByPid() })
}

export function keysForProvider(pid) {
  return chainRows().filter((k) => k.pid === pid)
}

export function providerName(pid) {
  return (byPid(pid) || {}).name || pid
}

export function activeProvider() {
  const first = chainRows()[0]
  if (!first) return null
  return { ...first, name: providerName(first.pid) }
}

export function providerSummary() {
  const a = activeProvider()
  if (!a) return null
  return { pid: a.pid, name: a.name, model: a.model, hasKey: !!String(a.api_key || '').trim(), keyId: a.id, label: a.label || '' }
}

export function markKey(id, fields) {
  if (!id) return
  const names = Object.keys(fields)
  if (!names.length) return
  try {
    run('UPDATE ai_keys SET ' + names.map((n) => n + ' = ?').join(', ') + ' WHERE id = ?', [...names.map((n) => fields[n]), id])
  } catch (e) {}
}

export async function askAI(prompt, opts = {}) {
  const rows = chainRows().filter((r) => {
    const def = byPid(r.pid) || {}
    if (def.needsAccount && !(r.account_id || '').trim()) return false
    return !!resolvedBase(r)
  })
  if (!rows.length) return { ok: false, error: 'مفيش مزوّد مجهّز في AI Console', code: 'no_provider' }
  const attempts = []
  for (const r of rows) {
    const def = byPid(r.pid) || {}
    const base = resolvedBase(r)
    let key = ''
    try {
      key = (await decryptText((r.api_key || '').trim())).trim()
    } catch (e) {
      attempts.push({ pid: r.pid, name: def.name || r.pid, code: 'locked' })
      continue
    }
    const headers = { 'Content-Type': 'application/json' }
    if (key) headers.Authorization = 'Bearer ' + key
    if (r.pid === 'openrouter') {
      const origin = (typeof location !== 'undefined' && location.origin) ? location.origin : 'https://mahmoud-gala-dev.github.io'
      headers['HTTP-Referer'] = origin
      headers['X-Title'] = 'Nootbad'
    }
    const t0 = performance.now()
    try {
      const res = await fetch(base + '/chat/completions', {
        method: 'POST', headers,
        body: JSON.stringify({
          model: r.model || def.model,
          messages: [{ role: 'system', content: opts.system || 'انت مساعد مختصر ودقيق. رد بالعربي.' }, { role: 'user', content: prompt }],
          max_tokens: opts.maxTokens || 500,
          temperature: 0.2,
          stream: false,
        }),
      })
      const ms = Math.round(performance.now() - t0)
      const text = await res.text()
      let json = null
      try { json = JSON.parse(text) } catch (e) {}
      markKey(r.id, {
        status: res.ok ? 'working' : 'failed',
        last_test: nowISO(),
        latency: ms,
        answered_model: (json && json.model) || '',
        last_error: res.ok ? '' : 'HTTP ' + res.status,
      })
      if (!res.ok) {
        const apiMsg = (json && json.error && (json.error.message || json.error.code || json.error.type)) || ''
        attempts.push({ pid: r.pid, name: def.name || r.pid, code: res.status, message: String(apiMsg || '').slice(0, 200) })
        continue
      }
      const content = (json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) || ''
      return { ok: true, text: content.trim(), provider: def.name || r.pid, pid: r.pid, keyId: r.id, model: (json && json.model) || r.model, ms, attempts }
    } catch (e) {
      attempts.push({ pid: r.pid, name: def.name || r.pid, code: 0 })
      markKey(r.id, { status: 'failed', last_test: nowISO(), last_error: String(e.message || e) })
    }
  }
  const last = attempts.length ? attempts[attempts.length - 1] : null
  const detail = last
    ? [last.name, last.code ? 'HTTP ' + last.code : '', last.message].filter(Boolean).join(' · ')
    : ''
  return { ok: false, error: detail ? 'كل المزوّدين فشلوا — ' + detail : 'كل المزوّدين فشلوا', code: 'all_failed', attempts }
}

// Speech to text through an OpenAI-compatible provider. Used for a recording
// that was made without the live transcript on.
export async function transcribeAudio(blob, { lang = 'ar', model = 'whisper-1' } = {}) {
  const rows = chainRows().filter((r) => {
    const def = byPid(r.pid) || {}
    if (def.needsAccount && !(r.account_id || '').trim()) return false
    return !!resolvedBase(r)
  })
  if (!rows.length) return { ok: false, error: 'مفيش مزوّد مجهّز في AI Console', code: 'no_provider' }
  const attempts = []
  for (const r of rows) {
    const def = byPid(r.pid) || {}
    const base = resolvedBase(r)
    let key = ''
    try {
      key = (await decryptText((r.api_key || '').trim())).trim()
    } catch (e) {
      attempts.push({ pid: r.pid, code: 'locked' })
      continue
    }
    const form = new FormData()
    form.append('file', blob, 'recording.webm')
    form.append('model', (r.model || '').toLowerCase().includes('whisper') ? r.model : model)
    form.append('language', lang === 'ar' ? 'ar' : 'en')
    try {
      const res = await fetch(base + '/audio/transcriptions', {
        method: 'POST',
        headers: key ? { Authorization: 'Bearer ' + key } : {},
        body: form,
      })
      const text = await res.text()
      let json = null
      try { json = JSON.parse(text) } catch (e) {}
      if (!res.ok) {
        attempts.push({ pid: r.pid, name: def.name || r.pid, code: res.status, message: (json && json.error && json.error.message) || '' })
        continue
      }
      const out = (json && json.text) || ''
      if (!out.trim()) { attempts.push({ pid: r.pid, name: def.name || r.pid, code: 'empty' }); continue }
      return { ok: true, text: out.trim(), provider: def.name || r.pid }
    } catch (e) {
      attempts.push({ pid: r.pid, name: def.name || r.pid, code: 0, message: String(e.message || e) })
    }
  }
  const last = attempts[attempts.length - 1]
  return { ok: false, error: last ? [last.name, last.code ? 'HTTP ' + last.code : '', last.message].filter(Boolean).join(' · ') : 'فشل التحويل', code: 'all_failed', attempts }
}
