import React from 'react'
import { CloseIcon } from '../icons.jsx'

export default function HelpOverlay({ shortcuts, lang, onClose }) {
  return (
    <div className="help-overlay" onClick={onClose}>
      <div className="help-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={lang === 'ar' ? 'اختصارات الكيبورد' : 'Keyboard shortcuts'}>
        <div className="row" style={{ marginBottom: 10 }}>
          <b className="grow">{lang === 'ar' ? 'اختصارات الكيبورد' : 'Keyboard shortcuts'}</b>
          <button className="iconbtn" onClick={onClose} aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}><CloseIcon size={14} /></button>
        </div>
        {shortcuts.map(([k, label]) => (
          <div key={k} className="help-row"><kbd dir="ltr">{k}</kbd><span>{label}</span></div>
        ))}
      </div>
    </div>
  )
}
