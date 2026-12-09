export function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  const m = Math.floor(s / 60)
  const r = s % 60
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0')
}

export function formatBytes(b) {
  if (!b) return '0 KB'
  if (b < 1024 * 1024) return (b / 1024).toFixed(0) + ' KB'
  return (b / 1024 / 1024).toFixed(1) + ' MB'
}

function pickMime(kind) {
  const candidates = kind === 'audio'
    ? ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
    : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
  for (const m of candidates) {
    if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m
  }
  return ''
}

export async function buildStream({ video = false, mic = false, systemAudio = false }) {
  const ctx = new AudioContext()
  const dest = ctx.createMediaStreamDestination()
  const cleanups = []
  let displayStream = null
  let micStream = null

  if (video || systemAudio) {
    displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: video ? { frameRate: 30 } : true,
      audio: systemAudio ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false,
    })
    cleanups.push(() => displayStream.getTracks().forEach((t) => t.stop()))
    const sysAudio = displayStream.getAudioTracks()
    if (sysAudio.length) {
      const src = ctx.createMediaStreamSource(new MediaStream(sysAudio))
      const gain = ctx.createGain()
      gain.gain.value = 1
      src.connect(gain).connect(dest)
    }
  }

  if (mic) {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    cleanups.push(() => micStream.getTracks().forEach((t) => t.stop()))
    const src = ctx.createMediaStreamSource(micStream)
    const gain = ctx.createGain()
    gain.gain.value = 1
    src.connect(gain).connect(dest)
  }

  const out = new MediaStream()
  if (displayStream) displayStream.getVideoTracks().forEach((t) => out.addTrack(t))
  dest.stream.getAudioTracks().forEach((t) => out.addTrack(t))

  if (!out.getTracks().length) {
    throw new Error('no-tracks')
  }

  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024
  if (dest.stream.getAudioTracks().length) {
    const aSrc = ctx.createMediaStreamSource(dest.stream)
    aSrc.connect(analyser)
  }

  return {
    stream: out,
    analyser,
    audioCtx: ctx,
    displayStream,
    stopAll() {
      cleanups.forEach((fn) => { try { fn() } catch (e) {} })
      try { ctx.close() } catch (e) {}
    },
  }
}

export function createRecorder(stream, kind) {
  const mimeType = pickMime(kind)
  const rec = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: kind === 'audio' ? undefined : 2500000 } : undefined)
  const chunks = []
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data) }
  return {
    rec,
    result: () => new Blob(chunks, { type: (mimeType || (kind === 'audio' ? 'audio/webm' : 'video/webm')).split(';')[0] }),
    mime: mimeType || (kind === 'audio' ? 'audio/webm' : 'video/webm'),
  }
}

export function drawWave(canvas, analyser, active) {
  if (!canvas || !analyser) return () => {}
  const ctx2d = canvas.getContext('2d')
  const data = new Uint8Array(analyser.frequencyBinCount)
  let raf = 0
  const loop = () => {
    raf = requestAnimationFrame(loop)
    analyser.getByteFrequencyData(data)
    const w = canvas.width
    const h = canvas.height
    ctx2d.clearRect(0, 0, w, h)
    const bars = 64
    const step = Math.floor(data.length / bars)
    const bw = w / bars
    for (let i = 0; i < bars; i++) {
      let sum = 0
      for (let j = 0; j < step; j++) sum += data[i * step + j]
      const v = (sum / step) / 255
      const bh = Math.max(2, v * h * 0.92)
      const grad = ctx2d.createLinearGradient(0, h - bh, 0, h)
      grad.addColorStop(0, '#34d399')
      grad.addColorStop(1, '#0ea5e9')
      ctx2d.fillStyle = grad
      const x = i * bw + bw * 0.18
      ctx2d.beginPath()
      const r = Math.min(3, bw * 0.32)
      const y = (h - bh) / 2
      ctx2d.roundRect ? ctx2d.roundRect(x, y, bw * 0.64, bh, r) : ctx2d.rect(x, y, bw * 0.64, bh)
      ctx2d.fill()
    }
  }
  loop()
  return () => cancelAnimationFrame(raf)
}
