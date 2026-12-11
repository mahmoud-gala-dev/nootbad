// Pure helpers for the mini tools: JSON, CSV, text diff, work hours.
// No React and no DB here so they can be unit tested under Node.

export function formatJson(text, { minify = false } = {}) {
  const src = String(text || '').trim()
  if (!src) return { ok: false, error: 'فاضي', empty: true }
  let value
  try { value = JSON.parse(src) } catch (e) {
    const msg = String(e.message || '')
    const loc = locateJsonError(src, msg)
    return { ok: false, error: msg, line: loc.line, col: loc.col }
  }
  const out = minify ? JSON.stringify(value) : JSON.stringify(value, null, 2)
  return { ok: true, text: out, keys: countKeys(value), bytes: new TextEncoder().encode(out).length }
}

// Chrome puts "at position N (line L column C)" in the message, Node only says
// "Unexpected token". Fall back to a small scan so the UI can still point at a line.
function locateJsonError(src, msg) {
  const pos = msg.match(/position (\d+)/)
  if (pos) {
    const before = src.slice(0, Number(pos[1]))
    return { line: before.split('\n').length, col: Number(pos[1]) - before.lastIndexOf('\n') }
  }
  const lc = msg.match(/line (\d+) column (\d+)/)
  if (lc) return { line: Number(lc[1]), col: Number(lc[2]) }
  const lines = src.split('\n')
  for (let i = 0; i < lines.length; i++) {
    if (/:\s*[}\]]/.test(lines[i]) || /,\s*[}\]]/.test(lines[i])) {
      const at = lines[i].search(/[}\]]/)
      return { line: i + 1, col: at + 1 }
    }
  }
  let depth = 0, inStr = false, esc = false
  for (const c of src) {
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue }
    if (c === '"') inStr = true
    else if (c === '{' || c === '[') depth++
    else if (c === '}' || c === ']') depth--
  }
  if (inStr) return { line: lines.length, col: lines[lines.length - 1].length + 1 }
  if (depth > 0) return { line: lines.length, col: lines[lines.length - 1].length + 1 }
  return { line: 0, col: 0 }
}

function countKeys(v, n = 0) {
  if (Array.isArray(v)) return v.reduce((a, x) => countKeys(x, a), n)
  if (v && typeof v === 'object') return Object.keys(v).reduce((a, k) => countKeys(v[k], a + 1), n)
  return n
}

// RFC 4180-ish parser: quotes, escaped quotes, CRLF, and a trailing newline.
export function parseCsv(text) {
  const src = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const rows = []
  let row = [], field = '', quoted = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = '' }
    else field += c
  }
  if (field.length || row.length) { row.push(field); rows.push(row) }
  return rows.filter((r) => r.length > 1 || (r[0] || '').trim() !== '')
}

export function csvToJson(text, { delimiter = ',' } = {}) {
  const rows = parseCsv(delimiter === ',' ? text : String(text || '').split('\n').map((l) => l))
  if (!rows.length) return { ok: false, error: 'مفيش صفوف' }
  const head = rows[0].map((h, i) => (h || '').trim() || 'col' + (i + 1))
  const out = rows.slice(1).map((r) => {
    const o = {}
    head.forEach((h, i) => { o[h] = r[i] !== undefined ? r[i] : '' })
    return o
  })
  return { ok: true, rows: out.length, json: JSON.stringify(out, null, 2), head }
}

export function jsonToCsv(text) {
  let data
  try { data = JSON.parse(String(text || '')) } catch (e) { return { ok: false, error: String(e.message || e) } }
  const list = Array.isArray(data) ? data : [data]
  if (!list.length) return { ok: false, error: 'مفيش بيانات' }
  if (typeof list[0] !== 'object' || list[0] === null) return { ok: false, error: 'لازم تكون مصفوفة أوبجكتس' }
  const head = [...new Set(list.flatMap((o) => Object.keys(o || {})))]
  const esc = (v) => {
    const s = v === undefined || v === null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v))
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  const lines = [head.join(',')].concat(list.map((o) => head.map((h) => esc(o && o[h])).join(',')))
  return { ok: true, csv: lines.join('\n'), rows: list.length, cols: head.length }
}

// Classic LCS diff over lines, emitted as runs so the UI can render both sides.
export function diffLines(aText, bText, { ignoreWhitespace = false } = {}) {
  const tidy = (s) => (ignoreWhitespace ? s.replace(/[ \t]+/g, ' ').replace(/[ \t]+$/, '') : s)
  const a = String(aText || '').split('\n').map(tidy)
  const b = String(bText || '').split('\n').map(tidy)
  const n = a.length, m = b.length
  if (n * m > 4_000_000) return { ok: false, error: 'النصين كبار أوي للمقارنة السريعة' }
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const rows = []
  let i = 0, j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) { rows.push({ type: 'same', a: a[i], b: b[j], na: i + 1, nb: j + 1 }); i++; j++ }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { rows.push({ type: 'del', a: a[i], b: '', na: i + 1, nb: null }); i++ }
    else { rows.push({ type: 'add', a: '', b: b[j], na: null, nb: j + 1 }); j++ }
  }
  while (i < n) { rows.push({ type: 'del', a: a[i], b: '', na: i + 1, nb: null }); i++ }
  while (j < m) { rows.push({ type: 'add', a: '', b: b[j], na: null, nb: j + 1 }); j++ }
  const stats = {
    added: rows.filter((r) => r.type === 'add').length,
    removed: rows.filter((r) => r.type === 'del').length,
    same: rows.filter((r) => r.type === 'same').length,
  }
  return { ok: true, rows, stats, identical: stats.added === 0 && stats.removed === 0 }
}

