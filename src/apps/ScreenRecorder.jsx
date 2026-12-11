import React from 'react'
import { useApp } from '../ctx.jsx'
import { CopyIcon, SparkIcon } from '../icons.jsx'
import { askAI, providerSummary } from '../ai.js'
import { all, run, idbGet, idbSet, idbDel, nowISO } from '../db.js'
import { fmtShort } from '../fmt.js'
import { buildStream, createRecorder, formatTime, formatBytes } from '../recorder.js'
import { ScreenIcon, StopIcon, PlayIcon, DownloadIcon, TrashIcon, FilmIcon, ClockIcon } from '../icons.jsx'

export default function ScreenRecorder() {
  const { t, lang, pending, clearPending } = useApp()
  const [mic, setMic] = React.useState(true)
  const [sys, setSys] = React.useState(true)
  const [recording, setRecording] = React.useState(false)
  const [elapsed, setElapsed] = React.useState(0)
  const [error, setError] = React.useState('')
  const [sumBusy, setSumBusy] = React.useState(null)
  const [sumMsg, setSumMsg] = React.useState('')
  const [transcribe, setTranscribe] = React.useState(false)
  const [liveText, setLiveText] = React.useState('')
  const transcriptRef = React.useRef('')
  const recognitionRef = React.useRef(null)
  const canTranscribe = !!(window.SpeechRecognition || window.webkitSpeechRecognition)
  const [preview, setPreview] = React.useState(null)
  const [library, setLibrary] = React.useState([])
  const videoRef = React.useRef(null)
  const sessionRef = React.useRef(null)
  const timerRef = React.useRef(null)

  const refresh = () => setLibrary(all("SELECT * FROM media WHERE kind = 'screen' ORDER BY id DESC"))

  React.useEffect(() => {
    if (pending && pending.appId === 'screen' && pending.item && pending.item.kind === 'screen') {
      playSaved(pending.item)
      clearPending()
    }
  }, [pending])

  React.useEffect(() => { refresh(); return () => stopEverything() }, [])

  const stopEverything = () => {
    clearInterval(timerRef.current)
    if (sessionRef.current) {
      try { if (sessionRef.current.recorder.rec.state !== 'inactive') sessionRef.current.recorder.rec.stop() } catch (e) {}
      try { sessionRef.current.capture.stopAll() } catch (e) {}
    }
    setRecording(false)
  }

  const start = async () => {
    setError('')
    setPreview(null)
    try {
      const capture = await buildStream({ video: true, mic, systemAudio: sys })
      const recorder = createRecorder(capture.stream, 'screen')
      const startedAt = Date.now()
      sessionRef.current = { capture, recorder, startedAt }
      if (videoRef.current) {
        videoRef.current.srcObject = capture.stream
        videoRef.current.muted = true
        videoRef.current.play().catch(() => {})
      }
      recorder.rec.onstop = async () => {
        const blob = recorder.result()
        const duration = (Date.now() - startedAt) / 1000
        const key = 'media-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
        await idbSet('blobs', key, blob)
        const name = (lang === 'ar' ? 'تسجيل شاشة ' : 'Screen recording ') + fmtShort(Date.now())
        run('INSERT INTO media (kind, name, note, tags, mime, blob_key, size, duration, transcript, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
          ['screen', name, '', '', blob.type, key, blob.size, duration, transcriptRef.current, nowISO()])
        const url = URL.createObjectURL(blob)
        setPreview({ url, name, size: blob.size, duration })
        refresh()
        try { capture.stopAll() } catch (e) {}
        sessionRef.current = null
      }
      recorder.rec.start(1000)
      transcriptRef.current = ''
      setLiveText('')
      if (transcribe && canTranscribe) {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition
        const recog = new SR()
        recog.lang = lang === 'ar' ? 'ar-EG' : 'en-US'
        recog.continuous = true
        recog.interimResults = true
        recog.onresult = (ev) => {
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            if (ev.results[i].isFinal) {
              const piece = (ev.results[i][0].transcript || '').trim()
              if (piece) {
                transcriptRef.current = (transcriptRef.current + ' ' + piece).trim()
                setLiveText(transcriptRef.current)
              }
            }
          }
        }
        recog.onerror = () => {}
        try { recog.start(); recognitionRef.current = recog } catch (e) {}
      }
      setRecording(true)
      setElapsed(0)
      timerRef.current = setInterval(() => setElapsed((Date.now() - startedAt) / 1000), 250)
    } catch (e) {
      setError(t('permissionDenied'))
      try { if (sessionRef.current) sessionRef.current.capture.stopAll() } catch (err) {}
      sessionRef.current = null
      setRecording(false)
    }
  }

  const stop = () => {
    if (recognitionRef.current) { try { recognitionRef.current.stop() } catch (e) {} recognitionRef.current = null }
    clearInterval(timerRef.current)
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

  const summarize = async (item) => {
    if (!item.transcript) { setSumMsg(lang === 'ar' ? 'مفيش نص للتلخيص' : 'no transcript'); return }
    if (!providerSummary()) { setSumMsg(lang === 'ar' ? 'ظبّط مزوّد في "مفاتيح الذكاء" الأول' : 'configure a provider in AI Console first'); return }
    setSumBusy(item.id)
    setSumMsg('')
    const out = await askAI('لخص النص ده في 5 نقاط قصيرة بالعربي:\n\n' + item.transcript.slice(0, 8000), { maxTokens: 400 })
    setSumBusy(null)
    if (out.ok) {
      run('UPDATE media SET summary = ? WHERE id = ?', [out.text, item.id])
      refresh()
      setSumMsg((lang === 'ar' ? 'اتلخص بواسطة ' : 'summarised by ') + out.provider + ' · ' + out.ms + 'ms')
    } else {
      setSumMsg((lang === 'ar' ? 'التلخيص فشل: ' : 'summary failed: ') + (out.error || '') + (lang === 'ar' ? ' — النص الأصلي موجود زي ما هو' : ' — transcript kept'))
    }
  }

  const remove = async (item) => {
    if (!confirm(t('confirmDelete'))) return
    await idbDel('blobs', item.blob_key)
    run('DELETE FROM media WHERE id = ?', [item.id])
    refresh()
  }

  return (
    <div className="rec-wrap">
      <div className="rec-stage">
        {recording && (
          <div className="rec-badge"><span className="rec-dot" /> {t('recording')} · <span className="mono">{formatTime(elapsed)}</span></div>
        )}
        {preview && !recording ? (
          <div className="rec-player">
            <video src={preview.url} controls autoPlay style={{ maxHeight: '100%' }} />
            <div className="rec-caption"><b>{preview.name}</b><span className="mono" dir="ltr">{formatTime(preview.duration)} · {formatBytes(preview.size)}</span></div>
          </div>
        ) : (
          <video ref={videoRef} playsInline style={{ display: recording ? 'block' : 'none' }} />
        )}
        {!recording && !preview && (
          <div className="rec-placeholder">
            <div className="icon-glyph g-screen" style={{ width: 56, height: 56 }}><ScreenIcon size={28} /></div>
            <div>{t('screenHint')}</div>
            <div className="small">{t('systemAudioNote')}</div>
          </div>
        )}
      </div>

      <div className="rec-side">
        <div className="pad" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="timer mono" style={{ marginBottom: 10 }}>{formatTime(elapsed)}</div>
          <div className="switch">
            <span>{t('mic')}</span>
            <button className={'toggle' + (mic ? ' on' : '')} aria-label={lang === 'ar' ? 'تسجيل الميكروفون' : 'microphone'} aria-pressed={!!mic} onClick={() => setMic(!mic)} disabled={recording} />
          </div>
          <div className="switch">
            <span>{t('systemAudio')}</span>
            <button className={'toggle' + (sys ? ' on' : '')} aria-label={lang === 'ar' ? 'صوت النظام' : 'system audio'} aria-pressed={!!sys} onClick={() => setSys(!sys)} disabled={recording} />
          </div>
          <div className="switch">
            <span>
              {lang === 'ar' ? 'تحويل الكلام لنص' : 'Live transcript'}
              {!canTranscribe && <span className="small muted"> ({lang === 'ar' ? 'غير مدعوم هنا' : 'unsupported'})</span>}
            </span>
            <button className={'toggle' + (transcribe ? ' on' : '')} aria-label={lang === 'ar' ? 'تفريغ صوتي' : 'transcribe'} aria-pressed={!!transcribe} onClick={() => setTranscribe(!transcribe)} disabled={recording || !canTranscribe} />
          </div>
          {transcribe && canTranscribe && (
            <div className="small muted" style={{ marginBottom: 8, maxHeight: 64, overflow: 'auto', lineHeight: 1.6 }}>
              {liveText || (lang === 'ar' ? 'بيسمع ويحوّل…' : 'listening…')}
            </div>
          )}
          {error && <div className="err" style={{ marginBottom: 8 }}>{error}</div>}
          {recording ? (
            <button className="btn danger" style={{ width: '100%', justifyContent: 'center' }} onClick={stop}>
              <StopIcon size={15} /> {t('stopRecording')}
            </button>
          ) : (
            <button className="btn primary" style={{ width: '100%', justifyContent: 'center' }} onClick={start}>
              <ScreenIcon size={15} /> {t('startRecording')}
            </button>
          )}
        </div>
        <div className="pad small muted" style={{ display: 'flex', alignItems: 'center', gap: 6, paddingBottom: 6 }}>
          <FilmIcon size={14} /> {t('recordings')} ({library.length})
        </div>
        {sumMsg && <div className="small" style={{ padding: '0 14px 6px', color: 'var(--accent)' }}>{sumMsg}</div>}
        <div className="rec-list grow scroll">
          {library.length === 0 && <div className="empty small">{t('noRecordings')}</div>}
          {library.map((item) => (
            <div className="rec-row" key={item.id}>
              <span className="iconbtn" style={{ color: 'var(--accent)' }} onClick={() => playSaved(item)}><PlayIcon size={14} /></span>
              <span className="grow" style={{ minWidth: 0 }}>
                <div className="nm">{item.name}</div>
                <div className="small muted mono">{formatTime(item.duration)} · {formatBytes(item.size)}</div>
                {item.summary ? (
                  <div className="sum-line" title={item.summary}>{item.summary}</div>
                ) : item.transcript ? (
                  <div className="tr-line" title={item.transcript}>{item.transcript}</div>
                ) : null}
              </span>
              {item.transcript ? <button className="iconbtn" title={t('copy')} onClick={() => navigator.clipboard.writeText(item.summary || item.transcript)}><CopyIcon size={14} /></button> : null}
              {item.transcript ? <button className="iconbtn" title={lang === 'ar' ? 'تلخيص بالذكاء الاصطناعي' : 'Summarise with AI'} onClick={() => summarize(item)} disabled={sumBusy === item.id}>{sumBusy === item.id ? '…' : <SparkIcon size={14} />}</button> : null}
              <button className="iconbtn" title={t('download')} onClick={() => download(item)}><DownloadIcon size={14} /></button>
              <button className="iconbtn" title={t('delete')} onClick={() => remove(item)}><TrashIcon size={14} /></button>
            </div>
          ))}
        </div>
        <div className="pad small muted" style={{ borderTop: '1px solid var(--border)', display: 'flex', gap: 6, alignItems: 'center' }}>
          <ClockIcon size={13} /> WebM · {formatBytes(library.reduce((a, b) => a + (b.size || 0), 0))}
        </div>
      </div>
    </div>
  )
}
