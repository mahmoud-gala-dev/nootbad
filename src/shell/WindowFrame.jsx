import React from 'react'
import { MinIcon, MaxIcon, RestoreIcon, CloseIcon } from '../icons.jsx'

// One window on the desktop: title bar, drag, and the tool inside. The tool
// itself is passed in, so a lazy-loaded component works here unchanged.
export default function WindowFrame({ win, app, t, onFocus, onClose, onMin, onMax, onGeom, fallback }) {
  const [pos, setPos] = React.useState({ x: win.x, y: win.y, w: win.w, h: win.h })
  const dragRef = React.useRef(null)

  React.useEffect(() => { setPos({ x: win.x, y: win.y, w: win.w, h: win.h }) }, [win.x, win.y, win.w, win.h])

  const onPointerDown = (e) => {
    if (e.target.closest('button')) return
    onFocus()
    const base = { x: pos.x, y: pos.y }
    const startX = e.clientX
    const startY = e.clientY
    dragRef.current = { startX, startY, base }
    const move = (ev) => {
      if (!dragRef.current) return
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      setPos((p) => ({
        ...p,
        x: Math.min(Math.max(-p.w + 160, base.x + dx), window.innerWidth - 160),
        y: Math.min(Math.max(0, base.y + dy), window.innerHeight - 120),
      }))
    }
    const up = () => {
      dragRef.current = null
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setPos((p) => { onGeom(p); return p })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const Tool = app.C
  return (
    <div className={'window' + (win.min ? ' minimized' : '') + (win.max ? ' maxed' : '')}
      style={{ left: pos.x, top: pos.y, width: pos.w, height: pos.h, zIndex: win.z }} onPointerDown={onFocus}>
      <div className="titlebar" onPointerDown={onPointerDown} onDoubleClick={() => onMax(win.id)}>
        <div className={'tb-icon ' + app.grad}><app.Icon size={14} /></div>
        <div className="tb-title">{t(app.nameKey)}</div>
        <div className="tb-controls">
          <button className="tb-btn" title={t('minimize')} aria-label={t('minimize')} onClick={() => onMin(win.id)}><MinIcon size={14} /></button>
          <button className="tb-btn" title={win.max ? t('restore') : t('maximize')} aria-label={win.max ? t('restore') : t('maximize')} onClick={() => onMax(win.id)}>
            {win.max ? <RestoreIcon size={14} /> : <MaxIcon size={13} />}
          </button>
          <button className="tb-btn close" title={t('close')} aria-label={t('close')} onClick={() => onClose(win.id)}><CloseIcon size={13} /></button>
        </div>
      </div>
      <div className="win-body">
        <React.Suspense fallback={fallback || <div className="empty small">…</div>}>
          <Tool />
        </React.Suspense>
      </div>
    </div>
  )
}
