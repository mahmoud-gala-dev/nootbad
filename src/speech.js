// The pure half of the audio-to-text tool: word diff for showing what the
// correction changed, subtitle formats, chunk planning, WAV encoding and the
// small text helpers. No DOM and no network, so the tests drive every branch.

export const AUDIO_EXTENSIONS = ['mp3', 'wav', 'm4a', 'ogg', 'oga', 'opus', 'webm', 'mp4', 'mpeg', 'mpga', 'flac', 'aac', 'aiff', 'aif', 'wma']

// Groq's free tier stops at 25 MB, so 24 MB leaves room for the form fields.
export const MAX_UPLOAD_BYTES = 24 * 1024 * 1024
// Eight minutes of 16 kHz mono speech is about 15 MB of WAV: well inside the
// limit, and long enough that the model keeps the context of a conversation.
export const CHUNK_SECONDS = 480
export const CHUNK_OVERLAP = 1.5
// A decode is the memory-heavy step: an hour of stereo 44.1 kHz audio is about
// 1.2 GB of float samples before it is mixed down. Past three hours we stop and
// ask for a split instead of crashing the tab.
export const MAX_DECODE_SECONDS = 3 * 60 * 60

export function isAudioFile(file) {
  if (!file) return false
  const type = String(file.type || '')
  if (type.startsWith('audio/')) return true
  if (type === 'video/webm' || type === 'video/mp4') return true
  const ext = String(file.name || '').split('.').pop().toLowerCase()
  return AUDIO_EXTENSIONS.includes(ext)
}

export function cleanName(name) {
  const base = String(name || '').split(/[\\/]/).pop().replace(/\.[a-z0-9]{1,5}$/i, '')
  return base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
}

// mm:ss, or h:mm:ss once the audio passes an hour.
export function clock(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(r).padStart(2, '0')
  return h ? h + ':' + mm + ':' + ss : mm + ':' + ss
}

// Subtitle stamp: 00:01:02,500 for SRT and 00:01:02.500 for WebVTT.
export function stamp(seconds, { comma = false } = {}) {
  const ms = Math.max(0, Math.round((Number(seconds) || 0) * 1000))
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const rest = ms % 1000
  const p = (n, w = 2) => String(n).padStart(w, '0')
  return p(h) + ':' + p(m) + ':' + p(s) + (comma ? ',' : '.') + p(rest, 3)
}

export function normalizeSegments(raw) {
  const list = (raw && raw.segments) || []
  const out = []
  list.forEach((s, i) => {
    const text = String((s && s.text) || '').trim()
    if (!text) return
    const start = Number(s.start) || 0
    const end = Number(s.end) || start
    out.push({ index: out.length, start, end, text })
  })
  return out
}

// Chunks are transcribed one at a time; this puts the pieces back on the
// original timeline and drops the tail of each overlap so nothing is said twice.
export function mergeSegments(parts, { overlap = CHUNK_OVERLAP } = {}) {
  const out = []
  ;(parts || []).forEach((part, n) => {
    const offset = Number(part.offset) || 0
    for (const s of part.segments || []) {
      if (n > 0 && overlap && s.end <= overlap + 0.2) continue
      out.push({ start: s.start + offset, end: s.end + offset, text: s.text })
    }
  })
  out.sort((a, b) => a.start - b.start)
  return out.map((s, i) => ({ index: i, start: s.start, end: s.end, text: s.text }))
}

export function toSrt(segments) {
  const rows = (segments || []).map((s, i) =>
    (i + 1) + '\n' + stamp(s.start, { comma: true }) + ' --> ' + stamp(s.end || s.start, { comma: true }) + '\n' + String(s.text || '').trim()
  )
  return rows.length ? rows.join('\n\n') + '\n' : ''
}

export function toVtt(segments) {
  const rows = (segments || []).map((s) =>
    stamp(s.start) + ' --> ' + stamp(s.end || s.start) + '\n' + String(s.text || '').trim()
  )
  return rows.length ? 'WEBVTT\n\n' + rows.join('\n\n') + '\n' : 'WEBVTT\n\n'
}

