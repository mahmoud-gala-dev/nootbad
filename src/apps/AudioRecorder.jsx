import React from 'react'
import { useApp } from '../ctx.jsx'
import { CopyIcon, SparkIcon } from '../icons.jsx'
import { askAI, providerSummary, transcribeAudio } from '../ai.js'
import { all, one, run, idbGet, idbSet, idbDel, nowISO } from '../db.js'
import { fmtShort } from '../fmt.js'
import { buildStream, createRecorder, drawWave, formatTime, formatBytes } from '../recorder.js'
import { MicIcon, StopIcon, PlayIcon, DownloadIcon, TrashIcon, ClockIcon } from '../icons.jsx'

export default function AudioRecorder() {
  const { t, lang, pending, clearPending } = useApp()
  const [sys, setSys] = React.useState(false)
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
  const [trBusy, setTrBusy] = React.useState(false)
  const [trMsg, setTrMsg] = React.useState('')
  const [copiedTr, setCopiedTr] = React.useState(false)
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
        run('INSERT INTO media (kind, name, note, tags, mime, blob_key, size, duration, transcript, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
          ['audio', name, '', '', blob.type, key, blob.size, duration, transcriptRef.current, nowISO()])
        const savedRow = one('SELECT * FROM media ORDER BY id DESC LIMIT 1')
        setPreview({ ...(savedRow || {}), url: URL.createObjectURL(blob), name, size: blob.size, duration, transcript: transcriptRef.current })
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
    if (recognitionRef.current) { try { recognitionRef.current.stop() } catch (e) {} recognitionRef.current = null }
    clearInterval(timerRef.current)
    if (stopWave.current) { stopWave.current(); stopWave.current = null }
    setRecording(false)
    if (sessionRef.current) sessionRef.current.recorder.rec.stop()
  }

  const playSaved = async (item) => {
    const blob = await idbGet('blobs', item.blob_key)
    if (!blob) return
    setTrMsg('')
    setPreview({ ...item, url: URL.createObjectURL(blob) })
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

  // The words of a recording, in one place: read, fix, copy, or ask a provider
  // to turn the audio into text if it was recorded without the live transcript.
  const copyTranscript = async () => {
    if (!preview) return
    const text = String(preview.transcript || preview.summary || '').trim()
    if (!text) return
    try { await navigator.clipboard.writeText(text); setCopiedTr(true); setTimeout(() => setCopiedTr(false), 1500) } catch (e) {}
  }

  const saveTranscript = (text) => {
    if (!preview || preview.id == null) return
    setPreview({ ...preview, transcript: text })
    run('UPDATE media SET transcript = ? WHERE id = ?', [text, preview.id])
    refresh()
  }

  const transcribeSaved = async () => {
    if (!preview || !preview.blob_key) return
    setTrBusy(true)
    setTrMsg('')
    try {
      const blob = await idbGet('blobs', preview.blob_key)
      if (!blob) { setTrMsg(lang === 'ar' ? 'الملف الصوتي مش موجود' : 'audio file missing'); return }
      const out = await transcribeAudio(blob, { lang })
      if (out.ok) {
        saveTranscript(out.text)
        setTrMsg((lang === 'ar' ? 'اتحول بواسطة ' : 'transcribed by ') + out.provider)
      } else {
        setTrMsg((lang === 'ar' ? 'التحويل فشل: ' : 'failed: ') + (out.error || '') + (lang === 'ar' ? ' — سجّل تاني و"تحويل الكلام لنص" شغال' : ''))
      }
    } finally {
      setTrBusy(false)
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
      <div className="rec-stage" style={{ alignContent: 'center', gap: 14, display: 'grid' }}>
        <div className="icon-glyph g-audio" style={{ width: 62, height: 62, margin: '0 auto' }}><MicIcon size={30} /></div>
        <div className="timer mono" style={{ textAlign: 'center' }}>{formatTime(elapsed)}</div>
        <canvas ref={canvasRef} className="wave" style={{ height: 90, width: '100%', maxWidth: 460 }} />
        {preview && !recording && (
          <audio src={preview.url} controls style={{ width: '100%', maxWidth: 460 }} data-test="audio-preview" />
        )}
        {preview && !recording && (
          <div className="card" data-test="transcript-panel" style={{ width: '100%', maxWidth: 460, display: 'grid', gap: 6, textAlign: 'start' }}>
            <div className="row" style={{ gap: 6 }}>
              <b className="grow small">{lang === 'ar' ? 'الكتابة' : 'Transcript'}</b>
              <button className="btn sm" data-test="copy-transcript" onClick={copyTranscript} disabled={!String(preview.transcript || '').trim()}>
                <CopyIcon size={12} /> {copiedTr ? (lang === 'ar' ? 'اتنسخت' : 'copied') : (lang === 'ar' ? 'انسخ الكتابة' : 'copy text')}
              </button>
              <button className="btn sm" data-test="download-audio" onClick={() => download(preview)}>
                <DownloadIcon size={12} /> {lang === 'ar' ? 'استخرج الصوت' : 'get audio'}
              </button>
            </div>
            <textarea className="textarea" data-test="transcript-text" rows={4} dir="auto"
              placeholder={lang === 'ar' ? 'لسه مفيش كتابة — حوّل الصوت لكتابة أو اكتب هنا' : 'no transcript yet'}
              value={preview.transcript || ''} onChange={(e) => saveTranscript(e.target.value)} />
            <div className="row" style={{ gap: 6 }}>
              <button className="btn sm" data-test="transcribe-btn" onClick={transcribeSaved} disabled={trBusy}>
                <SparkIcon size={12} /> {trBusy ? (lang === 'ar' ? 'بيحوّل…' : 'working…') : (lang === 'ar' ? 'حوّل الصوت لكتابة' : 'turn audio into text')}
              </button>
              {String(preview.transcript || '').trim() && (
                <button className="btn sm ghost" onClick={() => saveTranscript('')}>{lang === 'ar' ? 'امسح الكتابة' : 'clear text'}</button>
              )}
              <span className="grow" />
              {trMsg && <span className="small muted">{trMsg}</span>}
            </div>
          </div>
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
            <button className="toggle on" aria-label={lang === 'ar' ? 'الميكروفون شغال' : 'microphone'} aria-pressed={true} disabled />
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
        {sumMsg && <div className="small" style={{ padding: '0 14px 6px', color: 'var(--accent)' }}>{sumMsg}</div>}
        <div className="rec-list grow scroll">
          {library.length === 0 && <div className="empty small">{t('noRecordings')}</div>}
          {library.map((item) => (
            <div className="rec-row" key={item.id}>
              <span className="iconbtn" style={{ color: 'var(--ok)' }} onClick={() => playSaved(item)}><PlayIcon size={14} /></span>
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
          <ClockIcon size={13} /> Opus · {formatBytes(library.reduce((a, b) => a + (b.size || 0), 0))}
        </div>
      </div>
    </div>
  )
}
