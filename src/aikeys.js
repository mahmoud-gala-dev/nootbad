// The rules behind the keys screen: how a key is labelled and masked, which key
// each provider uses, the order every tool walks when a provider answers 429,
// and what the summary line says. Pure, so the tests can drive all of it.

export const DEFAULT_LABEL = ''

export function maskKey(value) {
  const v = String(value || '')
  if (!v) return ''
  if (v.length <= 8) return '••••' + v.slice(-2)
  return v.slice(0, 4) + '••••••' + v.slice(-4)
}

export function keyLabel(key, lang = 'ar') {
  const label = String((key && key.label) || '').trim()
  if (label) return label
  const n = Number(key && key.order) || 1
  return lang === 'ar' ? 'مفتاح ' + n : 'key ' + n
}

// One provider, its keys in the order they were added, and which one it uses.
export function groupKeys(keys, { activeByPid = {} } = {}) {
  const map = new Map()
  for (const key of keys || []) {
    if (!key || !key.pid) continue
    if (!map.has(key.pid)) map.set(key.pid, [])
    map.get(key.pid).push(key)
  }
  const out = []
  for (const [pid, list] of map) {
    const rows = list.slice().sort((a, b) => Number(a.id) - Number(b.id)).map((k, i) => ({ ...k, order: i + 1 }))
    const wanted = Number(activeByPid[pid]) || 0
    const active = rows.find((k) => Number(k.id) === wanted) || rows[0] || null
    out.push({ pid, keys: rows, activeId: active ? Number(active.id) : 0 })
  }
  return out
}

// The order every tool walks: the active provider's active key, the rest of its
// keys, then each other provider the same way. A second key for the same
// provider is the fastest way out of a rate limit.
export function buildChain(keys, { activePid = '', activeByPid = {} } = {}) {
  // a provider that needs no key at all (a local Ollama) still belongs in the
  // chain, so a row marked keyless counts as usable without a value
  const usable = (keys || []).filter((k) => k && (String(k.api_key || '').trim() || k.keyless))
  if (!usable.length) return []
  const groups = groupKeys(usable, { activeByPid })
  const ordered = []
  const active = groups.find((g) => g.pid === activePid)
  if (active) ordered.push(active)
  for (const g of groups) if (!active || g.pid !== active.pid) ordered.push(g)
  const chain = []
  for (const g of ordered) {
    const first = g.keys.find((k) => Number(k.id) === g.activeId)
    if (first) chain.push(first)
    for (const k of g.keys) if (!first || Number(k.id) !== Number(first.id)) chain.push(k)
  }
  return chain
}

export function summarize(keys) {
  const rows = (keys || []).filter(Boolean)
  const providers = new Set(rows.map((k) => k.pid))
  return {
    total: rows.length,
    providers: providers.size,
    working: rows.filter((k) => k.status === 'working').length,
    failed: rows.filter((k) => k.status === 'failed').length,
    untested: rows.filter((k) => !k.status || k.status === 'untested').length,
  }
}

// A key may only be written when it can be encrypted, or when the user has been
// told plainly that there is no vault yet.
export function storageCheck({ vaultExists = false, vaultUnlocked = false } = {}) {
  if (vaultUnlocked) return { ok: true, encrypted: true, note: '' }
  if (vaultExists) return { ok: false, encrypted: false, code: 'locked' }
  return { ok: true, encrypted: false, code: 'plain' }
}

// One line for a test result: never a tick without a real answer behind it.
export function describeTest(out, lang = 'ar') {
  const ar = lang === 'ar'
  if (!out) return ''
  if (out.ok) {
    return (ar ? 'نجح' : 'ok') + (out.ms ? ' · ' + out.ms + 'ms' : '') + (out.model ? ' · ' + out.model : '')
  }
  const reason = String(out.error || '').toLowerCase()
  let kind = ar ? 'فشل' : 'failed'
  if (out.code === 401 || out.code === 403 || reason.includes('invalid api key') || reason.includes('api key not valid')) {
    kind = ar ? 'المفتاح غلط أو ملغي' : 'key rejected'
  } else if (out.code === 429 || reason.includes('rate limit') || reason.includes('quota')) {
    kind = ar ? 'الحد خلص (429)' : 'rate limited (429)'
  } else if (out.code === 404 || reason.includes('model not found') || reason.includes('not found')) {
    kind = ar ? 'الموديل مش موجود' : 'model not available'
  } else if (out.code === 0 || reason.includes('network') || reason.includes('failed to fetch')) {
    kind = ar ? 'مشكلة شبكة' : 'network problem'
  }
  return kind + (out.code ? ' · HTTP ' + out.code : '') + (out.error ? ' · ' + String(out.error).slice(0, 160) : '')
}