// Only the changed lines, with a little context, so an AI call stays small.
export function diffSummary(diff, { context = 0, limit = 120 } = {}) {
  if (!diff || !diff.ok) return ''
  const keep = []
  diff.rows.forEach((r, idx) => {
    if (r.type === 'same') return
    for (let k = Math.max(0, idx - context); k <= Math.min(diff.rows.length - 1, idx + context); k++) keep.push(k)
  })
  const uniq = [...new Set(keep)].sort((x, y) => x - y).slice(0, limit)
  return uniq.map((k) => {
    const r = diff.rows[k]
    if (r.type === 'add') return '+ ' + r.b
    if (r.type === 'del') return '- ' + r.a
    return '  ' + r.a
  }).join('\n')
}

export function buildDiffAiPrompt({ mode = 'explain', diffText = '', a = '', b = '', question = '' }) {
  const head = {
    explain: 'اشرح الفرق بين النسختين في نقاط قصيرة، وقول لو فيه خطر أو سلوك اتغيّر بالغلط.',
    review: 'راجع التغيير ده كأنك بتراجع PR: إيه اللي ممكن يكسر، وإيه اللي ناقص، وإيه اللي محتاج اختبار.',
    fix: 'اقترح التعديل الصح للأسطر اللي اتغيّرت، واكتب بس الأجزاء اللي محتاجة تتغيّر.',
  }[mode] || 'اشرح الفرق في نقاط قصيرة.'
  const parts = [head, '']
  if (diffText) { parts.push('الفرق (سطور - محذوفة، + مضافة):'); parts.push(diffText) }
  if (a || b) {
    parts.push('')
    if (a) { parts.push('النسخة القديمة:'); parts.push(a.slice(0, 4000)) }
    if (b) { parts.push('النسخة الجديدة:'); parts.push(b.slice(0, 4000)) }
  }
  if (question) { parts.push(''); parts.push('سؤالي: ' + question) }
  parts.push('')
  parts.push('رد بالعربي المصري، مختصر، ومتخترعش حاجات مش موجودة في النص.')
  return parts.join('\n')
}

// Work hours: handles an end time after midnight and unpaid breaks.
export function hoursBetween(start, end, breakMinutes = 0) {
  const t = (s) => {
    const m = String(s || '').match(/^(\d{1,2}):(\d{2})$/)
    if (!m) return null
    const h = Number(m[1]), mi = Number(m[2])
    if (h > 23 || mi > 59) return null
    return h * 60 + mi
  }
  const s = t(start), e = t(end)
  if (s === null || e === null) return { ok: false, error: 'الوقت لازم يكون بالشكل HH:MM' }
  let mins = e - s
  if (mins < 0) mins += 24 * 60
  const br = Math.max(0, Number(breakMinutes) || 0)
  const net = mins - br
  if (net < 0) return { ok: false, error: 'الاستراحة أكبر من وقت الشغل' }
  return { ok: true, minutes: net, gross: mins, breakMinutes: br, text: fmtMinutes(net), decimal: Math.round((net / 60) * 100) / 100 }
}

export function fmtMinutes(mins) {
  const m = Math.max(0, Math.round(mins || 0))
  const h = Math.floor(m / 60), r = m % 60
  if (!h) return r + ' دقيقة'
  if (!r) return h + ' ساعة'
  return h + ' ساعة و' + r + ' دقيقة'
}

// Word-level diff of two changed lines, so the UI can show what actually moved.
export function inlineDiff(aText, bText) {
  const tok = (s) => String(s || '').match(/\s+|[^\s]+/g) || []
  const a = tok(aText), b = tok(bText)
  const n = a.length, m = b.length
  if (n * m > 250_000) return [{ t: 'del', s: String(aText || '') }, { t: 'add', s: String(bText || '') }]
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const out = []
  const push = (t, s) => {
    const last = out[out.length - 1]
    if (last && last.t === t) last.s += s
    else out.push({ t, s })
  }
  let i = 0, j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) { push('same', a[i]); i++; j++ }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { push('del', a[i]); i++ }
    else { push('add', b[j]); j++ }
  }
  while (i < n) { push('del', a[i]); i++ }
  while (j < m) { push('add', b[j]); j++ }
  return out
}

// Plain unified-style text, for pasting into a chat or an issue.
export function diffToText(diff) {
  if (!diff || !diff.ok) return ''
  return diff.rows.map((r) => (r.type === 'add' ? '+ ' + r.b : r.type === 'del' ? '- ' + r.a : '  ' + r.a)).join('\n')
}

// Work-hours rows as CSV, so the sheet opens in Excel or Numbers.
export function hoursCsv(rows) {
  const head = ['day', 'start', 'finish', 'break_minutes', 'minutes', 'hours', 'task']
  const cell = (v) => {
    const s = String(v == null ? '' : v)
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  const lines = [head.join(',')]
  for (const r of rows || []) {
    lines.push([r.day, r.start, r.finish, r.brk, r.minutes, Math.round(((r.minutes || 0) / 60) * 100) / 100, r.task].map(cell).join(','))
  }
  return lines.join('\n')
}
