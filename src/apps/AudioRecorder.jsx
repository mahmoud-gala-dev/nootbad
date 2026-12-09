import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, idbGet, idbSet, idbDel, nowISO } from '../db.js'
import { fmtShort } from '../fmt.js'
import { buildStream, createRecorder, drawWave, formatTime, formatBytes } from '../recorder.js'
import { MicIcon, StopIcon, PlayIcon, DownloadIcon, TrashIcon, ClockIcon } from '../icons.jsx'

export default function AudioRecorder() {
  const { t, lang, pending, clearPending } = useApp()
  const [sys, setSys] = React.useState(false)
  const [recording, setRecording] = React.useState(false)
  const [elapsed, setElapsed] = React.useState(0)
  const [error, setError] = React.useState('')
  const [preview, setPreview] = React.useState(null)
  const [library, setLibrary] = React.useState([])
  const canvasRef = React.useRef(null)
  const sessionRef = React.useRef(null)
  const timerRef = React.useRef(null)
  const stopWave = React.useRef(null)

  const refresh = () => setLibrary(all("SELECT * FROM media WHERE kind = 'audio' ORDER BY id DESC"))
  React.useEffect(() => {
    if (pending && pending.appId === 'audio' && pending.item && pending.item.kind === 'audio') {
      playSaved(pending.item)
      clearPending()
    }
  }, [pending])

  React.useEffect(() => { refresh(); return () => cleanup() }, [])

  const cleanup = () => {
    clearInterval(timerRef.current)
    if (stopWave.current) { stopWave.current(); stopWave.current = null }
    if (sessionRef.current) {
      try { if (sessionRef.current.recorder.rec.state !== 'inactive') sessionRef.current.recorder.rec.stop() } catch (e) {}
      try { sessionRef.current.capture.stopAll() } catch (e) {}
      sessionRef.current = null
    }
    setRecording(false)
  }

  const start = async () => {
    setError('')
    setPreview(null)
    try {
      const capture = await buildStream({ video: false, mic: true, systemAudio: sys })
      const recorder = createRecorder(capture.stream, 'audio')
      const startedAt = Date.now()
      sessionRef.current = { capture, recorder, startedAt }
      recorder.rec.onstop = async () => {
        const blob = recorder.result()
        const duration = (Date.now() - startedAt) / 1000
        const key = 'media-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
        await idbSet('blobs', key, blob)
        const name = (lang === 'ar' ? 'تسجيل صوتي ' : 'Audio recording ') + fmtShort(Date.now())
        run('INSERT INTO media (kind, name, note, tags, mime, blob_key, size, duration, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
          ['audio', name, '', '', blob.type, key, blob.size, duration, nowISO()])
        setPreview({ url: URL.createObjectURL(blob), name, size: blob.size, duration })
        refresh()
        try { capture.stopAll() } catch (e) {}
        sessionRef.current = null
      }
      recorder.rec.start(1000)
      setRecording(true)
      setElapsed(0)
      if (canvasRef.current) {
        canvasRef.current.width = canvasRef.current.clientWidth * 2
        canvasRef.current.height = 144
        stopWave.current = drawWave(canvasRef.current, capture.analyser, true)
      }
      timerRef.current = setInterval(() => setElapsed((Date.now() - startedAt) / 1000), 250)
    } catch (e) {
      setError(t('permissionDenied'))
      cleanup()
    }
  }

  const stop = () => {
    clearInterval(timerRef.current)
    if (stopWave.current) { stopWave.current(); stopWave.current = null }
    setRecording(false)
    if (sessionRef.current) sessionRef.current.recorder.rec.stop()
  }

  const playSaved = async (item) => {
    const blob = await idbGet('blobs', item.blob_key)
    if (!blob) return
    setPreview({ url: URL.createObjectURL(blob), name: item.name, size: item.size, duration: item.duration })
  }

  const download = async (item) => {
    const blob = await idbGet('blobs', item.blob_key)
    if (!blob) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = (item.name || 'recording') + '.webm'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }

  const remove = async (item) => {
    if (!confirm(t('confirmDelete'))) return
    await idbDel('blobs', item.blob_key)
    run('DELETE FROM media WHERE id = ?', [item.id])
    refresh()
  }

  return (
    <div className="rec-wrap">
      <div className="rec-stage" style={{ alignContent: 'center', gap: 14, display: 'grid' }}>
        <div className="icon-glyph g-audio" style={{ width: 62, height: 62, margin: '0 auto' }}><MicIcon size={30} /></div>
        <div className="timer mono" style={{ textAlign: 'center' }}>{formatTime(elapsed)}</div>
        <canvas ref={canvasRef} className="wave" style={{ height: 90, width: '100%', maxWidth: 460 }} />
        {preview && !recording && (
          <audio src={preview.url} controls style={{ width: '100%', maxWidth: 460 }} />
        )}
        <div className="small muted" style={{ textAlign: 'center', maxWidth: 420, margin: '0 auto' }}>
          {recording ? t('recording') : t('audioHint')}
        </div>
        {error && <div className="err" style={{ textAlign: 'center' }}>{error}</div>}
      </div>

      <div className="rec-side">
        <div className="pad" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="switch">
            <span>{t('mic')}</span>
            <button className="toggle on" disabled />
          </div>
          <div className="switch">
            <span>{t('systemAudio')}</span>
            <button className={'toggle' + (sys ? ' on' : '')} onClick={() => setSys(!sys)} disabled={recording} />
          </div>
          {sys && <div className="small muted" style={{ marginBottom: 8 }}>{t('systemAudioNote')}</div>}
          {recording ? (
            <button className="btn danger" style={{ width: '100%', justifyContent: 'center' }} onClick={stop}>
              <StopIcon size={15} /> {t('stopRecording')}
            </button>
          ) : (
            <button className="btn primary" style={{ width: '100%', justifyContent: 'center' }} onClick={start}>
              <MicIcon size={15} /> {t('startRecording')}
            </button>
          )}
        </div>
        <div className="pad small muted" style={{ paddingBottom: 6 }}>{t('recordings')} ({library.length})</div>
        <div className="rec-list grow scroll">
          {library.length === 0 && <div className="empty small">{t('noRecordings')}</div>}
          {library.map((item) => (
            <div className="rec-row" key={item.id}>
              <span className="iconbtn" style={{ color: 'var(--ok)' }} onClick={() => playSaved(item)}><PlayIcon size={14} /></span>
              <span className="grow" style={{ minWidth: 0 }}>
                <div className="nm">{item.name}</div>
                <div className="small muted mono">{formatTime(item.duration)} · {formatBytes(item.size)}</div>
              </span>
              <button className="iconbtn" title={t('download')} onClick={() => download(item)}><DownloadIcon size={14} /></button>
              <button className="iconbtn" title={t('delete')} onClick={() => remove(item)}><TrashIcon size={14} /></button>
            </div>
          ))}
        </div>
        <div className="pad small muted" style={{ borderTop: '1px solid var(--border)', display: 'flex', gap: 6, alignItems: 'center' }}>
          <ClockIcon size={13} /> Opus · {formatBytes(library.reduce((a, b) => a + (b.size || 0), 0))}
        </div>
      </div>
    </div>
  )
}
