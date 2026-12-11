import { all, run, nowISO } from './db.js'
import { byPid, resolvedBase } from './providers.js'
import { decryptText } from './vault.js'

function chain() {
  const rows = all('SELECT * FROM providers')
  const act = all("SELECT value FROM settings WHERE key = 'ai.active'")
  const activePid = act.length ? act[0].value : ''
  const byPidRow = (pid) => rows.find((r) => r.pid === pid)
  const activeRow = activePid ? byPidRow(activePid) : null
  const rest = rows.filter((r) => r.pid !== activePid && r.enabled).sort((a, b) => a.chain_pos - b.chain_pos)
  return (activeRow ? [activeRow, ...rest] : rest)
}

export function activeProvider() {
  const act = all("SELECT value FROM settings WHERE key = 'ai.active'")
  const pid = act.length ? act[0].value : ''
  if (!pid) return null
  const row = all('SELECT * FROM providers WHERE pid = ?', [pid])[0]
  if (!row) return null
  return { ...row, name: (byPid(pid) || {}).name || pid }
}

export function providerSummary() {
  const a = activeProvider()
  if (!a) return null
  return { pid: a.pid, name: a.name, model: a.model, hasKey: !!(a.api_key || '').trim() || a.pid === 'ollama' }
}

export async function askAI(prompt, opts = {}) {
  const rows = chain().filter((r) => {
    const def = byPid(r.pid) || {}
    if (def.needsKey && !(r.api_key || '').trim()) return false
    if (def.needsAccount && !(r.account_id || '').trim()) return false
    return !!resolvedBase(r) && !!(r.model || '').trim()
  })
  if (!rows.length) return { ok: false, error: 'مفيش مزوّد مجهّز في AI Console', code: 'no_provider' }
  const attempts = []
  for (const r of rows) {
    const def = byPid(r.pid) || {}
    const base = resolvedBase(r)
    let key = ''
    try { key = (await decryptText((r.api_key || '').trim())).trim() } catch (e) { attempts.push({ pid: r.pid, name: def.name || r.pid, code: 'locked' }); continue }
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
          model: r.model,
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
      run('UPDATE providers SET status = ?, last_test = ?, latency = ?, answered_model = ?, last_error = ? WHERE pid = ?',
        [res.ok ? 'working' : 'failed', nowISO(), ms, (json && json.model) || '', res.ok ? '' : 'HTTP ' + res.status, r.pid])
      if (!res.ok) {
        const apiMsg = (json && json.error && (json.error.message || json.error.code || json.error.type)) || ''
        attempts.push({ pid: r.pid, name: def.name || r.pid, code: res.status, message: String(apiMsg || '').slice(0, 200) })
        if (res.status === 429 || res.status === 401) continue
        continue
      }
      const content = (json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) || ''
      return { ok: true, text: content.trim(), provider: def.name || r.pid, pid: r.pid, model: (json && json.model) || r.model, ms, attempts }
    } catch (e) {
      attempts.push({ pid: r.pid, name: def.name || r.pid, code: 0 })
      run('UPDATE providers SET status = ?, last_test = ?, last_error = ? WHERE pid = ?', ['failed', nowISO(), String(e.message || e), r.pid])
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
  const rows = chain().filter((r) => {
    const def = byPid(r.pid) || {}
    if (def.needsKey && !(r.api_key || '').trim()) return false
    if (def.needsAccount && !(r.account_id || '').trim()) return false
    return !!resolvedBase(r)
  })
  if (!rows.length) return { ok: false, error: 'مفيش مزوّد مجهّز في AI Console', code: 'no_provider' }
  const attempts = []
  for (const r of rows) {
    const def = byPid(r.pid) || {}
    const base = resolvedBase(r)
    let key = ''
    try { key = (await decryptText((r.api_key || '').trim())).trim() } catch (e) { attempts.push({ pid: r.pid, code: 'locked' }); continue }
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
      if (!res.ok) { attempts.push({ pid: r.pid, name: def.name || r.pid, code: res.status, message: (json && json.error && json.error.message) || '' }); continue }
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
