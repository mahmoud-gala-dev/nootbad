import React from 'react'
import { AppCtx } from './ctx.jsx'
import { makeT } from './i18n.js'
import { storageStats } from './db.js'
import {
  NotepadIcon, ScreenIcon, MicIcon, ImageIcon, LinkIcon, SettingsIcon,
  CloseIcon, MinIcon, MaxIcon, RestoreIcon, SunIcon, MoonIcon, GridIcon,
} from './icons.jsx'
import Notepad from './apps/Notepad.jsx'
import ScreenRecorder from './apps/ScreenRecorder.jsx'
import AudioRecorder from './apps/AudioRecorder.jsx'
import ImageSaver from './apps/ImageSaver.jsx'
import LinkSaver from './apps/LinkSaver.jsx'
import Settings from './apps/Settings.jsx'

export const APPS = [
  { id: 'notepad', nameKey: 'notepad', Icon: NotepadIcon, grad: 'g-notepad', w: 940, h: 610, C: Notepad },
  { id: 'screen', nameKey: 'screen', Icon: ScreenIcon, grad: 'g-screen', w: 980, h: 640, C: ScreenRecorder },
  { id: 'audio', nameKey: 'audio', Icon: MicIcon, grad: 'g-audio', w: 860, h: 580, C: AudioRecorder },
  { id: 'images', nameKey: 'images', Icon: ImageIcon, grad: 'g-image', w: 940, h: 640, C: ImageSaver },
  { id: 'links', nameKey: 'links', Icon: LinkIcon, grad: 'g-link', w: 980, h: 640, C: LinkSaver },
  { id: 'settings', nameKey: 'settings', Icon: SettingsIcon, grad: 'g-settings', w: 760, h: 560, C: Settings },
]

const appById = (id) => APPS.find((a) => a.id === id)

function useClock() {
  const [now, setNow] = React.useState(new Date())
  React.useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(i)
  }, [])
  return now
}

