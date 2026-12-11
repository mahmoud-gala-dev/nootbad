import React from 'react'

export default function ReminderBanner({ notes, lang, onOpen, onDone }) {
  return (
    <div className="rem-banner" onClick={(e) => e.stopPropagation()}>
      <span className="rem-dot" />
      <div className="grow" style={{ minWidth: 0 }}>
        <b>{lang === 'ar' ? 'تذكير مستحق' : 'Due reminder'}</b>
        <div className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {notes.map((n) => n.title || (lang === 'ar' ? 'ملاحظة بدون عنوان' : 'Untitled note')).join(' · ')}
        </div>
      </div>
      <button className="btn sm" onClick={onOpen}>{lang === 'ar' ? 'افتح المفكرة' : 'Open notepad'}</button>
      <button className="btn sm" onClick={onDone}>{lang === 'ar' ? 'تم' : 'Done'}</button>
    </div>
  )
}
