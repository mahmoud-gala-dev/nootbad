import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, one, nowISO, persistNow } from '../db.js'
import { askAI } from '../ai.js'
import { engineStates, transcribeFile, DEFAULT_ENGINE } from '../asr.js'
import { buildStream, createRecorder, drawWave, formatTime } from '../recorder.js'
import {
  diffWords, diffSummary, toSrt, toVtt, exportName, clock, cleanName, stripFences, spokenWord,
  replaceWords, isAudioFile, correctionPrompt,
} from '../speech.js'
import {
  MicIcon, StopIcon, CopyIcon, CheckIcon, SparkIcon, DownloadIcon, TrashIcon, ClockIcon,
  SearchIcon, VoiceTextIcon, RefreshIcon, PlusIcon,
} from '../icons.jsx'

const ENGINE_KEY = 'nootbad.voice.engine'
const LANG_KEY = 'nootbad.voice.lang'
const PASTE_KEY = 'nootbad.voice.paste'

const readStore = (key, fallback) => {
  try { return localStorage.getItem(key) || fallback } catch (e) { return fallback }
}
const writeStore = (key, value) => { try { localStorage.setItem(key, value) } catch (e) {} }

async function copyToClipboard(text) {
  const value = String(text || '')
  if (!value) return false
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch (e) {
    try {
      const el = document.createElement('textarea')
      el.value = value
      el.setAttribute('readonly', '')
      el.style.position = 'fixed'
      el.style.opacity = '0'
      document.body.appendChild(el)
      el.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(el)
      return ok
    } catch (err) {
      return false
    }
  }
}

