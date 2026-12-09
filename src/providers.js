export const PROVIDERS = [
  {
    pid: 'gemini', name: 'Google Gemini', short: 'Gemini',
    base: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    model: 'gemini-2.0-flash',
    keys: 'https://aistudio.google.com/apikey',
    note: 'طبقة مجانية سخية + موديلات Flash سريعة',
    needsKey: true,
  },
  {
    pid: 'groq', name: 'Groq', short: 'Groq',
    base: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    keys: 'https://console.groq.com/keys',
    note: 'أسرع استجابة، طبقة مجانية بمعدل محدود',
    needsKey: true,
  },
  {
    pid: 'openrouter', name: 'OpenRouter', short: 'OpenRouter',
    base: 'https://openrouter.ai/api/v1',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    keys: 'https://openrouter.ai/keys',
    note: 'موديلات مجانية كتير (:free) في مكان واحد',
    needsKey: true,
  },
  {
    pid: 'cloudflare', name: 'Cloudflare Workers AI', short: 'Cloudflare',
    base: 'https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1',
    model: '@cf/meta/llama-3.1-8b-instruct',
    keys: 'https://dash.cloudflare.com/profile/api-tokens',
    note: 'محتاج Account ID مع الـ Token',
    needsKey: true, needsAccount: true,
  },
  {
    pid: 'ollama', name: 'Ollama (محلي)', short: 'Ollama',
    base: 'http://localhost:11434/v1',
    model: 'llama3.2',
    keys: 'https://ollama.com/download',
    note: 'بيشتغل على جهازك، مفيش مفتاح ولا نت',
    needsKey: false,
  },
  {
    pid: 'custom', name: 'مخصص — أي OpenAI-compatible', short: 'مخصص',
    base: '', model: '', keys: '', note: 'اكتب الـ base URL والموديل بنفسك',
    needsKey: true, custom: true,
  },
]

export const SUGGESTED = [
  { name: 'Mistral AI', keys: 'https://console.mistral.ai/api-keys', base: 'https://api.mistral.ai/v1', model: 'mistral-small-latest', note: 'طبقة مجانية للتجربة' },
  { name: 'Together AI', keys: 'https://api.together.ai/settings/api-keys', base: 'https://api.together.xyz/v1', model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo-Free', note: 'موديلات Free' },
  { name: 'Cerebras', keys: 'https://cloud.cerebras.ai', base: 'https://api.cerebras.ai/v1', model: 'llama3.1-8b', note: 'استجابة سريعة جداً' },
  { name: 'GitHub Models', keys: 'https://github.com/settings/tokens', base: 'https://models.inference.ai.azure.com', model: 'gpt-4o-mini', note: 'بحساب GitHub العادي' },
  { name: 'Hugging Face', keys: 'https://huggingface.co/settings/tokens', base: 'https://router.huggingface.co/v1', model: 'meta-llama/Llama-3.1-8B-Instruct', note: 'راوتر موديلات مفتوحة' },
  { name: 'Cohere', keys: 'https://dashboard.cohere.com/api-keys', base: 'https://api.cohere.ai/compatibility/v1', model: 'command-r-plus-08-2024', note: 'طبقة تجريبية مجانية' },
]

export const byPid = (pid) => PROVIDERS.find((p) => p.pid === pid)

export function resolvedBase(row) {
  const def = byPid(row.pid)
  let base = (row.base_url || (def && def.base) || '').trim()
  if (!base) return ''
  if (base.includes('{account}')) base = base.replace('{account}', (row.account_id || '').trim())
  return base.replace(/\/+$/, '')
}

export async function pingProvider(row) {
  const def = byPid(row.pid) || {}
  const base = resolvedBase(row)
  const model = (row.model || '').trim()
  const key = (row.api_key || '').trim()
  if (!base) return { ok: false, code: 0, ms: 0, error: 'مفيش base URL' }
  if (!model) return { ok: false, code: 0, ms: 0, error: 'اكتب اسم الموديل الأول' }
  if (def.needsAccount && !(row.account_id || '').trim()) return { ok: false, code: 0, ms: 0, error: 'محتاج Account ID لـ Cloudflare' }
  if (def.needsKey && !key) return { ok: false, code: 0, ms: 0, error: 'محتاج مفتاح' }
  const headers = { 'Content-Type': 'application/json' }
  if (key) headers.Authorization = 'Bearer ' + key
  if (row.pid === 'openrouter') { headers['HTTP-Referer'] = location.origin; headers['X-Title'] = 'Nootbad AI Console' }
  const t0 = performance.now()
  try {
    const res = await fetch(base + '/chat/completions', {
      method: 'POST', headers,
      body: JSON.stringify({ model, messages: [{ role: 'user', content: 'ping' }], max_tokens: 8, stream: false }),
    })
    const ms = Math.round(performance.now() - t0)
    const text = await res.text()
    let json = null
    try { json = JSON.parse(text) } catch (e) {}
    if (!res.ok) {
      const msg = (json && json.error && (json.error.message || json.error.code)) || (json && json.errors && json.errors[0] && json.errors[0].message) || text.slice(0, 180) || res.statusText
      return { ok: false, code: res.status, ms, error: String(msg).slice(0, 220) }
    }
    return { ok: true, code: res.status, ms, model: (json && json.model) || model, text: (json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) || '' }
  } catch (e) {
    const ms = Math.round(performance.now() - t0)
    return { ok: false, code: 0, ms, error: (e && e.message) || 'network error' }
  }
}

export async function listModels(row) {
  const base = resolvedBase(row)
  const key = (row.api_key || '').trim()
  if (!base) throw new Error('مفيش base URL')
  const headers = {}
  if (key) headers.Authorization = 'Bearer ' + key
  const res = await fetch(base + '/models', { headers })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  const json = await res.json()
  const arr = (json && (json.data || json.models)) || []
  return arr.map((m) => m.id || m.name || m.slug).filter(Boolean).slice(0, 200)
}
