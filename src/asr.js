// Transcription engines for the audio-to-text tool. Whisper large-v3 on Groq is
// the default (free tier, best accuracy for Arabic), Gemini is the fallback, and
// both reuse the keys the AI Console already stores.
import { byPid } from './providers.js'
import { decryptText } from './vault.js'
import { keysForProvider } from './ai.js'
import {
  MAX_UPLOAD_BYTES, CHUNK_SECONDS, CHUNK_OVERLAP, MAX_DECODE_SECONDS,
  chunkPlan, encodeWav, mergeSegments, normalizeSegments, resample, toMono, stripFences, guessLanguage,
} from './speech.js'

export const ENGINES = [
  { id: 'groq-large', pid: 'groq', kind: 'groq', model: 'whisper-large-v3', label: 'Whisper large-v3 · Groq', note: 'الأدق، ومجاني بحد أقصى' },
  { id: 'groq-turbo', pid: 'groq', kind: 'groq', model: 'whisper-large-v3-turbo', label: 'Whisper large-v3 turbo · Groq', note: 'أسرع' },
  { id: 'gemini', pid: 'gemini', kind: 'gemini', model: '', label: 'Gemini · Google', note: 'احتياطي' },
]

export const DEFAULT_ENGINE = 'groq-large'
export const GROQ_BASE = 'https://api.groq.com/openai/v1'
export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'
export const GEMINI_DEFAULT_MODEL = 'gemini-2.5-flash'
export const GEMINI_INLINE_LIMIT = 19 * 1024 * 1024

export const engineById = (id) => ENGINES.find((e) => e.id === id) || ENGINES[0]

// The key a provider will use: its active key, else its first one.
function providerRow(pid) {
  try {
    return keysForProvider(pid)[0] || null
  } catch (e) {
    return null
  }
}

// What the tool needs to know before it offers an engine: is there a key, and
// where does the user get one if there is not.
export function engineState(id) {
  const engine = engineById(id)
  const def = byPid(engine.pid) || {}
  const row = providerRow(engine.pid)
  const hasKey = !!(row && String(row.api_key || '').trim())
  return {
    id: engine.id,
    label: engine.label,
    note: engine.note,
    pid: engine.pid,
    kind: engine.kind,
    ready: hasKey,
    keysUrl: def.keys || '',
    providerName: def.name || engine.pid,
    model: engine.kind === 'gemini'
      ? (String((row && row.model) || '').trim() || GEMINI_DEFAULT_MODEL)
      : engine.model,
  }
}

export function engineStates() {
  return ENGINES.map((e) => engineState(e.id))
}

// The chosen engine first, then whatever else has a key, so a 429 from Groq
// still ends with a transcript.
export function engineChain(id) {
  const wanted = engineById(id).id
  const ready = engineStates().filter((e) => e.ready)
  const first = ready.find((e) => e.id === wanted)
  return first ? [first, ...ready.filter((e) => e.id !== wanted)] : ready
}

async function keyFor(pid) {
  const row = providerRow(pid)
  if (!row || !String(row.api_key || '').trim()) return ''
  return String(await decryptText(String(row.api_key).trim())).trim()
}

function base64(buf) {
  const bytes = new Uint8Array(buf)
  let out = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, i + step))
  }
  return btoa(out)
}

const languageName = (code) => (code === 'ar' ? 'العربية' : code === 'en' ? 'English' : code || '')

// ---------------------------------------------------------------- Groq

export async function groqTranscribe(blob, { key, model, language, prompt, base, name = 'audio.webm', fetchImpl = fetch } = {}) {
  const form = new FormData()
  form.append('file', blob, name)
  form.append('model', model || 'whisper-large-v3')
  form.append('response_format', 'verbose_json')
  form.append('timestamp_granularities[]', 'segment')
  form.append('temperature', '0')
  if (language) form.append('language', language)
  if (prompt) form.append('prompt', String(prompt).slice(0, 900))
  const url = String(base || GROQ_BASE).replace(/\/+$/, '') + '/audio/transcriptions'
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now())
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: key ? { Authorization: 'Bearer ' + key } : {},
    body: form,
  })
  const ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
  const raw = await res.text()
  let json = null
  try { json = JSON.parse(raw) } catch (e) {}
  if (!res.ok) {
    const message = (json && json.error && (json.error.message || json.error.code)) || String(raw || '').slice(0, 220) || ('HTTP ' + res.status)
    return { ok: false, code: res.status, message: String(message) }
  }
  const text = String((json && json.text) || '').trim()
  if (!text) return { ok: false, code: 'empty', message: 'مفيش كلام في الملف' }
  return {
    ok: true,
    text,
    language: String((json && json.language) || ''),
    segments: normalizeSegments(json),
    model: (json && json.model) || model,
    ms,
  }
}