// No overlap by default: the chunk ends where the next one starts, and the
// merge step above uses the overlap only when the caller asked for one.
export function chunkPlan(duration, { chunk = CHUNK_SECONDS, overlap = 0 } = {}) {
  const total = Number(duration) || 0
  if (!total) return []
  const step = Math.max(1, chunk - overlap)
  const out = []
  for (let start = 0; start < total; start += step) {
    const end = Math.min(total, start + chunk)
    out.push({ start: Math.round(start * 1000) / 1000, end: Math.round(end * 1000) / 1000 })
    if (end >= total) break
  }
  return out
}

export function needsSplit(file) {
  return !!file && Number(file.size || 0) > MAX_UPLOAD_BYTES
}

export function tokenize(text) {
  return String(text == null ? '' : text).match(/[^\s]+/g) || []
}

// Word-level LCS. The common head and tail are trimmed first, because a
// correction touches a handful of words in a long transcript.
export function diffWords(before, after) {
  const a = tokenize(before)
  const b = tokenize(after)
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  let tailA = a.length
  let tailB = b.length
  while (tailA > head && tailB > head && a[tailA - 1] === b[tailB - 1]) { tailA--; tailB-- }
  const ops = []
  const push = (type, text) => {
    if (!text) return
    const last = ops[ops.length - 1]
    if (last && last.type === type) last.text += ' ' + text
    else ops.push({ type, text })
  }
  for (let i = 0; i < head; i++) push('same', a[i])
  for (const op of lcsOps(a.slice(head, tailA), b.slice(head, tailB))) push(op.type, op.text)
  for (let i = tailA; i < a.length; i++) push('same', a[i])
  return ops
}

function lcsOps(a, b) {
  if (!a.length) return b.map((w) => ({ type: 'add', text: w }))
  if (!b.length) return a.map((w) => ({ type: 'del', text: w }))
  // A pathological pair (a whole transcript rewritten) would allocate a huge
  // table; fall back to one replacement instead of freezing the window.
  if (a.length * b.length > 4000000) {
    return [...a.map((w) => ({ type: 'del', text: w })), ...b.map((w) => ({ type: 'add', text: w }))]
  }
  const m = b.length
  const dp = new Uint32Array((a.length + 1) * (m + 1))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * (m + 1) + j] = a[i] === b[j]
        ? dp[(i + 1) * (m + 1) + j + 1] + 1
        : Math.max(dp[(i + 1) * (m + 1) + j], dp[i * (m + 1) + j + 1])
    }
  }
  const out = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { out.push({ type: 'same', text: a[i] }); i++; j++ }
    else if (dp[(i + 1) * (m + 1) + j] >= dp[i * (m + 1) + j + 1]) { out.push({ type: 'del', text: a[i] }); i++ }
    else { out.push({ type: 'add', text: b[j] }); j++ }
  }
  while (i < a.length) { out.push({ type: 'del', text: a[i] }); i++ }
  while (j < b.length) { out.push({ type: 'add', text: b[j] }); j++ }
  return out
}

export function diffSummary(ops) {
  let added = 0
  let removed = 0
  for (const op of ops || []) {
    const n = tokenize(op.text).length
    if (op.type === 'add') added += n
    else if (op.type === 'del') removed += n
  }
  return { added, removed, changed: added + removed }
}

// Arabic wins whenever it is at least as present as Latin script, which is what
// an Arabic transcript with a few English terms looks like.
export function guessLanguage(text) {
  const t = String(text || '')
  const arabic = (t.match(/[\u0600-\u06FF]/g) || []).length
  const latin = (t.match(/[A-Za-z]/g) || []).length
  if (!arabic && !latin) return ''
  // An Arabic transcript usually carries a few English technical terms, so a
  // substantial share of Arabic letters is enough to call it Arabic.
  return arabic >= latin * 0.3 ? 'ar' : 'en'
}

export function stripFences(text) {
  let t = String(text || '').trim()
  const fenced = t.match(/^```[a-z]*\n([\s\S]*?)\n```$/i)
  if (fenced) t = fenced[1].trim()
  return t.replace(/^(النص المصحح|corrected text|transcript)\s*[:：]\s*/i, '').trim()
}

