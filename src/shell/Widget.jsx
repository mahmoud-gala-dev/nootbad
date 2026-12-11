import React from 'react'

export default function Widget({ now, lang, stats, t }) {
  return (
    <div className="widget">
      <div className="w-clock mono" dir="ltr">
        {now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' })}
      </div>
      <div className="w-date">
        {now.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' })}
      </div>
      <div className="w-sep" />
      <div className="w-stats">
        <div><b className="mono" dir="ltr">{stats.notes}</b><span>{t('notepad')}</span></div>
        <div><b className="mono" dir="ltr">{stats.media}</b><span>{t('mediaShort')}</span></div>
        <div><b className="mono" dir="ltr">{stats.links}</b><span>{t('linksShort')}</span></div>
      </div>
      <div className="w-hint">{lang === 'ar' ? 'دبل كليك على أي أيقونة تفتح البرنامج · Ctrl+K للبحث' : 'Double-click an icon · Ctrl+K to search'}</div>
    </div>
  )
}