// ---------------------------------------------------------------- Gemini

export function geminiPrompt(language) {
  const lang = language && language !== 'auto'
    ? 'اللغة المتوقعة: ' + languageName(language) + '. '
    : 'حدّد اللغة من الصوت نفسه. '
  return 'فرّغ الكلام في الملف الصوتي ده نصًا حرفيًا زي ما اتقال. ' + lang +
    'اكتب الكلام المنطوق بس من غير وصف للأصوات ولا تعليق، وحطّ علامات الترقيم الطبيعية، ' +
    'وسيب أسماء الأعلام والمصطلحات والأرقام زي ما هي. لو مفيش كلام مسموع رجّع سطر فاضي.'
}

export async function geminiTranscribe(blob, { key, model, language, prompt, fetchImpl = fetch } = {}) {
  if (!key) return { ok: false, code: 'no_key', message: 'مفيش مفتاح Gemini' }
  const size = Number(blob && blob.size) || 0
  if (size > GEMINI_INLINE_LIMIT) {
    return { ok: false, code: 'too_big', message: 'أكبر من 20 ميجا لـ Gemini — استخدم Groq للملف ده' }
  }
  const data = base64(await blob.arrayBuffer())
  const url = GEMINI_BASE + '/models/' + encodeURIComponent(model || GEMINI_DEFAULT_MODEL) +
    ':generateContent?key=' + encodeURIComponent(key)
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now())
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          { inline_data: { mime_type: blob.type || 'audio/mp3', data } },
          { text: prompt || geminiPrompt(language) },
        ],
      }],
      generationConfig: { temperature: 0, maxOutputTokens: 8192 },
    }),
  })
  const ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
  const raw = await res.text()
  let json = null
  try { json = JSON.parse(raw) } catch (e) {}
  if (!res.ok) {
    const message = (json && json.error && json.error.message) || String(raw || '').slice(0, 220) || ('HTTP ' + res.status)
    return { ok: false, code: res.status, message: String(message) }
  }
  const parts = (json && json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts) || []
  const text = stripFences(parts.map((p) => p && p.text).filter(Boolean).join('\n'))
  if (!text) return { ok: false, code: 'empty', message: 'مفيش كلام في الملف' }
  return { ok: true, text, language: '', segments: [], model: model || GEMINI_DEFAULT_MODEL, ms }
}

// ---------------------------------------------------------------- audio prep

async function decodeMono16k(blob) {
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
  if (!Ctx) throw new Error('المتصفح ده مش بيفك الصوت')
  const ctx = new Ctx()
  try {
    const bytes = await blob.arrayBuffer()
    const decoded = await new Promise((resolve, reject) => {
      let settled = false
      const done = (buf) => { if (!settled) { settled = true; resolve(buf) } }
      const fail = (err) => { if (!settled) { settled = true; reject(err || new Error('decode failed')) } }
      try {
        const maybe = ctx.decodeAudioData(bytes, done, fail)
        if (maybe && typeof maybe.then === 'function') maybe.then(done, fail)
      } catch (e) { fail(e) }
    })
    const channels = []
    for (let i = 0; i < decoded.numberOfChannels; i++) channels.push(decoded.getChannelData(i))
    const mono = toMono(channels)
    return { samples: resample(mono, decoded.sampleRate, 16000), duration: decoded.duration || (mono.length / decoded.sampleRate) }
  } finally {
    try { ctx.close() } catch (e) {}
  }
}

// ---------------------------------------------------------------- the file

async function runEngine(engine, blob, { language, prompt, name, fetchImpl }) {
  const key = await keyFor(engine.pid)
  if (!key) return { ok: false, code: 'no_key', message: 'مفيش مفتاح ' + engine.providerName }
  if (engine.kind === 'gemini') {
    return geminiTranscribe(blob, { key, model: engine.model, language, prompt, fetchImpl })
  }
  return groqTranscribe(blob, {
    key, model: engine.model, language, prompt, name,
    base: GROQ_BASE, fetchImpl,
  })
}

