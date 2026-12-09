let workerPromise = null

const CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'

function loadScript() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract)
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = CDN
    s.async = true
    s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('Tesseract مش اتحمل')))
    s.onerror = () => reject(new Error('مش قادر أنزّل محرك القراءة — محتاج نت'))
    document.head.appendChild(s)
  })
}

export async function getWorker(onProgress) {
  const T = await loadScript()
  if (!workerPromise) {
    workerPromise = T.createWorker('ara+eng', 1, {
      logger: (m) => { if (onProgress && m && typeof m.progress === 'number') onProgress(m.progress, m.status) },
    })
  }
  return workerPromise
}

export async function ocrImage(blob, onProgress) {
  const worker = await getWorker(onProgress)
  const { data } = await worker.recognize(blob)
  return (data && data.text ? data.text : '').trim()
}
