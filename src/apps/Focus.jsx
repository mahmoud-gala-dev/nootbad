import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, one, nowISO } from '../db.js'
import { fmtClock, elapsedSeconds, remainingSeconds, progress, parseRun, summarize, minutesOf, humanDuration, weeklySummary, perTaskTotals } from '../focus.js'
import { PlayIcon, StopIcon, PauseIcon, PlusIcon, TrashIcon, CheckIcon, ClockIcon, RefreshIcon } from '../icons.jsx'

const KEY = 'focus_state'
const PREF = 'focus_prefs'
const DURATIONS = [15, 25, 45, 60]
const pad = (n) => String(n).padStart(2, '0')
const todayIso = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }

const getSetting = (k) => { try { const r = one('SELECT value FROM settings WHERE key = ?', [k]); return r ? r.value : '' } catch (e) { return '' } }
const putSetting = (k, v) => { try { run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [k, v]) } catch (e) {} }

export default function Focus() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [tasks, setTasks] = React.useState([])
  const [sessions, setSessions] = React.useState([])
  const [mode, setMode] = React.useState('timer')
  const [target, setTarget] = React.useState(25 * 60)
  const [custom, setCustom] = React.useState('')
  const [taskId, setTaskId] = React.useState(null)
  const [base, setBase] = React.useState(0)
  const [startedAt, setStartedAt] = React.useState(null)
  const [now, setNow] = React.useState(Date.now())
  const [title, setTitle] = React.useState('')
  const [flash, setFlash] = React.useState(false)
  const [note, setNote] = React.useState('')
  const [phase, setPhase] = React.useState('focus')
  const [breakLen, setBreakLen] = React.useState(5 * 60)
  const [rounds, setRounds] = React.useState(4)
  const [round, setRound] = React.useState(1)
  const [autoBreak, setAutoBreak] = React.useState(true)
  const [weekSessions, setWeekSessions] = React.useState([])
  const rangFor = React.useRef('')

  const loadTasks = React.useCallback(() => setTasks(all('SELECT * FROM focus_tasks ORDER BY done, id DESC')), [])
  const loadSessions = React.useCallback(() => setSessions(all('SELECT * FROM focus_sessions WHERE started_at LIKE ? ORDER BY id DESC', [todayIso() + '%'])), [])
  const totals = React.useMemo(() => {
    const map = {}
    for (const s of all('SELECT task_id, seconds FROM focus_sessions')) {
      if (s.task_id == null) continue
      map[s.task_id] = (map[s.task_id] || 0) + (s.seconds || 0)
    }
    return map
  }, [sessions])

  const loadWeek = React.useCallback(() => setWeekSessions(all('SELECT * FROM focus_sessions')), [])
  React.useEffect(() => { loadWeek() }, [loadWeek])

  React.useEffect(() => {
    loadTasks(); loadSessions()
    try {
      const p = JSON.parse(getSetting(PREF) || 'null')
      if (p) {
        if (p.mode === 'stopwatch' || p.mode === 'timer') setMode(p.mode)
        if (Number(p.target) > 0) setTarget(Number(p.target))
        if (p.taskId != null) setTaskId(Number(p.taskId))
        if (Number(p.breakLen) > 0) setBreakLen(Number(p.breakLen))
        if (Number(p.rounds) > 0) setRounds(Number(p.rounds))
        if (typeof p.autoBreak === 'boolean') setAutoBreak(p.autoBreak)
      }
    } catch (e) {}
    const saved = parseRun(getSetting(KEY))
    if (saved) {
      setMode(saved.mode); setTarget(saved.mode === 'timer' ? saved.target : 0)
      setBase(saved.base); setStartedAt(saved.startedAt); setTaskId(saved.taskId)
    }
  }, [loadTasks, loadSessions])

  const running = !!startedAt
  const elapsed = elapsedSeconds(base, startedAt, now)
  const left = remainingSeconds(target, elapsed)
  const done = mode === 'timer' && running && left === 0

  React.useEffect(() => {
    if (!running) return
    const i = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(i)
  }, [running])

  // a short beep when a countdown lands on zero, once per run
  React.useEffect(() => {
    if (!(mode === 'timer' && running && left === 0)) return
    const stamp = String(startedAt)
    if (rangFor.current === stamp) return
    rangFor.current = stamp
    try {
      const AC = window.AudioContext || window.webkitAudioContext
      if (AC) {
        const ctx = new AC()
        const o = ctx.createOscillator(); const g = ctx.createGain()
        o.type = 'sine'; o.frequency.value = 880
        g.gain.value = 0.15
        o.connect(g); g.connect(ctx.destination)
        o.start(); o.stop(ctx.currentTime + 0.35)
        setTimeout(() => ctx.close && ctx.close(), 800)
      }
    } catch (e) {}
    setFlash(true); setTimeout(() => setFlash(false), 1800)
    const wasBreak = phase === 'break'
    finish(true)
    if (wasBreak) {
      setPhase('focus'); setTarget(target || 25 * 60); setBase(0); setStartedAt(null)
      persist(null)
    } else if (autoBreak) {
      setPhase('break')
      const bt = breakLen
      setTarget(bt); setBase(0)
      const startedAtNow = nowISO()
      setStartedAt(startedAtNow)
      persist({ mode: 'timer', target: bt, base: 0, startedAt: startedAtNow, taskId })
      setNote(ar ? 'وقت الراحة — خد نفس' : 'break time')
    }
  }, [left, running, mode, startedAt])

  const persist = (next) => putSetting(KEY, next ? JSON.stringify(next) : '')

  // keep the chosen mode, length and task so reopening lands where he left off
  React.useEffect(() => {
    putSetting(PREF, JSON.stringify({ mode, target, taskId, breakLen, rounds, autoBreak }))
  }, [mode, target, taskId, breakLen, rounds, autoBreak])

  const start = () => {
    setNow(Date.now())
    setStartedAt(nowISO())
    persist({ mode, target, base, startedAt: nowISO(), taskId })
    setNote('')
  }

  const pause = () => {
    const banked = elapsedSeconds(base, startedAt, Date.now())
    setBase(banked); setStartedAt(null)
    persist({ mode, target, base: banked, startedAt: null, taskId })
  }

  const reset = () => {
    setBase(0); setStartedAt(null); setNote('')
    persist(null)
  }

  const finish = (auto = false) => {
    const seconds = Math.max(0, elapsedSeconds(base, startedAt, Date.now()))
    if (seconds >= 10) {
      const end = nowISO()
      run('INSERT INTO focus_sessions (task_id, mode, seconds, started_at, ended_at) VALUES (?,?,?,?,?)',
        [taskId, mode, seconds, new Date(Date.now() - seconds * 1000).toISOString(), end])
      loadSessions(); loadWeek()
      setNote((ar ? 'اتحفظت جلسة ' : 'saved ') + fmtClock(seconds))
      if (phase === 'focus') setRound((r) => Math.min(rounds, r + 1))
    }
    setBase(0); setStartedAt(null)
    persist(null)
  }

  const addTask = () => {
    const t = title.trim()
    if (!t) return
    run('INSERT INTO focus_tasks (title, done, created_at) VALUES (?,?,?)', [t, 0, nowISO()])
    setTitle('')
    loadTasks()
  }

  const toggleTask = (t) => {
    run('UPDATE focus_tasks SET done = ? WHERE id = ?', [t.done ? 0 : 1, t.id])
    loadTasks()
  }
  const delTask = (id) => {
    run('DELETE FROM focus_tasks WHERE id = ?', [id])
    if (taskId === id) setTaskId(null)
    loadTasks()
  }

  const summary = summarize(sessions)
  const week = weeklySummary(weekSessions, { lang })
  const topTasks = perTaskTotals(weekSessions.filter((x) => (x.started_at || '').slice(0, 10) >= week.days[0].day), tasks).slice(0, 3)
  const currentTask = tasks.find((t) => t.id === taskId) || null
  const display = mode === 'timer' ? fmtClock(running ? left : (left || target)) : fmtClock(elapsed)
  const pct = mode === 'timer' ? progress(target, elapsed) : 0
  const openTasks = tasks.filter((t) => !t.done)

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
      <div className="row" style={{ gap: 8 }}>
        <span className="icon-glyph g-focus" style={{ width: 26, height: 26, borderRadius: 8 }}><ClockIcon size={14} /></span>
        <span className="grow small muted">{ar ? 'اقفل على مهمة واحدة واقيس وقتها.' : 'Lock onto one task and measure it.'}</span>
        <span className="small muted">{summary.count} {ar ? 'جلسة النهاردة' : 'today'}</span>
      </div>

      <div className="focus-clock card" style={{ display: 'grid', gap: 10, justifyItems: 'center', padding: 18, background: flash ? 'rgba(52,211,153,.16)' : undefined }}>
        <div className="row" style={{ gap: 6 }}>
          <span className="chip" style={{ border: 0, background: phase === 'break' ? 'rgba(52,211,153,.18)' : 'rgba(99,102,241,.18)' }}>
            {phase === 'break' ? (ar ? 'راحة' : 'break') : (ar ? 'تركيز' : 'focus')}
          </span>
          <span className="small muted">{ar ? 'جلسة' : 'round'} <span dir="ltr">{round}</span> / <span dir="ltr">{rounds}</span></span>
        </div>
        <div className="mono" dir="ltr" style={{ fontSize: 54, fontWeight: 700, letterSpacing: -1 }}>{display}</div>
        {mode === 'timer' && (
          <div style={{ width: '100%', height: 6, borderRadius: 99, background: 'rgba(255,255,255,.12)', overflow: 'hidden' }}>
            <div style={{ width: Math.round(pct * 100) + '%', height: '100%', background: 'var(--accent)', transition: 'width .3s linear' }} />
          </div>
        )}
        <div className="small muted" style={{ textAlign: 'center' }}>
          {currentTask ? (ar ? 'بتركز على: ' : 'focusing on: ') + currentTask.title : (ar ? 'مفيش مهمة مختارة' : 'no task picked')}
        </div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
          {!running && (
            <button className="btn primary" onClick={start}><PlayIcon size={14} /> {ar ? (base > 0 ? 'كمّل' : 'ابدأ') : 'start'}</button>
          )}
          {running && <button className="btn" onClick={pause}><PauseIcon size={14} /> {ar ? 'وقّف مؤقتًا' : 'pause'}</button>}
          <button className="btn" onClick={() => finish()} disabled={!running && base === 0}><StopIcon size={14} /> {ar ? 'إنهاء وحفظ' : 'finish & save'}</button>
          <button className="btn ghost" onClick={reset} disabled={running || base === 0}><RefreshIcon size={13} /> {ar ? 'تصفير' : 'reset'}</button>
        </div>
        {note && <div className="small" style={{ color: 'var(--ok)' }}><CheckIcon size={12} /> {note}</div>}
      </div>

      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <div className="seg">
          {[['timer', ar ? 'مؤقت' : 'timer'], ['stopwatch', ar ? 'عدّاد' : 'stopwatch']].map(([k, l]) => (
            <button key={k} className={mode === k ? 'on' : ''} onClick={() => { if (running) return; setMode(k); if (k === 'timer') { setBase(0); persist(null) } }}>{l}</button>
          ))}
        </div>
        {mode === 'timer' && DURATIONS.map((m) => (
          <button key={m} className={'chip' + (target === m * 60 ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', opacity: running ? .6 : 1 }}
            onClick={() => { if (running) return; setTarget(m * 60); setBase(0); persist(null) }}>{m} {ar ? 'د' : 'm'}</button>
        ))}
        {mode === 'timer' && (
          <span className="row" style={{ gap: 4 }}>
            <input className="input" style={{ width: 64, padding: '4px 8px' }} inputMode="numeric" placeholder={ar ? 'دقايق' : 'min'}
              value={custom} onChange={(e) => setCustom(e.target.value)} />
            <button className="btn sm" disabled={running} onClick={() => {
              const m = Number(custom)
              if (m > 0) { setTarget(Math.round(m * 60)); setBase(0); persist(null); setCustom('') }
            }}>{ar ? 'حدد' : 'set'}</button>
          </span>
        )}
      </div>

      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="small muted">{ar ? 'استراحة' : 'break'}</span>
        {[3, 5, 10].map((m) => (
          <button key={m} className={'chip' + (breakLen === m * 60 ? '' : ' tag')} style={{ border: 0, cursor: 'pointer' }}
            onClick={() => setBreakLen(m * 60)}>{m} {ar ? 'د' : 'm'}</button>
        ))}
        <span className="small muted">{ar ? 'جلسات' : 'rounds'}</span>
        {[2, 4, 6].map((n) => (
          <button key={n} className={'chip' + (rounds === n ? '' : ' tag')} style={{ border: 0, cursor: 'pointer' }}
            onClick={() => setRounds(n)}>{n}</button>
        ))}
        <label className="row small" style={{ gap: 5 }}>
          <input type="checkbox" aria-label={ar ? 'استراحة تلقائية' : 'auto break'} checked={autoBreak} onChange={(e) => setAutoBreak(e.target.checked)} />
          {ar ? 'راحة تلقائية بعد كل جلسة' : 'auto break'}
        </label>
      </div>

      <div className="card" style={{ display: 'grid', gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <b className="grow">{ar ? 'مهام التركيز' : 'Focus tasks'}</b>
          <span className="small muted">{openTasks.length} {ar ? 'مفتوحة' : 'open'}</span>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <input className="input grow" value={title} onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') addTask() }}
            placeholder={ar ? 'اكتب المهمة اللي هتركز عليها' : 'what are you focusing on?'} />
          <button className="btn primary sm" onClick={addTask}><PlusIcon size={13} /> {ar ? 'ضيف' : 'add'}</button>
        </div>
        {tasks.length === 0 && <div className="small muted">{ar ? 'مفيش مهام لسه — ضيف واحدة فوق.' : 'No tasks yet.'}</div>}
        {tasks.map((t) => (
          <div key={t.id} className="row" style={{ gap: 8, padding: '4px 0', borderBottom: '1px dashed var(--border)' }}>
            <button className="iconbtn" onClick={() => toggleTask(t)} title={ar ? 'خلصت' : 'done'}>
              {t.done ? <CheckIcon size={13} /> : <span style={{ width: 13, height: 13, border: '1px solid var(--border-strong)', borderRadius: 4, display: 'inline-block' }} />}
            </button>
            <span className="grow" style={{ fontSize: 13, textDecoration: t.done ? 'line-through' : 'none', opacity: t.done ? .6 : 1 }}>{t.title}</span>
            <span className="small muted" dir="ltr">{totals[t.id] ? humanDuration(totals[t.id], lang) : '—'}</span>
            <button className="btn sm" disabled={running || t.done} onClick={() => setTaskId(t.id)}>{ar ? 'ركّز' : 'focus'}</button>
            <button className="iconbtn" onClick={() => delTask(t.id)}><TrashIcon size={13} /></button>
          </div>
        ))}
      </div>

      <div className="card" style={{ display: 'grid', gap: 4 }}>
        <b>{ar ? 'النهاردة' : 'Today'}</b>
        <div className="row small muted"><span className="grow">{ar ? 'إجمالي التركيز' : 'total focus'}</span><span dir="ltr">{humanDuration(summary.totalSeconds, lang)}</span></div>
        <div className="row small muted"><span className="grow">{ar ? 'أطول جلسة' : 'longest session'}</span><span dir="ltr">{humanDuration(summary.longest, lang)}</span></div>
        {week && week.count > 0 && (
          <div style={{ marginTop: 8 }}>
            <div className="row small muted" style={{ marginBottom: 4 }}>
              <span className="grow">{ar ? 'آخر ٧ أيام' : 'last 7 days'}</span>
              <span dir="ltr">{humanDuration(week.totalSeconds, lang)}</span>
            </div>
            <div style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height: 54 }} dir="ltr">
              {week.days.map((d) => {
                const h = week.days.reduce((m, x) => Math.max(m, x.seconds), 0) || 1
                return (
                  <div key={d.day} style={{ flex: 1, display: 'grid', justifyItems: 'center', gap: 2 }} title={d.day + ' · ' + humanDuration(d.seconds, lang)}>
                    <div style={{ width: '100%', height: Math.max(2, Math.round((d.seconds / h) * 40)), background: d.seconds ? 'var(--accent)' : 'rgba(255,255,255,.12)', borderRadius: 3 }} />
                    <span style={{ fontSize: 9, opacity: .6 }}>{d.label}</span>
                  </div>
                )
              })}
            </div>
            {topTasks.length > 0 && (
              <div className="small muted" style={{ marginTop: 4 }}>
                {topTasks.map((t) => t.title + ': ' + humanDuration(t.seconds, lang)).join(' · ')}
              </div>
            )}
          </div>
        )}
        {sessions.slice(0, 5).map((s) => (
          <div key={s.id} className="row small muted">
            <span className="grow" dir="ltr">{new Date(s.started_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
            <span>{s.task_id ? (tasks.find((t) => t.id === s.task_id) || {}).title || (ar ? 'مهمة' : 'task') : (ar ? 'بدون مهمة' : 'no task')}</span>
            <span className="mono" dir="ltr">{fmtClock(s.seconds)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