function WindowFrame({ win, app, focused, onFocus, onClose, onMin, onMax, t }) {
  const [pos, setPos] = React.useState({ x: win.x, y: win.y, w: win.w, h: win.h })
  const dragRef = React.useRef(null)

  React.useEffect(() => {
    setPos({ x: win.x, y: win.y, w: win.w, h: win.h })
  }, [win.x, win.y, win.w, win.h])

  const onPointerDown = (e) => {
    if (e.target.closest('button')) return
    onFocus()
    const startX = e.clientX
    const startY = e.clientY
    const base = { x: pos.x, y: pos.y }
    dragRef.current = { startX, startY, base }
    const move = (ev) => {
      if (!dragRef.current) return
      const dx = ev.clientX - dragRef.current.startX
      const dy = ev.clientY - dragRef.current.startY
      const maxX = window.innerWidth - 160
      const maxY = window.innerHeight - 120
      setPos((p) => ({
        ...p,
        x: Math.min(Math.max(-p.w + 160, dragRef.current.base.x + dx), maxX),
        y: Math.min(Math.max(0, dragRef.current.base.y + dy), maxY),
      }))
    }
    const up = () => {
      dragRef.current = null
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const App = app.C
  return (
    <div
      className={'window' + (win.min ? ' minimized' : '') + (win.max ? ' maxed' : '')}
      style={{ left: pos.x, top: pos.y, width: pos.w, height: pos.h, zIndex: win.z }}
      onPointerDown={onFocus}
    >
      <div className="titlebar" onPointerDown={onPointerDown} onDoubleClick={() => onMax(win.id)}>
        <div className={'tb-icon ' + app.grad}><app.Icon size={14} /></div>
        <div className="tb-title">{t(app.nameKey)}</div>
        <div className="tb-controls">
          <button className="tb-btn" title={t('minimize')} onClick={() => onMin(win.id)}><MinIcon size={14} /></button>
          <button className="tb-btn" title={win.max ? t('restore') : t('maximize')} onClick={() => onMax(win.id)}>
            {win.max ? <RestoreIcon size={14} /> : <MaxIcon size={13} />}
          </button>
          <button className="tb-btn close" title={t('close')} onClick={() => onClose(win.id)}><CloseIcon size={13} /></button>
        </div>
      </div>
      <div className="win-body">
        <App />
      </div>
    </div>
  )
}

export default function App() {
  const [theme, setTheme] = React.useState(() => localStorage.getItem('nootbad.theme') || 'dark')
  const [lang, setLang] = React.useState(() => localStorage.getItem('nootbad.lang') || 'ar')
  const [wins, setWins] = React.useState([])
  const [zTop, setZTop] = React.useState(10)
  const [startOpen, setStartOpen] = React.useState(false)
  const [selected, setSelected] = React.useState(null)
  const now = useClock()
  const [stats, setStats] = React.useState({ notes: 0, media: 0, links: 0 })
  React.useEffect(() => {
    const refresh = () => setStats(storageStats())
    refresh()
    const i = setInterval(refresh, 4000)
    return () => clearInterval(i)
  }, [])
  const t = React.useMemo(() => makeT(lang), [lang])

  React.useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('nootbad.theme', theme)
  }, [theme])
  React.useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    localStorage.setItem('nootbad.lang', lang)
  }, [lang])

  const focusWin = (id) => {
    setZTop((z) => z + 1)
    setWins((ws) => ws.map((w) => (w.id === id ? { ...w, z: zTop + 1, min: false } : w)))
  }

  const openApp = (appId) => {
    setStartOpen(false)
    const app = appById(appId)
    const existing = wins.find((w) => w.appId === appId)
    if (existing) {
      setWins((ws) => ws.map((w) => (w.id === existing.id ? { ...w, min: false, z: zTop + 1 } : w)))
      setZTop((z) => z + 1)
      return
    }
    const small = window.innerWidth < 780
    const w = small ? Math.min(window.innerWidth - 24, app.w) : app.w
    const h = small ? Math.min(window.innerHeight - 140, app.h) : app.h
    const offset = (wins.length % 6) * 26
    const x = small ? 8 : Math.max(12, Math.round((window.innerWidth - w) / 2) + offset - 40)
    const y = small ? 8 : Math.max(12, Math.round((window.innerHeight - h) / 2) - 40 + offset)
    setZTop((z) => z + 1)
    setWins((ws) => [...ws, { id: 'w' + Date.now() + Math.random().toString(16).slice(2, 6), appId, x, y, w, h, z: zTop + 1, min: false, max: false }])
  }

  const closeWin = (id) => setWins((ws) => ws.filter((w) => w.id !== id))
  const minWin = (id) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, min: true } : w)))
  const maxWin = (id) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, max: !w.max, z: zTop + 1 } : w)))

  const ctx = React.useMemo(() => ({ t, lang, theme, setTheme, setLang }), [t, lang, theme])

  return (
    <AppCtx.Provider value={ctx}>
      <div className="desktop" onClick={() => setSelected(null)}>
        <div className="icons-wrap">
          {APPS.map((a) => (
            <button
              key={a.id}
              className={'icon-tile' + (selected === a.id ? ' selected' : '')}
              onDoubleClick={() => openApp(a.id)}
              onClick={(e) => { e.stopPropagation(); setSelected(a.id) }}
              onTouchStart={() => setSelected(a.id)}
            >
              <span className={'icon-glyph ' + a.grad}><a.Icon size={27} /></span>
              <span className="icon-label">{t(a.nameKey)}</span>
            </button>
          ))}
        </div>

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
          <div className="w-hint">{lang === 'ar' ? 'دبل كليك على أي أيقونة تفتح البرنامج' : 'Double-click any icon to open it'}</div>
        </div>

        {wins.map((w) => {
          const app = appById(w.appId)
          return (
            <WindowFrame
              key={w.id}
              win={w}
              app={app}
              focused
              t={t}
              onFocus={() => focusWin(w.id)}
              onClose={closeWin}
              onMin={minWin}
              onMax={maxWin}
            />
          )
        })}

        {startOpen && (
          <div className="start-menu" onClick={(e) => e.stopPropagation()}>
            <h4>{t('apps')}</h4>
            <div className="start-grid">
              {APPS.map((a) => (
                <button key={a.id} className="start-item" onClick={() => openApp(a.id)}>
                  <span className={'icon-glyph ' + a.grad}><a.Icon size={20} /></span>
                  {t(a.nameKey)}
                </button>
              ))}
            </div>
            <div className="start-foot">
              <span>{t('tagline')}</span>
              <span className="mono">SQLite · v1.0</span>
            </div>
          </div>
        )}

        <div className="taskbar" onClick={(e) => e.stopPropagation()}>
          <div className="tb-tools">
            <button className="chip-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              title={theme === 'dark' ? t('light') : t('dark')}>
              {theme === 'dark' ? <SunIcon size={14} /> : <MoonIcon size={14} />}
              <span>{theme === 'dark' ? t('light') : t('dark')}</span>
            </button>
            <button className="chip-btn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} title={t('language')}>
              <GridIcon size={14} /><span>{lang === 'ar' ? 'EN' : 'ع'}</span>
            </button>
          </div>
          <div className="tb-group">
            <button className="start-btn" title={t('start')} onClick={() => setStartOpen((v) => !v)}>
              <span className="sq">N</span>
            </button>
            {APPS.filter((a) => wins.some((w) => w.appId === a.id)).map((a) => {
              const w = wins.find((x) => x.appId === a.id)
              return (
                <button key={a.id} className="tb-app" title={t(a.nameKey)} onClick={() => focusWin(w.id)}>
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
      </div>
    </AppCtx.Provider>
  )
}
