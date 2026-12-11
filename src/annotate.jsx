import React from 'react'
import { CloseIcon, TrashIcon, CheckIcon } from './icons.jsx'
import { useApp } from './ctx.jsx'

const COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ffffff', '#111827']

export default function Annotator({ src, onCancel, onSave }) {
  const { lang } = useApp()
  const canvasRef = React.useRef(null)
  const imgRef = React.useRef(null)
  const [tool, setTool] = React.useState('pen')
  const [color, setColor] = React.useState('#ef4444')
  const [size, setSize] = React.useState(4)
  const [text, setText] = React.useState('')
  const pickTool = (k) => {
    setTool(k)
    if (k === 'highlight') { setColor('#fde047'); setSize(18) }
    else if (k === 'rect' || k === 'arrow') setSize(4)
  }
  const [strokes, setStrokes] = React.useState([])
  const drawing = React.useRef(null)
  const counter = React.useRef(1)

  const redraw = React.useCallback(() => {
    const c = canvasRef.current
    const img = imgRef.current
    if (!c || !img) return
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    for (const s of strokes) {
      ctx.strokeStyle = s.color
      ctx.fillStyle = s.color
      ctx.lineWidth = s.size
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      if (s.tool === 'highlight') {
        ctx.globalAlpha = 0.35
        ctx.lineWidth = Math.max(14, s.size * 2)
        ctx.lineCap = 'round'
        ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke()
        ctx.globalAlpha = 1
      } else if (s.tool === 'rect') {
        ctx.strokeRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1)
      } else if (s.tool === 'arrow') {
        const ang = Math.atan2(s.y2 - s.y1, s.x2 - s.x1)
        const head = Math.max(16, s.size * 4)
        ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(s.x2, s.y2)
        ctx.lineTo(s.x2 - head * Math.cos(ang - 0.4), s.y2 - head * Math.sin(ang - 0.4))
        ctx.lineTo(s.x2 - head * Math.cos(ang + 0.4), s.y2 - head * Math.sin(ang + 0.4))
        ctx.closePath(); ctx.fill()
      } else if (s.tool === 'blur') {
        const x = Math.min(s.x1, s.x2), y = Math.min(s.y1, s.y2)
        const w = Math.abs(s.x2 - s.x1), h = Math.abs(s.y2 - s.y1)
        if (w > 2 && h > 2) {
          const small = document.createElement('canvas')
          const factor = 12
          small.width = Math.max(1, Math.round(w / factor))
          small.height = Math.max(1, Math.round(h / factor))
          const sctx = small.getContext('2d')
          sctx.drawImage(c, x, y, w, h, 0, 0, small.width, small.height)
          ctx.save()
          ctx.imageSmoothingEnabled = false
          ctx.drawImage(small, 0, 0, small.width, small.height, x, y, w, h)
          ctx.restore()
        }
      } else if (s.tool === 'num') {
        const r = Math.max(14, s.size * 4)
        ctx.beginPath(); ctx.arc(s.x1, s.y1, r, 0, Math.PI * 2)
        ctx.fillStyle = s.color; ctx.fill()
        ctx.fillStyle = '#fff'
        ctx.font = 'bold ' + Math.round(r * 1.15) + 'px sans-serif'
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        ctx.fillText(String(s.n || 1), s.x1, s.y1 + 1)
      } else if (s.tool === 'text') {
        const px = Math.max(13, s.size * 4)
        ctx.font = 'bold ' + px + 'px sans-serif'
        ctx.textAlign = 'start'
        ctx.textBaseline = 'top'
        ctx.lineWidth = Math.max(2, px / 8)
        ctx.strokeStyle = 'rgba(0,0,0,.55)'
        ctx.strokeText(s.text, s.x1, s.y1)
        ctx.fillStyle = s.color
        ctx.fillText(s.text, s.x1, s.y1)
      } else if (s.tool === 'pen' && s.points) {
        ctx.beginPath()
        s.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
        ctx.stroke()
      }
    }
  }, [strokes])

  React.useEffect(() => {
    const img = new Image()
    img.onload = () => {
      imgRef.current = img
      const c = canvasRef.current
      const maxW = Math.min(window.innerWidth - 120, 1000)
      const maxH = Math.min(window.innerHeight - 220, 640)
      const scale = Math.min(maxW / img.width, maxH / img.height, 1.6)
      c.width = Math.round(img.width * scale)
      c.height = Math.round(img.height * scale)
      redraw()
    }
    img.src = src
  }, [src, redraw])

  React.useEffect(() => { redraw() }, [redraw])

  const pos = (e) => {
    const r = canvasRef.current.getBoundingClientRect()
    return {
      x: (e.clientX - r.left) * (canvasRef.current.width / r.width),
      y: (e.clientY - r.top) * (canvasRef.current.height / r.height),
    }
  }

  const down = (e) => {
    const p = pos(e)
    if (tool === 'text') {
      const t = text.trim()
      if (!t) return
      setStrokes((s) => [...s, { tool: 'text', color, size, x1: p.x, y1: p.y, text: t }])
      return
    }
    if (tool === 'num') {
      drawing.current = { tool, color, size, x1: p.x, y1: p.y, x2: p.x, y2: p.y, n: counter.current++ }
    } else {
      drawing.current = tool === 'pen'
        ? { tool, color, size, points: [p] }
        : { tool, color, size, x1: p.x, y1: p.y, x2: p.x, y2: p.y }
    }
    setStrokes((s) => [...s, drawing.current])
  }
  const move = (e) => {
    if (!drawing.current) return
    const p = pos(e)
    const cur = drawing.current
    if (cur.tool === 'pen') cur.points.push(p)
    else { cur.x2 = p.x; cur.y2 = p.y }
    setStrokes((s) => [...s.slice(0, -1), { ...cur }])
  }
  const up = () => { drawing.current = null }

  const save = () => {
    const c = canvasRef.current
    c.toBlob((blob) => onSave(blob), 'image/png')
  }

  return (
    <div className="annotator">
      <div className="ann-bar">
        <div className="seg">
          {[['pen', lang === 'ar' ? 'قلم' : 'Pen'], ['arrow', lang === 'ar' ? 'سهم' : 'Arrow'], ['rect', lang === 'ar' ? 'مستطيل' : 'Box'], ['highlight', lang === 'ar' ? 'تمييز' : 'Highlight'], ['num', lang === 'ar' ? 'رقم' : 'Number'], ['text', lang === 'ar' ? 'نص' : 'Text'], ['blur', lang === 'ar' ? 'طمس' : 'Blur']].map(([k, label]) => (
            <button key={k} className={tool === k ? 'on' : ''} onClick={() => pickTool(k)}>{label}</button>
          ))}
        </div>
        {tool === 'text' && (
          <input className="input" style={{ width: 150, padding: '4px 8px', fontSize: 12 }} value={text}
            onChange={(e) => setText(e.target.value)} placeholder={lang === 'ar' ? 'اكتب النص بعدين دوس على الصورة' : 'type, then click the image'} />
        )}
        <div className="swatches">
          {COLORS.map((c) => (
            <button key={c} className={'swatch' + (color === c ? ' on' : '')} style={{ background: c }} onClick={() => setColor(c)} />
          ))}
        </div>
        <input type="range" min="2" max="16" value={size} onChange={(e) => setSize(Number(e.target.value))} style={{ width: 90 }} />
        <span className="grow" />
        <button className="iconbtn" title="undo" onClick={() => setStrokes((s) => { const last = s[s.length - 1]; if (last && last.tool === 'num') counter.current = Math.max(1, counter.current - 1); return s.slice(0, -1) })}>↶</button>
        <button className="iconbtn" title="clear" onClick={() => { setStrokes([]); counter.current = 1 }}><TrashIcon size={14} /></button>
        <button className="btn sm" onClick={onCancel}><CloseIcon size={13} /> {lang === 'ar' ? 'إلغاء' : 'Cancel'}</button>
        <button className="btn primary sm" onClick={save}><CheckIcon size={13} /> {lang === 'ar' ? 'حفظ نسخة مشروحة' : 'Save annotated copy'}</button>
      </div>
      <div className="ann-stage">
        <canvas ref={canvasRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} />
      </div>
    </div>
  )
}
