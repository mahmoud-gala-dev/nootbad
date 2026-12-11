// Focus timer maths: clock text, elapsed time from a start stamp, and the
// little summary the app shows. Pure so it can be tested.

export function fmtClock(totalSeconds) {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const p = (n) => String(n).padStart(2, '0')
  return h > 0 ? h + ':' + p(m) + ':' + p(sec) : m + ':' + p(sec)
}

export function minutesOf(seconds) {
  return Math.max(0, Math.round((Number(seconds) || 0) / 60))
}

// Whole seconds since the run started, added to whatever was already banked.
export function elapsedSeconds(base = 0, startedAt = null, nowMs = Date.now()) {
  const b = Math.max(0, Math.round(Number(base) || 0))
  if (!startedAt) return b
  const t = typeof startedAt === 'number' ? startedAt : Date.parse(startedAt)
  if (!Number.isFinite(t)) return b
  return b + Math.max(0, Math.floor((nowMs - t) / 1000))
}

export function remainingSeconds(targetSeconds, elapsed) {
  return Math.max(0, Math.round(Number(targetSeconds) || 0) - Math.max(0, Math.round(Number(elapsed) || 0)))
}

export function progress(targetSeconds, elapsed) {
  const t = Number(targetSeconds) || 0
  if (t <= 0) return 0
  return Math.min(1, Math.max(0, (Number(elapsed) || 0) / t))
}

// What the app keeps in settings so a closed window can pick the run back up.
export function parseRun(raw) {
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw || 'null') : raw
    if (!v || typeof v !== 'object') return null
    const mode = v.mode === 'stopwatch' ? 'stopwatch' : 'timer'
    const target = Math.max(0, Math.round(Number(v.target) || 0))
    const base = Math.max(0, Math.round(Number(v.base) || 0))
    const startedAt = v.startedAt && Number.isFinite(Date.parse(v.startedAt)) ? v.startedAt : null
    const taskId = v.taskId == null ? null : Number(v.taskId)
    if (mode === 'timer' && target <= 0) return null
    if (!startedAt && base <= 0) return null
    return { mode, target, base, startedAt, taskId }
  } catch (e) {
    return null
  }
}

export function summarize(rows) {
  const list = Array.isArray(rows) ? rows : []
  const totalSeconds = list.reduce((n, r) => n + (Number(r.seconds) || 0), 0)
  const longest = list.reduce((n, r) => Math.max(n, Number(r.seconds) || 0), 0)
  return { count: list.length, totalSeconds, minutes: minutesOf(totalSeconds), longest }
}

// Short durations read badly as "0 minutes", so say the unit out loud.
export function humanDuration(seconds, lang = 'ar') {
  const s = Math.max(0, Math.round(Number(seconds) || 0))
  const ar = lang === 'ar'
  if (s < 60) return s + (ar ? ' ثانية' : 's')
  const m = Math.floor(s / 60)
  const rest = s % 60
  if (m < 60) return m + (ar ? ' دقيقة' : 'm') + (rest ? (ar ? ' و' + rest + ' ثانية' : ' ' + rest + 's') : '')
  const h = Math.floor(m / 60)
  return h + (ar ? ' ساعة' : 'h') + (m % 60 ? (ar ? ' و' + (m % 60) + ' دقيقة' : ' ' + (m % 60) + 'm') : '')
}

export function dayOf(iso) {
  return String(iso || '').slice(0, 10)
}

// ---- week view ----

const DAY_MS = 86400000

export function dayKey(ms) {
  const d = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}

// The last n days, oldest first, each with the day key and a short label.
export function lastNDays(n = 7, nowMs = Date.now(), lang = 'ar') {
  const out = []
  for (let i = n - 1; i >= 0; i--) {
    const ms = nowMs - i * DAY_MS
    const d = new Date(ms)
    out.push({
      day: dayKey(ms),
      label: d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short' }),
      minutes: 0,
      seconds: 0,
    })
  }
  return out
}

export function weeklySummary(sessions, { nowMs = Date.now(), days = 7, lang = 'ar' } = {}) {
  const buckets = lastNDays(days, nowMs, lang)
  const byDay = new Map(buckets.map((b) => [b.day, b]))
  let total = 0
  let count = 0
  let longest = 0
  for (const s of sessions || []) {
    const key = dayOf(s.started_at) || dayKey(Date.parse(s.started_at) || nowMs)
    const bucket = byDay.get(key)
    if (!bucket) continue
    const seconds = Math.max(0, Number(s.seconds) || 0)
    total += seconds
    count += 1
    longest = Math.max(longest, seconds)
    bucket.seconds += seconds
    bucket.minutes = minutesOf(bucket.seconds)
  }
  const best = buckets.reduce((a, b) => (b.seconds > a.seconds ? b : a), buckets[0] || { seconds: 0 })
  return { days: buckets, totalSeconds: total, minutes: minutesOf(total), count, longest, best }
}

export function perTaskTotals(sessions, tasks = []) {
  const names = new Map((tasks || []).map((t) => [Number(t.id), t.title || '']))
  const map = new Map()
  for (const s of sessions || []) {
    if (s.task_id == null) continue
    const id = Number(s.task_id)
    map.set(id, (map.get(id) || 0) + (Number(s.seconds) || 0))
  }
  return [...map.entries()]
    .map(([id, seconds]) => ({ id, title: names.get(id) || ('#' + id), seconds }))
    .sort((a, b) => b.seconds - a.seconds)
}