// One engine, one file: a small file goes up whole; a big one is decoded,
// downsampled and sent in eight-minute pieces with progress between them.
export async function transcribeWith(engine, file, { language = 'auto', prompt = '', duration = 0, onProgress, fetchImpl = fetch } = {}) {
  const size = Number(file && file.size) || 0
  const name = (file && file.name) || 'audio.webm'
  if (size <= MAX_UPLOAD_BYTES) {
    if (onProgress) onProgress({ stage: 'upload', percent: 3, engine: engine.label })
    const out = await runEngine(engine, file, { language: language === 'auto' ? '' : language, prompt, name, fetchImpl })
    if (out.ok && onProgress) onProgress({ stage: 'done', percent: 100, engine: engine.label })
    return { ...out, engine: engine.id, engineLabel: engine.label, model: out.model || engine.model, duration: Number(duration) || 0, chunks: 1 }
  }

  if (onProgress) onProgress({ stage: 'decode', percent: 2, engine: engine.label })
  const decoded = await decodeMono16k(file)
  if (decoded.duration > MAX_DECODE_SECONDS) {
    return { ok: false, code: 'too_long', message: 'الملف أطول من 3 ساعات — قسّمه لجزئين' }
  }
  const plan = chunkPlan(decoded.duration, { chunk: CHUNK_SECONDS, overlap: CHUNK_OVERLAP })
  const pieces = []
  const segments = []
  let text = ''
  let detected = ''
  for (let i = 0; i < plan.length; i++) {
    const { start, end } = plan[i]
    const from = Math.floor(start * 16000)
    const to = Math.min(decoded.samples.length, Math.floor(end * 16000))
    const wav = new Blob([encodeWav(decoded.samples.subarray(from, to), 16000)], { type: 'audio/wav' })
    if (onProgress) {
      onProgress({
        stage: 'chunk',
        percent: 5 + Math.round((i / plan.length) * 90),
        index: i + 1,
        total: plan.length,
        engine: engine.label,
      })
    }
    const out = await runEngine(engine, wav, { language: language === 'auto' ? '' : language, prompt, name: 'part-' + (i + 1) + '.wav', fetchImpl })
    if (!out.ok) {
      if (pieces.length) {
        // keep what we already transcribed instead of losing the whole file
        break
      }
      return { ...out, engine: engine.id, engineLabel: engine.label, chunks: plan.length }
    }
    text = (text + ' ' + out.text).trim()
    if (!detected && out.language) detected = out.language
    for (const s of out.segments) segments.push({ start: s.start + start, end: s.end + start, text: s.text })
    pieces.push({ offset: start, segments: out.segments })
  }
  if (onProgress) onProgress({ stage: 'done', percent: 100, engine: engine.label })
  const merged = mergeSegments(pieces.map((p) => ({ offset: p.offset, segments: p.segments })), { overlap: CHUNK_OVERLAP })
  return {
    ok: !!text,
    text,
    language: detected,
    segments: merged.length ? merged : segments.sort((a, b) => a.start - b.start).map((s, i) => ({ ...s, index: i })),
    model: engine.model,
    engine: engine.id,
    engineLabel: engine.label,
    duration: decoded.duration,
    chunks: plan.length,
  }
}

// The whole thing, with the fallback chain and one language answer at the end.
export async function transcribeFile(file, { engineId = DEFAULT_ENGINE, language = 'auto', prompt = '', duration = 0, onProgress, fetchImpl = fetch } = {}) {
  const chain = engineChain(engineId)
  if (!chain.length) {
    return { ok: false, code: 'no_engine', message: 'مفيش مفتاح لمحرك تحويل — افتح مفاتيح الذكاء وحط مفتاح Groq أو Gemini' }
  }
  const attempts = []
  for (const engine of chain) {
    let out
    try {
      out = await transcribeWith(engine, file, { language, prompt, duration, onProgress, fetchImpl })
    } catch (e) {
      out = { ok: false, code: 'failed', message: String((e && e.message) || e) }
    }
    if (out.ok) {
      return {
        ...out,
        language: out.language || guessLanguage(out.text),
        attempts,
        fallback: attempts.length > 0,
      }
    }
    attempts.push({ id: engine.id, label: engine.label, code: out.code, message: out.message })
    // A key that is missing or a file that is too big for this engine is worth
    // moving on from; anything else is worth one more try on the next engine.
  }
  const last = attempts[attempts.length - 1] || {}
  return {
    ok: false,
    code: last.code || 'failed',
    message: last.message || 'التحويل فشل',
    attempts,
  }
}
