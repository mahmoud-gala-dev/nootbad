import React from 'react'
import { SunIcon, MoonIcon, GridIcon, LockGlyph, SearchIcon } from '../icons.jsx'

export default function Taskbar({ t, lang, theme, setTheme, setLang, hasPassword, onLock, onHelp, onStart, openApps, onFocusWin, onToggleApp, onOpenSearch, now }) {
  return (
    <div className="taskbar" onClick={(e) => e.stopPropagation()}>
      <div className="tb-tools">
        <button className="chip-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          aria-label={theme === 'dark' ? t('light') : t('dark')} title={theme === 'dark' ? t('light') : t('dark')}>
          {theme === 'dark' ? <SunIcon size={14} /> : <MoonIcon size={14} />}
          <span>{theme === 'dark' ? t('light') : t('dark')}</span>
        </button>
        <button className="chip-btn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} title={t('language')} aria-label={t('language')}>
          <GridIcon size={14} /><span>{lang === 'ar' ? 'EN' : 'ع'}</span>
        </button>
        {hasPassword && (
          <button className="chip-btn" onClick={onLock} title={lang === 'ar' ? 'اقفل البرنامج' : 'Lock'} aria-label={lang === 'ar' ? 'اقفل البرنامج' : 'Lock'}>
            <LockGlyph size={14} />
          </button>
        )}
        <button className="chip-btn" onClick={onHelp} title="F1" aria-label={lang === 'ar' ? 'الاختصارات' : 'Shortcuts'}>?</button>
      </div>
      <div className="tb-group">
        <button className="start-btn" title={t('start')} aria-label={t('start')} onClick={onStart}>
          <span className="sq">N</span>
        </button>
        <button className="tb-app" title={t('searchAll')} aria-label={t('searchAll')} onClick={onOpenSearch}>
          <span className="sq g-search"><SearchIcon size={15} /></span>
        </button>
        {openApps.map((a) => {
          const label = t(a.nameKey)
          const state = a.minimized ? (lang === 'ar' ? 'مصغّرة' : 'minimized') : a.focused ? (lang === 'ar' ? 'مفتوحة' : 'active') : (lang === 'ar' ? 'شغّالة' : 'running')
          return (
            <button key={a.id}
              className={'tb-app' + (a.focused ? ' focused' : '') + (a.minimized ? ' minimized' : '')}
              title={label + ' — ' + state} aria-label={label + ' — ' + state} aria-pressed={a.focused}
              onClick={() => onToggleApp(a.winId)}>
              <span className={'sq ' + a.grad}><a.Icon size={15} /></span>
              <span className="dot" />
            </button>
          )
        })}
      </div>
      <div className="tb-clock">
        <b className="mono" dir="ltr">{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' })}</b>
        <span className="mono" dir="ltr">{now.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Africa/Cairo' })}</span>
      </div>
    </div>
  )
}