function download(text, filename) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export default function VoiceText() {
  const { lang, pending, clearPending, openItem } = useApp()
  const ar = lang === 'ar'

  const [engineId, setEngineId] = React.useState(() => readStore(ENGINE_KEY, DEFAULT_ENGINE))
  const [langMode, setLangMode] = React.useState(() => readStore(LANG_KEY, 'auto'))
  const [engines, setEngines] = React.useState([])
  const [stage, setStage] = React.useState('idle') // idle | recording | working
  const [progress, setProgress] = React.useState({ percent: 0, label: '' })
  const [elapsed, setElapsed] = React.useState(0)
  const [text, setText] = React.useState('')
  const [segments, setSegments] = React.useState([])
  const [meta, setMeta] = React.useState(null) // {engineLabel, model, language, duration, chunks}
  const [currentId, setCurrentId] = React.useState(null)
  const [title, setTitle] = React.useState('')
  const [copied, setCopied] = React.useState(false)
  const [autoCopied, setAutoCopied] = React.useState(false)
  const [note, setNote] = React.useState('')
  const [error, setError] = React.useState('')
  const [fixBusy, setFixBusy] = React.useState(false)
  const [fix, setFix] = React.useState(null) // {text, ops, summary}
  const [voice, setVoice] = React.useState(null) // {mode, selection, wrong, busy}
  const [voiceNote, setVoiceNote] = React.useState('')
  const [pasteBack, setPasteBack] = React.useState(() => readStore(PASTE_KEY, '') === '1')
  const [library, setLibrary] = React.useState([])
  const [query, setQuery] = React.useState('')

  const textRef = React.useRef(null)
  const fixRef = React.useRef(null)
  const canvasRef = React.useRef(null)
  const fileRef = React.useRef(null)
  const sessionRef = React.useRef(null)
  const clipRef = React.useRef(null)
  const timerRef = React.useRef(null)
  const stopWave = React.useRef(null)
  const saveTimer = React.useRef(null)
  const dragRef = React.useRef(0)
  const desktop = typeof window !== 'undefined' ? window.nootbadDesktop : null

  const refreshEngines = React.useCallback(() => {
    try { setEngines(engineStates()) } catch (e) { setEngines([]) }
  }, [])

  const refreshLibrary = React.useCallback(() => {
    try { setLibrary(all('SELECT * FROM transcripts ORDER BY id DESC LIMIT 400')) } catch (e) { setLibrary([]) }
  }, [])

  React.useEffect(() => {
    refreshEngines()
    refreshLibrary()
    return () => {
      clearInterval(timerRef.current)
      clearTimeout(saveTimer.current)
      if (stopWave.current) stopWave.current()
      if (sessionRef.current) {
        try { if (sessionRef.current.recorder.rec.state !== 'inactive') sessionRef.current.recorder.rec.stop() } catch (e) {}
        try { sessionRef.current.capture.stopAll() } catch (e) {}
      }
    }
  }, [refreshEngines, refreshLibrary])

  React.useEffect(() => { writeStore(ENGINE_KEY, engineId) }, [engineId])
  React.useEffect(() => { writeStore(LANG_KEY, langMode) }, [langMode])
  React.useEffect(() => { writeStore(PASTE_KEY, pasteBack ? '1' : '0') }, [pasteBack])

  const current = engines.find((e) => e.id === engineId) || engines[0] || null
  const readyEngines = engines.filter((e) => e.ready)

  // ---------------------------------------------------------------- recording

  const stopRecording = React.useCallback(() => {
    clearInterval(timerRef.current)
    if (stopWave.current) { stopWave.current(); stopWave.current = null }
    if (sessionRef.current) {
      try { sessionRef.current.recorder.rec.stop() } catch (e) {}
    }
  }, [])

  const startRecording = React.useCallback(async () => {
    if (stage !== 'idle') return
    setError('')
    setNote('')
    setFix(null)
    if (!readyEngines.length) {
      setError(ar ? 'مفيش مفتاح لمحرك تحويل — افتح "مفاتيح الذكاء" وحط مفتاح Groq أو Gemini' : 'no transcription key yet — open AI Console and add a Groq or Gemini key')
      return
    }
    try {
      const capture = await buildStream({ mic: true })
      const recorder = createRecorder(capture.stream, 'audio')
      const startedAt = Date.now()
      sessionRef.current = { capture, recorder, startedAt }
      recorder.rec.onstop = async () => {
        const blob = recorder.result()
        const seconds = (Date.now() - startedAt) / 1000
        try { capture.stopAll() } catch (e) {}
        sessionRef.current = null
        if (blob.size < 1200 || seconds < 0.6) {
          setStage('idle')
          setNote(ar ? 'التسجيل قصير جدًا — دوس تاني واتكلم' : 'that was too short — press again and speak')
          return
        }
        await transcribe(blob, { name: 'mic-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.webm', duration: seconds })
      }
      recorder.rec.start(500)
      setStage('recording')
      setElapsed(0)
      setProgress({ percent: 0, label: '' })
      if (canvasRef.current) {
        canvasRef.current.width = canvasRef.current.clientWidth * 2
        canvasRef.current.height = 150
        stopWave.current = drawWave(canvasRef.current, capture.analyser, true)
      }
      timerRef.current = setInterval(() => {
        const secs = (Date.now() - startedAt) / 1000
        setElapsed(secs)
        if (secs > 900) stopRecording()
      }, 250)
    } catch (e) {
      setError(ar ? 'المتصفح رفض إذن الميكروفون — وافق على الطلب اللي ظهر فوق' : 'the browser refused the microphone — accept the prompt')
      setStage('idle')
    }
  }, [ar, readyEngines.length, stage])

  // ---------------------------------------------------------------- transcription

  const transcribe = async (blob, { name = 'audio', duration = 0 } = {}) => {
    setStage('working')
    setError('')
    setNote('')
    setProgress({ percent: 1, label: ar ? 'بيبدأ…' : 'starting…' })
    try {
      const out = await transcribeFile(blob, {
        engineId,
        language: langMode,
        duration,
        onProgress: (p) => {
          const label = p.stage === 'decode'
            ? (ar ? 'بيفك الصوت…' : 'reading the audio…')
            : p.stage === 'chunk'
              ? (ar ? 'جزء ' + p.index + ' من ' + p.total + ' · ' + p.engine : 'part ' + p.index + ' of ' + p.total)
              : p.stage === 'upload'
                ? (ar ? 'بيرفع للمحرك…' : 'sending to the engine…')
                : (ar ? 'بيخلص…' : 'finishing…')
          setProgress({ percent: p.percent || 0, label })
        },
      })
      if (!out.ok) {
        const detail = out.message ? ' — ' + out.message : ''
        setError((ar ? 'التحويل فشل' : 'transcription failed') + detail)
        setProgress({ percent: 0, label: '' })
        setStage('idle')
        return
      }
      const clean = stripFences(out.text)
      const when = new Date()
      const itemTitle = cleanName(name) || (ar ? 'تسجيل ' : 'recording ') + when.toLocaleString(ar ? 'ar-EG' : 'en-GB')
      setText(clean)
      setSegments(out.segments || [])
      setTitle(itemTitle)
      setMeta({
        engineLabel: out.engineLabel || (current && current.label) || '',
        model: out.model || '',
        language: out.language || '',
        duration: out.duration || duration || 0,
        chunks: out.chunks || 1,
        fallback: !!out.fallback,
      })
      const id = saveNew(itemTitle, clean, out)
      setCurrentId(id)
      // a transcript must survive the window closing right after it appears
      try { await persistNow() } catch (e) {}
      setProgress({ percent: 100, label: '' })
      setStage('idle')
      const copiedOk = await copyToClipboard(clean)
      setAutoCopied(copiedOk)
      if (!copiedOk) setNote(ar ? 'النص جاهز — دوس "نسخ"' : 'the text is ready — press copy')
      if (copiedOk) setTimeout(() => setAutoCopied(false), 6000)
      refreshEngines()
      // desktop: hand the words back to the window he came from
      if (pasteBack && desktop && desktop.paste) {
        try { await desktop.paste(clean) } catch (e) {}
      }
    } catch (e) {
      setError((ar ? 'التحويل فشل: ' : 'transcription failed: ') + String((e && e.message) || e))
      setProgress({ percent: 0, label: '' })
      setStage('idle')
    }
  }

  const saveNew = (itemTitle, value, out) => {
    try {
      run('INSERT INTO transcripts (title, text, original, language, duration, engine, model, source, segments, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [
        itemTitle,
        value,
        value,
        (out && out.language) || '',
        Number((out && out.duration) || 0),
        (out && (out.engineLabel || out.engine)) || '',
        (out && out.model) || '',
        '',
        JSON.stringify((out && out.segments) || []),
        nowISO(),
        nowISO(),
      ])
      const row = one('SELECT id FROM transcripts ORDER BY id DESC LIMIT 1')
      refreshLibrary()
      return row ? row.id : null
    } catch (e) {
      return null
    }
  }

  const scheduleSave = (value) => {
    if (!currentId) return
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      try { run('UPDATE transcripts SET text = ?, updated_at = ? WHERE id = ?', [value, nowISO(), currentId]) } catch (e) {}
      refreshLibrary()
    }, 400)
  }

  const changeText = (value) => {
    setText(value)
    setFix(null)
    setAutoCopied(false)
    scheduleSave(value)
  }

  // ---------------------------------------------------------------- files

  const takeFiles = async (files) => {
    const list = Array.from(files || [])
    const file = list.find((f) => isAudioFile(f))
    if (!file) {
      setError(ar ? 'الملف ده مش صوت — المسموح: mp3, wav, m4a, ogg, webm, mp4, flac' : 'not an audio file — mp3, wav, m4a, ogg, webm, mp4, flac')
      return
    }
    setError('')
    setFix(null)
    if (!readyEngines.length) {
      setError(ar ? 'مفيش مفتاح لمحرك تحويل — افتح "مفاتيح الذكاء" الأول' : 'no transcription key yet — open AI Console first')
      return
    }
    const duration = await readDuration(file)
    await transcribe(file, { name: file.name, duration })
  }

  const readDuration = (file) => new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file)
      const audio = document.createElement('audio')
      const done = (value) => { URL.revokeObjectURL(url); resolve(value) }
      audio.preload = 'metadata'
      audio.onloadedmetadata = () => done(Number(audio.duration) || 0)
      audio.onerror = () => done(0)
      setTimeout(() => done(Number(audio.duration) || 0), 4000)
      audio.src = url
    } catch (e) {
      resolve(0)
    }
  })

  const onDrop = (e) => {
    e.preventDefault()
    dragRef.current = 0
    if (stage !== 'idle') return
    takeFiles(e.dataTransfer && e.dataTransfer.files)
  }

  // ---------------------------------------------------------------- copy / export

  const copy = async () => {
    const ok = await copyToClipboard(text)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } else {
      setError(ar ? 'المتصفح منع النسخ — علّم على النص وانسخه بـ Ctrl+C' : 'the browser blocked the copy — select the text and press Ctrl+C')
    }
  }

  const exportAs = (kind) => {
    if (!text.trim()) return
    const base = title || (ar ? 'تفريغ' : 'transcript')
    if (kind === 'txt') download(text, exportName(base, 'txt'))
    else if (kind === 'srt') download(toSrt(segments), exportName(base, 'srt'))
    else download(toVtt(segments), exportName(base, 'vtt'))
  }

  // ---------------------------------------------------------------- correction

  const correct = async () => {
    if (!text.trim() || fixBusy) return
    setFixBusy(true)
    setError('')
    setNote('')
    try {
      const out = await askAI(correctionPrompt(text, langMode === 'auto' ? (meta && meta.language) || 'ar' : langMode), {
        maxTokens: Math.max(600, Math.min(8000, Math.round(text.length / 1.5))),
      })
      if (!out.ok) {
        setError((ar ? 'التصحيح فشل: ' : 'correction failed: ') + (out.error || '') + (ar ? ' — النص زي ما هو' : ' — text unchanged'))
        return
      }
      const corrected = stripFences(out.text)
      if (!corrected || corrected === text) {
        setNote(ar ? 'مفيش حاجة محتاجة تصحيح' : 'nothing needed fixing')
        return
      }
      const ops = diffWords(text, corrected)
      setFix({ text: corrected, ops, summary: diffSummary(ops), provider: out.provider })
    } catch (e) {
      setError((ar ? 'التصحيح فشل: ' : 'correction failed: ') + String((e && e.message) || e))
    } finally {
      setFixBusy(false)
    }
  }

  const acceptFix = () => {
    if (!fix) return
    const value = fix.text
    setText(value)
    setFix(null)
    if (currentId) {
      try { run('UPDATE transcripts SET text = ?, updated_at = ? WHERE id = ?', [value, nowISO(), currentId]) } catch (e) {}
      refreshLibrary()
    }
    copyToClipboard(value).then((ok) => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1600) } })
    setNote(ar ? 'اتقبل التصحيح واتنسخ النص' : 'correction accepted and copied')
  }

  const undoTyping = () => setFix(null)

  React.useEffect(() => {
    if (fix && fixRef.current) {
      try { fixRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) } catch (e) {}
    }
  }, [fix])

  // ---------------------------------------------------------------- voice fix

  const recordClip = () => new Promise(async (resolve) => {
    try {
      const capture = await buildStream({ mic: true })
      const recorder = createRecorder(capture.stream, 'audio')
      clipRef.current = { capture, recorder }
      recorder.rec.onstop = () => {
        const blob = recorder.result()
        try { capture.stopAll() } catch (e) {}
        clipRef.current = null
        resolve(blob)
      }
      recorder.rec.start(300)
      setTimeout(() => {
        try { if (recorder.rec.state === 'recording') recorder.rec.stop() } catch (e) {}
      }, 12000)
    } catch (e) {
      clipRef.current = null
      resolve(null)
    }
  })

  const startVoiceFix = () => {
    if (!text.trim()) {
      setVoiceNote(ar ? 'مفيش نص لسه' : 'no text yet')
      return
    }
    const el = textRef.current
    const hasSelection = !!(el && el.selectionStart !== el.selectionEnd)
    const selection = hasSelection
      ? { start: el.selectionStart, end: el.selectionEnd, text: text.slice(el.selectionStart, el.selectionEnd) }
      : null
    setVoiceNote('')
    setVoice({ mode: selection ? 'say-correct' : 'say-wrong', selection, wrong: '', busy: false })
  }

  const stopClip = () => { if (clipRef.current) { try { clipRef.current.recorder.rec.stop() } catch (e) {} } }

  const speakStep = async () => {
    if (!voice || voice.busy) return
    setVoice({ ...voice, busy: true })
    setVoiceNote(ar ? 'اتكلم دلوقتي…' : 'speak now…')
    const blob = await recordClip()
    if (!blob || blob.size < 800) {
      setVoice({ ...voice, busy: false })
      setVoiceNote(ar ? 'مسعتش حاجة — دوس تاني واتكلم' : 'heard nothing — try again')
      return
    }
    const language = voice.mode === 'say-wrong' || voice.mode === 'say-correct'
      ? (langMode === 'auto' ? ((meta && meta.language) || 'ar') : langMode)
      : langMode
    const out = await transcribeFile(blob, { engineId, language, duration: 3 })
    if (!out.ok) {
      setVoice({ ...voice, busy: false })
      setVoiceNote((ar ? 'مسعتش الكلمة: ' : 'could not hear the word: ') + (out.message || ''))
      return
    }
    const said = spokenWord(out.text)
    if (!said) {
      setVoice({ ...voice, busy: false })
      setVoiceNote(ar ? 'مسعتش كلمة واضحة' : 'no clear word')
      return
    }
    if (voice.mode === 'say-wrong') {
      setVoice({ ...voice, mode: 'say-correct', wrong: said, busy: false })
      setVoiceNote((ar ? 'قلت: «' : 'heard: "') + said + (ar ? '» — دلوقتي قول الكلمة الصح' : '" — now say the right word'))
      return
    }
    // say-correct
    if (voice.selection) {
      const before = text.slice(0, voice.selection.start)
      const after = text.slice(voice.selection.end)
      const next = before + said + after
      changeText(next)
      if (currentId) {
        try { run('UPDATE transcripts SET text = ?, updated_at = ? WHERE id = ?', [next, nowISO(), currentId]) } catch (e) {}
        refreshLibrary()
      }
      setVoiceNote((ar ? 'اتبدلت «' : 'replaced "') + voice.selection.text + (ar ? '» بـ «' : '" with "') + said + '»')
      setVoice({ ...voice, busy: false })
      return
    }
    const result = replaceWords(text, voice.wrong, said)
    if (!result.count) {
      setVoice({ ...voice, busy: false })
      setVoiceNote((ar ? 'مالقيتش «' : 'could not find "') + voice.wrong + (ar ? '» في النص' : '" in the text'))
      return
    }
    changeText(result.text)
    if (currentId) {
      try { run('UPDATE transcripts SET text = ?, updated_at = ? WHERE id = ?', [result.text, nowISO(), currentId]) } catch (e) {}
      refreshLibrary()
    }
    setVoice(null)
    setVoiceNote((ar ? 'اتبدلت ' : 'replaced ') + result.count + (ar ? ' كلمة بـ «' : ' word(s) with "') + said + '»')
  }

  // ---------------------------------------------------------------- library

  const openTranscript = (item) => {
    setCurrentId(item.id)
    setTitle(item.title || '')
    setText(item.text || '')
    try { setSegments(JSON.parse(item.segments || '[]')) } catch (e) { setSegments([]) }
    setMeta({
      engineLabel: item.engine || '',
      model: item.model || '',
      language: item.language || '',
      duration: item.duration || 0,
      chunks: 1,
    })
    setFix(null)
    setNote('')
    setError('')
  }

  const removeItem = (item) => {
    if (!confirm(ar ? 'تمسح التفريغ ده؟' : 'Delete this transcript?')) return
    try { run('DELETE FROM transcripts WHERE id = ?', [item.id]) } catch (e) {}
    if (currentId === item.id) {
      setCurrentId(null)
      setText('')
      setTitle('')
      setSegments([])
      setMeta(null)
    }
    refreshLibrary()
  }

  const newSession = () => {
    setCurrentId(null)
    setText('')
    setTitle('')
    setSegments([])
    setMeta(null)
    setFix(null)
    setNote('')
    setError('')
    setVoice(null)
  }

  React.useEffect(() => {
    if (pending && pending.appId === 'voicetext' && pending.item) {
      openTranscript(pending.item)
      clearPending()
    }
  }, [pending])

  // the desktop hotkey asks for a recording straight away
  React.useEffect(() => {
    const handler = () => { startRecording() }
    window.addEventListener('nootbad:voice-record', handler)
    return () => window.removeEventListener('nootbad:voice-record', handler)
  }, [startRecording])

  React.useEffect(() => {
    try {
      const params = new URLSearchParams(location.search)
      if (params.get('rec') === '1') setTimeout(() => startRecording(), 700)
    } catch (e) {}
  }, [])

  const filtered = query.trim()
    ? library.filter((row) => ((row.title || '') + ' ' + (row.text || '')).toLowerCase().includes(query.trim().toLowerCase()))
    : library

  const recording = stage === 'recording'
  const working = stage === 'working'
  const hasText = !!text.trim()
  const languageLabel = meta && meta.language ? (meta.language === 'ar' ? 'عربي' : meta.language === 'en' ? 'English' : meta.language) : ''

  return (
    <div className="vt-wrap">
      <div className="vt-main pane">
        <div className="pad" style={{ display: 'grid', gap: 10, borderBottom: '1px solid var(--border)' }}>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className="chip" title={ar ? 'المحرك' : 'engine'}>
              <SparkIcon size={12} />
              <select className="vt-select" data-test="vt-engine" value={engineId} onChange={(e) => setEngineId(e.target.value)} disabled={recording || working}>
                {(engines.length ? engines : [{ id: DEFAULT_ENGINE, label: 'Whisper large-v3 · Groq', ready: false }]).map((e) => (
                  <option key={e.id} value={e.id}>{e.label}{e.ready ? '' : (ar ? ' — مفيش مفتاح' : ' — no key')}</option>
                ))}
              </select>
            </span>
            <span className="chip" title={ar ? 'اللغة' : 'language'}>
              <select className="vt-select" data-test="vt-language" value={langMode} onChange={(e) => setLangMode(e.target.value)} disabled={recording || working}>
                <option value="auto">{ar ? 'اللغة: تلقائي' : 'language: auto'}</option>
                <option value="ar">{ar ? 'اللغة: عربي' : 'language: Arabic'}</option>
                <option value="en">{ar ? 'اللغة: إنجليزي' : 'language: English'}</option>
              </select>
            </span>
            <span className="grow" />
            {hasText && (
              <button className="btn sm ghost" data-test="vt-new" onClick={newSession}><PlusIcon size={12} /> {ar ? 'جديد' : 'new'}</button>
            )}
          </div>

          <div className="vt-stage">
            <button
              className={'vt-mic' + (recording ? ' on' : '')}
              data-test="vt-record"
              aria-label={recording ? (ar ? 'وقف التسجيل' : 'stop recording') : (ar ? 'ابدأ التسجيل' : 'start recording')}
              aria-pressed={recording}
              onClick={() => (recording ? stopRecording() : startRecording())}
              disabled={working}
            >
              {recording ? <StopIcon size={34} /> : <MicIcon size={38} />}
            </button>
            <div className="vt-stage-side">
              <div className="timer mono" data-test="vt-timer">{formatTime(recording ? elapsed : (meta && meta.duration) || 0)}</div>
              <div className="small muted" style={{ maxWidth: 330 }}>
                {recording
                  ? (ar ? 'بيتسجل — دوس الزرار الأحمر تاني لما تخلص' : 'recording — press the red button again when you are done')
                  : working
                    ? (progress.label || (ar ? 'بيحوّل…' : 'working…'))
                    : hasText
                      ? (ar ? 'دوس المايك وسيب الكلام عليا' : 'press the mic and leave the words to me')
                      : (ar ? 'دوس المايك واتكلم — النص بيظهر لوحده وبيتنسخ' : 'press the mic and speak — the text appears and is copied for you')}
              </div>
              {recording && <canvas ref={canvasRef} className="wave" style={{ width: '100%', maxWidth: 330, height: 56 }} />}
            </div>
          </div>

          {working && (
            <div style={{ display: 'grid', gap: 5 }} data-test="vt-progress">
              <div className="vt-bar"><span style={{ width: Math.max(2, progress.percent) + '%' }} /></div>
              <div className="row" style={{ gap: 6 }}>
                <span className="small muted grow">{progress.label}</span>
                <span className="small mono muted">{progress.percent}%</span>
              </div>
            </div>
          )}

          <div
            className={'vt-drop' + (recording || working ? ' off' : '')}
            data-test="vt-drop"
            onClick={() => { if (!recording && !working) fileRef.current && fileRef.current.click() }}
            onDragOver={(e) => { e.preventDefault(); dragRef.current = 1 }}
            onDragLeave={() => { dragRef.current = 0 }}
            onDrop={onDrop}
          >
            <DownloadIcon size={16} />
            <span>{ar ? 'أو اسحب ملف صوت هنا' : 'or drop an audio file here'}</span>
            <span className="small muted" dir="ltr">mp3 · wav · m4a · ogg · webm · mp4 · flac</span>
            <input ref={fileRef} type="file" accept="audio/*,video/webm,video/mp4,.mp3,.wav,.m4a,.ogg,.opus,.webm,.flac,.aac" style={{ display: 'none' }}
              data-test="vt-file" onChange={(e) => { const files = e.target.files; takeFiles(files); e.target.value = '' }} />
          </div>

          {!readyEngines.length && (
            <div className="vt-hint" data-test="vt-no-key">
              <b>{ar ? 'محتاج مفتاح واحد بس' : 'one key is enough'}</b>
              <span>
                {ar
                  ? 'Groq مجاني وبيدي Whisper large-v3: اعمل حساب من console.groq.com/keys وانسخ المفتاح، وبعدين حطه في "مفاتيح الذكاء". أو حط مفتاح Gemini من aistudio.google.com/apikey.'
                  : 'Groq is free and serves Whisper large-v3: create a key at console.groq.com/keys, then paste it in AI Console. Or add a Gemini key from aistudio.google.com/apikey.'}
              </span>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <button className="btn sm primary" data-test="vt-open-keys" onClick={() => openItem('ai')}>
                  {ar ? 'افتح مفاتيح الذكاء' : 'open the keys screen'}
                </button>
                <a className="btn sm" href="https://console.groq.com/keys" target="_blank" rel="noreferrer">console.groq.com/keys</a>
              </div>
            </div>
          )}

          {error && <div className="err" data-test="vt-error">{error}</div>}
          {note && <div className="small" style={{ color: 'var(--accent)' }} data-test="vt-note">{note}</div>}
        </div>

        <div className="pad grow scroll" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
          {hasText && (
            <div className="card" style={{ display: 'grid', gap: 8 }} data-test="vt-result">
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {meta && meta.engineLabel && <span className="chip">{meta.engineLabel}</span>}
                {languageLabel && <span className="chip" data-test="vt-language-chip">{languageLabel}</span>}
                {!!(meta && meta.duration) && <span className="chip">{clock(meta.duration)}</span>}
                {!!(meta && meta.chunks > 1) && <span className="chip">{meta.chunks} {ar ? 'أجزاء' : 'parts'}</span>}
                <span className="grow" />
                {autoCopied && <span className="small" style={{ color: 'var(--ok)' }} data-test="vt-autocopied">{ar ? 'اتنسخ تلقائيًا ✓' : 'copied ✓'}</span>}
              </div>

              <textarea
                ref={textRef}
                className="textarea vt-text"
                data-test="vt-text"
                dir="auto"
                rows={6}
                value={text}
                onChange={(e) => changeText(e.target.value)}
                spellCheck={false}
                aria-label={ar ? 'النص' : 'text'}
              />

              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <button className="btn primary sm" data-test="vt-copy" onClick={copy}>
                  {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />} {copied ? (ar ? 'اتنسخ' : 'copied') : (ar ? 'نسخ' : 'copy')}
                </button>
                <button className="btn sm" data-test="vt-correct" onClick={correct} disabled={fixBusy || working}>
                  <SparkIcon size={12} /> {fixBusy ? (ar ? 'بيصحح…' : 'fixing…') : (ar ? 'صحّح النص' : 'fix the text')}
                </button>
                <button className="btn sm" data-test="vt-voice-fix" onClick={startVoiceFix} disabled={working}>
                  <MicIcon size={12} /> {ar ? 'تصحيح بالصوت' : 'fix by voice'}
                </button>
                <span className="grow" />
                <button className="btn sm ghost" data-test="vt-txt" onClick={() => exportAs('txt')}><DownloadIcon size={12} /> txt</button>
                <button className="btn sm ghost" data-test="vt-srt" onClick={() => exportAs('srt')} disabled={!segments.length} title={segments.length ? '' : (ar ? 'المحرك ده مش بيرجّع توقيتات' : 'this engine returned no timings')}>srt</button>
                <button className="btn sm ghost" data-test="vt-vtt" onClick={() => exportAs('vtt')} disabled={!segments.length}>vtt</button>
              </div>

              {fix && (
                <div className="vt-fix" data-test="vt-fix" ref={fixRef}>
                  <div className="row" style={{ gap: 6 }}>
                    <b className="small">{ar ? 'التصحيح المقترح' : 'suggested correction'}</b>
                    <span className="small muted">{fix.summary.changed} {ar ? 'كلمة اتغيرت' : 'words changed'}</span>
                    <span className="grow" />
                    <button className="btn sm primary" data-test="vt-fix-accept" onClick={acceptFix}><CheckIcon size={12} /> {ar ? 'اقبل' : 'accept'}</button>
                    <button className="btn sm ghost" data-test="vt-fix-undo" onClick={undoTyping}>{ar ? 'تراجع' : 'undo'}</button>
                  </div>
                  <div className="vt-diff" dir="auto">
                    {fix.ops.map((op, i) => (
                      op.type === 'same'
                        ? <span key={i}>{op.text} </span>
                        : op.type === 'add'
                          ? <mark key={i} className="vt-add">{op.text} </mark>
                          : <s key={i} className="vt-del">{op.text} </s>
                    ))}
                  </div>
                </div>
              )}

              {voice && (
                <div className="vt-fix" data-test="vt-voice-panel">
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <b className="small">
                      {voice.mode === 'say-wrong'
                        ? (ar ? '١) قول الكلمة الغلط' : '1) say the wrong word')
                        : voice.selection
                          ? (ar ? 'قول الكلمة الصح بدل «' + voice.selection.text + '»' : 'say the right word for "' + voice.selection.text + '"')
                          : (ar ? '٢) قول الكلمة الصح بدل «' + voice.wrong + '»' : '2) say the right word for "' + voice.wrong + '"')}
                    </b>
                    <span className="grow" />
                    <button className="btn sm primary" data-test="vt-voice-say" onClick={speakStep} disabled={voice.busy}>
                      <MicIcon size={12} /> {voice.busy ? (ar ? 'بيسمع…' : 'listening…') : (ar ? 'اتكلم' : 'speak')}
                    </button>
                    {voice.busy && <button className="btn sm" onClick={stopClip}>{ar ? 'وقف' : 'stop'}</button>}
                    <button className="btn sm ghost" onClick={() => { setVoice(null); setVoiceNote('') }}>{ar ? 'إلغاء' : 'cancel'}</button>
                  </div>
                  {voiceNote && <div className="small muted" data-test="vt-voice-note">{voiceNote}</div>}
                </div>
              )}

              {voiceNote && !voice && <div className="small" style={{ color: 'var(--ok)' }}>{voiceNote}</div>}

              {desktop && (
                <label className="switch" style={{ padding: 0 }}>
                  <span className="small">{ar ? 'الصق النص تلقائي في البرنامج اللي كنت فيه (نسخة الويندوز)' : 'paste the text back into the app you came from (desktop)'}</span>
                  <button className={'toggle' + (pasteBack ? ' on' : '')} aria-pressed={pasteBack} onClick={() => setPasteBack(!pasteBack)} />
                </label>
              )}
            </div>
          )}

          {!hasText && !working && (
            <div className="empty">
              <VoiceTextIcon size={30} />
              <span>{ar ? 'لسه مفيش نص — سجّل من المايك أو اسحب ملف صوت' : 'no text yet — record from the mic or drop an audio file'}</span>
              <span className="small muted">{ar ? 'بيشتغل على Groq Whisper large-v3 (مجاني) وGemini كاحتياطي' : 'runs on Groq Whisper large-v3 (free) with Gemini as the fallback'}</span>
            </div>
          )}
        </div>
      </div>

      <div className="vt-side">
        <div className="pad" style={{ borderBottom: '1px solid var(--border)', display: 'grid', gap: 6 }}>
          <div className="row" style={{ gap: 6 }}>
            <b className="small grow">{ar ? 'التفريغات المحفوظة' : 'saved transcripts'} ({library.length})</b>
            <button className="iconbtn" aria-label={ar ? 'تحديث' : 'refresh'} onClick={() => { refreshLibrary(); refreshEngines() }}><RefreshIcon size={13} /></button>
          </div>
          <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', insetInlineStart: 9, top: 8, color: 'var(--muted)' }}><SearchIcon size={13} /></span>
            <input className="input" data-test="vt-search" style={{ paddingInlineStart: 28, fontSize: 12.5 }} value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder={ar ? 'ابحث في النصوص…' : 'search the texts…'} aria-label={ar ? 'بحث' : 'search'} />
          </div>
        </div>
        <div className="rec-list grow">
          {!filtered.length && <div className="empty small">{ar ? 'مفيش تفريغات محفوظة بعد' : 'no saved transcripts yet'}</div>}
          {filtered.map((item) => (
            <div className={'rec-row' + (currentId === item.id ? ' on' : '')} key={item.id} onClick={() => openTranscript(item)} style={{ cursor: 'pointer' }}>
              <span className="grow" style={{ minWidth: 0 }}>
                <div className="nm" dir="auto">{item.title || (ar ? 'بدون عنوان' : 'untitled')}</div>
                <div className="small muted mono">
                  {item.duration ? clock(item.duration) + ' · ' : ''}{item.language || ''} {item.created_at ? '· ' + new Date(item.created_at).toLocaleDateString(ar ? 'ar-EG' : 'en-GB') : ''}
                </div>
                <div className="tr-line" title={item.text}>{(item.text || '').slice(0, 90)}</div>
              </span>
              <button className="iconbtn" title={ar ? 'انسخ' : 'copy'} onClick={(e) => { e.stopPropagation(); copyToClipboard(item.text) }}><CopyIcon size={13} /></button>
              <button className="iconbtn" title={ar ? 'احذف' : 'delete'} onClick={(e) => { e.stopPropagation(); removeItem(item) }}><TrashIcon size={13} /></button>
            </div>
          ))}
        </div>
        <div className="pad small muted" style={{ borderTop: '1px solid var(--border)', display: 'flex', gap: 6, alignItems: 'center' }}>
          <ClockIcon size={13} />
          {library.length} {ar ? 'تفريغ' : 'transcripts'}
          {' · '}
          {library.reduce((a, b) => a + String(b.text || '').trim().split(/\s+/).filter(Boolean).length, 0).toLocaleString(ar ? 'ar-EG' : 'en-GB')} {ar ? 'كلمة' : 'words'}
        </div>
      </div>
    </div>
  )
}
