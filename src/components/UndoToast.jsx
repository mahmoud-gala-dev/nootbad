import React from 'react'
import { useApp } from '../ctx.jsx'
import { subscribeUndo, restoreRow } from '../undoBus.js'
import { UNDO_MS } from '../undo.js'

// The one toast every delete uses. It holds the row for a few seconds and puts
// it back exactly as it was.
export default function UndoToast() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [entry, setEntry] = React.useState(null)
  const [left, setLeft] = React.useState(0)

  React.useEffect(() => subscribeUndo((e) => { setEntry(e); setLeft(UNDO_MS) }), [])

  React.useEffect(() => {
    if (!entry) return undefined
    const tick = setInterval(() => {
      setLeft((v) => {
        if (v <= 300) { setEntry(null); return 0 }
        return v - 300
      })
    }, 300)
    return () => clearInterval(tick)
  }, [entry])

  if (!entry) return null
  const undo = () => { restoreRow(entry); setEntry(null) }
  const pct = Math.max(0, Math.min(100, (left / UNDO_MS) * 100))

  return (
    <div className="undo-toast" data-test="undo-toast" role="status" aria-live="polite">
      <div className="grow" style={{ minWidth: 0 }}>
        <b className="small">{ar ? 'اتمسح: ' : 'Deleted: '}{entry.label || (ar ? 'عنصر' : 'item')}</b>
        <div className="undo-bar"><span style={{ width: pct + '%' }} /></div>
      </div>
      <button className="btn sm primary" data-test="undo-btn" onClick={undo}>{ar ? 'تراجع' : 'Undo'}</button>
      <button className="iconbtn" onClick={() => setEntry(null)} aria-label={ar ? 'إغلاق' : 'dismiss'}>×</button>
    </div>
  )
}