export function correctionPrompt(text, lang = 'ar') {
  const rules = lang === 'ar'
    ? 'انت مدقّق نصوص عربي شغال على نص مفرّغ من الصوت. صحّح الأخطاء الإملائية وعلامات الترقيم والكلمات اللي اتسمعت غلط، من غير ما تغيّر المعنى ولا الأسلوب ولا اللغة، ومن غير ترجمة. سيب أسماء الأعلام والمصطلحات التقنية والأرقام زي ما هي. رجّع النص المصحح بس، من غير أي شرح ولا مقدمة.'
    : 'You are proofreading a speech transcript. Fix spelling, punctuation and mis-heard words without changing the meaning, the style or the language, and without translating. Keep names, technical terms and numbers as they are. Return only the corrected text, with no explanation and no preamble.'
  return rules + '\n\n' + String(text || '')
}

// "replace this word with that one", as spoken. Whole-word first; if the
// transcript spells it differently (Arabic prefixes, inflection), the plain
// string replace still finds it.
export function replaceWords(text, from, to) {
  const source = String(text || '')
  const target = String(from || '').trim()
  const replacement = String(to || '').trim()
  if (!target) return { text: source, count: 0 }
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  let count = 0
  let out = source
  try {
    const re = new RegExp('(^|[^\\p{L}\\p{N}_])(' + escaped + ')(?=$|[^\\p{L}\\p{N}_])', 'gu')
    out = source.replace(re, (whole, pre) => { count++; return pre + replacement })
  } catch (e) {
    count = 0
  }
  // A short word inside a longer one ("قال" inside "المقال") is a different
  // word; only a long enough target earns the looser second pass.
  if (!count && target.length >= 4) {
    const parts = source.split(target)
    count = parts.length - 1
    out = parts.join(replacement)
  }
  return { text: out, count }
}

// Speech leaves "الاسم." or "؟" on its own; a word replacement wants just the
// word.
export function spokenWord(text) {
  return String(text || '')
    .replace(/[.,،؛;:!?؟"“”'‘’()\[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function exportName(title, ext) {
  const base = String(title || 'transcript')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return (base || 'transcript') + '.' + String(ext || 'txt').replace(/^\./, '')
}

export function toMono(channels) {
  const list = (channels || []).filter(Boolean)
  if (!list.length) return new Float32Array(0)
  if (list.length === 1) return list[0]
  const length = Math.min(...list.map((c) => c.length))
  const out = new Float32Array(length)
  for (let i = 0; i < length; i++) {
    let sum = 0
    for (const c of list) sum += c[i]
    out[i] = sum / list.length
  }
  return out
}

export function resample(input, fromRate, toRate) {
  const data = input || new Float32Array(0)
  if (!fromRate || !toRate || fromRate === toRate) return data
  const ratio = fromRate / toRate
  const length = Math.max(1, Math.floor(data.length / ratio))
  const out = new Float32Array(length)
  for (let i = 0; i < length; i++) {
    const pos = i * ratio
    const i0 = Math.floor(pos)
    const i1 = Math.min(data.length - 1, i0 + 1)
    const frac = pos - i0
    out[i] = data[i0] * (1 - frac) + data[i1] * frac
  }
  return out
}

// 16-bit PCM WAV: the one format every browser can make without a codec, and
// what Groq itself recommends for a smaller upload.
export function encodeWav(samples, sampleRate = 16000) {
  const data = samples instanceof Float32Array ? samples : new Float32Array(samples || [])
  const bytes = data.length * 2
  const buffer = new ArrayBuffer(44 + bytes)
  const view = new DataView(buffer)
  const str = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)) }
  str(0, 'RIFF')
  view.setUint32(4, 36 + bytes, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  str(36, 'data')
  view.setUint32(40, bytes, true)
  let off = 44
  for (let i = 0; i < data.length; i++, off += 2) {
    const s = Math.max(-1, Math.min(1, data[i]))
    view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return buffer
}

export function percent(done, total) {
  const t = Number(total) || 0
  if (!t) return 0
  return Math.max(0, Math.min(100, Math.round((Number(done) || 0) / t * 100)))
}
