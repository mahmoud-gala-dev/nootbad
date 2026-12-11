import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run } from '../db.js'
import { fmtShort } from '../fmt.js'
import { formatBytes } from '../recorder.js'
import { buildDailyReport } from '../dailyreport.js'
import { fmtMinutes } from '../devtools.js'
import { NotepadIcon, ImageIcon, LinkIcon, FilmIcon, MicIcon, ClockIcon, BackupIcon, RefreshIcon, CopyIcon, CheckIcon, DownloadIcon, CalcIcon } from '../icons.jsx'

const pad = (n) => String(n).padStart(2, '0')
const todayIso = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }

export default function Brief() {
  const { lang, openItem } = useApp()
  const ar = lang === 'ar'
  const [tick, setTick] = React.useState(0)
  const [copied, setCopied] = React.useState(false)
  const day = todayIso()

  // Today only: this is the report section, not a second daily summary.
  const today = React.useMemo(() => ({
    hours: all('SELECT * FROM work_hours WHERE day = ? ORDER BY start', [day]),
    notes: all('SELECT * FROM notes WHERE updated_at LIKE ? ORDER BY updated_at DESC', [day + '%']),
    media: all('SELECT * FROM media WHERE created_at LIKE ? ORDER BY id DESC', [day + '%']),
    links: all('SELECT * FROM links WHERE created_at LIKE ? ORDER BY id DESC', [day + '%']),
    sessions: all('SELECT * FROM sessions WHERE created_at LIKE ? ORDER BY id DESC', [day + '%']),
  }), [tick, day])
  const minutes = today.hours.reduce((n, h) => n + (h.minutes || 0), 0)

  const data = React.useMemo(() => {
    const now = new Date().toISOString()
    const due = all("SELECT * FROM notes WHERE reminder_done = 0 AND reminder_at != '' AND reminder_at <= ? ORDER BY reminder_at", [now])
    const upcoming = all("SELECT * FROM notes WHERE reminder_done = 0 AND reminder_at > ? ORDER BY reminder_at LIMIT 5", [now])
    const notes = all('SELECT * FROM notes ORDER BY updated_at DESC LIMIT 5').map((n) => ({ kind: 'note', app: 'notepad', id: n.id, title: n.title || (ar ? 'ملاحظة بدون عنوان' : 'Untitled'), meta: fmtShort(n.updated_at), Icon: NotepadIcon, raw: n }))
    const media = all('SELECT * FROM media ORDER BY id DESC LIMIT 5').map((m) => ({ kind: m.kind, app: m.kind === 'image' ? 'images' : m.kind === 'audio' ? 'audio' : 'screen', id: m.id, title: m.name || (m.kind === 'image' ? 'صورة' : 'تسجيل'), meta: formatBytes(m.size), Icon: m.kind === 'image' ? ImageIcon : m.kind === 'audio' ? MicIcon : FilmIcon, raw: m }))
    const links = all('SELECT * FROM links ORDER BY id DESC LIMIT 5').map((l) => ({ kind: 'link', app: 'links', id: l.id, title: l.title || l.url, meta: l.platform, Icon: LinkIcon, raw: l }))
    const latest = [...notes, ...media, ...links].slice(0, 8)
    const cutoff = new Date(Date.now() - 14 * 864e5).toISOString()
    const stale = all('SELECT * FROM notes WHERE updated_at < ? ORDER BY updated_at LIMIT 5', [cutoff])
    return { due, upcoming, latest, stale }
  }, [tick, ar])

  const next = data.upcoming.map((n) => (n.title || (ar ? 'ملاحظة' : 'note')) + ' · ' + new Date(n.reminder_at).toLocaleString(ar ? 'ar-EG' : 'en-GB'))
  const report = buildDailyReport({ day, ...today, next, lang })

  const copyReport = async () => {
    try { await navigator.clipboard.writeText(report); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch (e) {}
  }
  const downloadReport = () => {
    try {
      const url = URL.createObjectURL(new Blob([report], { type: 'text/markdown;charset=utf-8' }))
      const a = document.createElement('a')
      a.href = url; a.download = 'report-' + day + '.md'; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
    } catch (e) {}
  }

  const Row = ({ it }) => (
    <button className="result-row" onClick={() => openItem(it.app, it.raw)}>
      <span className="iconbtn" style={{ border: 0 }}><it.Icon size={14} /></span>
      <span className="grow" style={{ minWidth: 0 }}><div className="res-title">{it.title}</div></span>
      <span className="small muted">{it.meta}</span>
    </button>
  )

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
      <div className="row">
        <b className="grow">{ar ? 'موجز اليوم' : 'Daily brief'}</b>
        <button className="iconbtn" title={ar ? 'تحديث' : 'refresh'} onClick={() => setTick(tick + 1)}><RefreshIcon size={14} /></button>
      </div>

      <section className="brief-sec">
        <h4><CalcIcon size={13} /> {ar ? 'تقرير اليوم' : "Today's report"}</h4>
        <div className="small muted" style={{ lineHeight: 1.9, marginBottom: 6 }}>
          {ar
            ? `ساعات: ${minutes ? fmtMinutes(minutes) : 'مفيش'} · ملاحظات: ${today.notes.length} · ملفات: ${today.media.length} · روابط: ${today.links.length} · جلسات: ${today.sessions.length}`
            : `hours: ${minutes ? fmtMinutes(minutes) : 'none'} · notes: ${today.notes.length} · files: ${today.media.length} · links: ${today.links.length} · sessions: ${today.sessions.length}`}
        </div>
        {today.hours.length > 0 && today.hours.map((h) => (
          <div key={h.id} className="small" style={{ display: 'flex', gap: 8, padding: '2px 0' }}>
            <span dir="ltr" className="mono" style={{ opacity: .8 }}>{h.start}–{h.finish}</span>
            <span className="grow">{h.task || (ar ? 'مهمة' : 'task')}</span>
            <span className="muted">{fmtMinutes(h.minutes)}</span>
          </div>
        ))}
        <textarea className="textarea mono" rows={6} readOnly value={report} aria-label={ar ? 'تقرير اليوم' : 'daily report'} style={{ fontSize: 12, marginTop: 8 }} />
        <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
          <button className="btn primary sm" onClick={copyReport}>{copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {ar ? 'انسخ التقرير' : 'copy report'}</button>
          <button className="btn sm" onClick={downloadReport}><DownloadIcon size={12} /> .md</button>
          <button className="btn sm ghost" onClick={() => openItem('hours', null)}>{ar ? 'افتح الساعات' : 'open hours'}</button>
        </div>
      </section>

      <section className="brief-sec">
        <h4><ClockIcon size={13} /> {ar ? 'تذكيرات مستحقة' : 'Due reminders'} ({data.due.length})</h4>
        {data.due.length === 0 && <div className="small muted">{ar ? 'مفيش تذكيرات مستحقة.' : 'Nothing due.'}</div>}
        {data.due.map((n) => (
          <div className="result-row" key={n.id}>
            <span className="iconbtn" style={{ border: 0 }}><NotepadIcon size={14} /></span>
            <span className="grow" style={{ minWidth: 0 }} onClick={() => openItem('notepad', { kind: 'note', id: n.id })}>
              <div className="res-title">{n.title || (ar ? 'ملاحظة' : 'Note')}</div>
            </span>
            <button className="btn sm" onClick={() => { run('UPDATE notes SET reminder_done = 1 WHERE id = ?', [n.id]); setTick(tick + 1) }}>{ar ? 'تم' : 'Done'}</button>
          </div>
        ))}
      </section>

      <section className="brief-sec">
        <h4><BackupIcon size={13} /> {ar ? 'أحدث اللي حفظته' : 'Latest saved'} ({data.latest.length})</h4>
        {data.latest.length === 0 && <div className="small muted">{ar ? 'لسه مفيش حاجة.' : 'Nothing yet.'}</div>}
        {data.latest.map((it) => <Row key={it.kind + it.id} it={it} />)}
      </section>

      <section className="brief-sec">
        <h4><NotepadIcon size={13} /> {ar ? 'ملاحظات مفتوحة من زمان' : 'Untouched notes'} ({data.stale.length})</h4>
        {data.stale.length === 0 && <div className="small muted">{ar ? 'مفيش ملاحظات قديمة.' : 'None.'}</div>}
        {data.stale.map((n) => (
          <button className="result-row" key={n.id} onClick={() => openItem('notepad', { kind: 'note', id: n.id })}>
            <span className="iconbtn" style={{ border: 0 }}><NotepadIcon size={14} /></span>
            <span className="grow" style={{ minWidth: 0 }}><div className="res-title">{n.title || (ar ? 'ملاحظة' : 'Note')}</div></span>
            <span className="small muted">{fmtShort(n.updated_at)}</span>
          </button>
        ))}
      </section>

      {data.upcoming.length > 0 && (
        <section className="brief-sec">
          <h4><ClockIcon size={13} /> {ar ? 'جاي' : 'Upcoming'}</h4>
          {data.upcoming.map((n) => (
            <div className="small muted" key={n.id}>{n.title || '—'} · <span dir="ltr">{new Date(n.reminder_at).toLocaleString(ar ? 'ar-EG' : 'en-GB')}</span></div>
          ))}
        </section>
      )}
    </div>
  )
}
