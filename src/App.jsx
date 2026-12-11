import React from 'react'
import { AppCtx } from './ctx.jsx'
import { makeT } from './i18n.js'
import { storageStats, all, run, one, idbGet, idbSet, idbDel } from './db.js'
import { hasPassword } from './lock.js'
import { maybeAutoBackup } from './backup.js'
import LockScreen from './LockScreen.jsx'
import QuickCapture from './QuickCapture.jsx'
import { captureText } from './capture.js'
import { useContextMenu } from './ctxmenu.jsx'
import { dueNotes as pickDueNotes } from './reminders.js'
import { maybeAutoBackup as maybeAutoGistBackup } from './autobackup.js'
import {
  NotepadIcon, ScreenIcon, MicIcon, ImageIcon, LinkIcon, SettingsIcon, SearchIcon,
  CloseIcon, MinIcon, MaxIcon, RestoreIcon, SunIcon, MoonIcon, GridIcon, LockGlyph, SparkIcon,
  ClockIcon, WrenchIcon, DiffIcon, CalcIcon, PenIcon, TagIcon, PlayIcon,
} from './icons.jsx'
import SnapAnnotate from './apps/SnapAnnotate.jsx'
import DevBox from './apps/DevBox.jsx'
import DiffTool from './apps/DiffTool.jsx'
import Hours from './apps/Hours.jsx'
import Notepad from './apps/Notepad.jsx'
import ScreenRecorder from './apps/ScreenRecorder.jsx'
import AudioRecorder from './apps/AudioRecorder.jsx'
import ImageSaver from './apps/ImageSaver.jsx'
import LinkSaver from './apps/LinkSaver.jsx'
import Settings from './apps/Settings.jsx'
import Search from './apps/Search.jsx'
import AIConsole from './apps/AIConsole.jsx'
import Prompts from './apps/Prompts.jsx'
import Snippets from './apps/Snippets.jsx'
import Dhikr from './apps/Dhikr.jsx'
import Sessions from './apps/Sessions.jsx'
import Brief from './apps/Brief.jsx'
import BugReport from './apps/BugReport.jsx'
import DesktopPanel from './DesktopPanel.jsx'
import { emptyLayout, parseLayout, withPos, resetPositions, toggleHidden, clampPos, parseWallpaper, wallpaperCss } from './desk.js'
import ExternalGlyph from './ExternalGlyph.jsx'
import { toApp as externalToApp, normalizeUrl, titleFromUrl } from './external.js'
import Pricing from './apps/Pricing.jsx'
import Focus from './apps/Focus.jsx'
import Ask from './apps/Ask.jsx'
import ErrorBank from './apps/ErrorBank.jsx'
import Ideas from './apps/Ideas.jsx'
import Projects from './apps/Projects.jsx'

export const APPS = [
  { id: 'search', cat: 'tools', nameKey: 'searchAll', Icon: SearchIcon, grad: 'g-search', w: 820, h: 600, C: Search },
  { id: 'notepad', cat: 'daily', nameKey: 'notepad', Icon: NotepadIcon, grad: 'g-notepad', w: 980, h: 640, C: Notepad },
  { id: 'screen', cat: 'media', nameKey: 'screen', Icon: ScreenIcon, grad: 'g-screen', w: 980, h: 640, C: ScreenRecorder },
  { id: 'audio', cat: 'media', nameKey: 'audio', Icon: MicIcon, grad: 'g-audio', w: 880, h: 590, C: AudioRecorder },
  { id: 'images', cat: 'media', nameKey: 'images', Icon: ImageIcon, grad: 'g-image', w: 940, h: 640, C: ImageSaver },
  { id: 'links', cat: 'media', nameKey: 'links', Icon: LinkIcon, grad: 'g-link', w: 980, h: 640, C: LinkSaver },
  { id: 'ai', cat: 'tools', nameKey: 'aiConsole', Icon: SparkIcon, grad: 'g-ai', w: 1000, h: 680, C: AIConsole },
  { id: 'annotate', cat: 'media', nameKey: 'annotate', Icon: PenIcon, grad: 'g-annotate', w: 980, h: 700, C: SnapAnnotate },
  { id: 'diff', cat: 'dev', nameKey: 'diffTool', Icon: DiffIcon, grad: 'g-diff', w: 1000, h: 700, C: DiffTool },
  { id: 'devbox', cat: 'dev', nameKey: 'devbox', Icon: WrenchIcon, grad: 'g-dev', w: 960, h: 660, C: DevBox },
  { id: 'hours', cat: 'daily', nameKey: 'hours', Icon: CalcIcon, grad: 'g-hours', w: 780, h: 620, C: Hours },
  { id: 'pricing', cat: 'daily', nameKey: 'pricing', Icon: CalcIcon, grad: 'g-price', w: 860, h: 660, C: Pricing },
  { id: 'focus', cat: 'daily', nameKey: 'focus', Icon: PlayIcon, grad: 'g-focus', w: 800, h: 700, C: Focus },
  { id: 'brief', cat: 'daily', nameKey: 'brief', Icon: GridIcon, grad: 'g-brief', w: 780, h: 620, C: Brief },
  { id: 'prompts', cat: 'dev', nameKey: 'prompts', Icon: SparkIcon, grad: 'g-prompt', w: 940, h: 620, C: Prompts },
  { id: 'snippets', cat: 'dev', nameKey: 'snippets', Icon: NotepadIcon, grad: 'g-code', w: 940, h: 620, C: Snippets },
  { id: 'bugreport', cat: 'dev', nameKey: 'bugReport', Icon: TagIcon, grad: 'g-bug', w: 900, h: 680, C: BugReport },
  { id: 'ask', cat: 'dev', nameKey: 'ask', Icon: NotepadIcon, grad: 'g-ask', w: 940, h: 700, C: Ask },
  { id: 'errors', cat: 'dev', nameKey: 'errorBank', Icon: WrenchIcon, grad: 'g-error', w: 900, h: 680, C: ErrorBank },
  { id: 'ideas', cat: 'daily', nameKey: 'ideas', Icon: SparkIcon, grad: 'g-ideas', w: 820, h: 640, C: Ideas },
  { id: 'projects', cat: 'daily', nameKey: 'projects', Icon: GridIcon, grad: 'g-projects', w: 940, h: 660, C: Projects },
  { id: 'sessions', cat: 'daily', nameKey: 'sessions', Icon: ClockIcon, grad: 'g-session', w: 940, h: 620, C: Sessions },
  { id: 'dhikr', cat: 'daily', nameKey: 'dhikr', Icon: MicIcon, grad: 'g-dhikr', w: 820, h: 580, C: Dhikr },
  { id: 'settings', cat: 'tools', nameKey: 'settings', Icon: SettingsIcon, grad: 'g-settings', w: 760, h: 580, C: Settings },
]

const CATS = [['daily', 'grpDaily'], ['media', 'grpMedia'], ['dev', 'grpDev'], ['tools', 'grpTools'], ['ext', 'grpExt']]

const appById = (id) => APPS.find((a) => a.id === id)
const getSetting = (key) => { try { const r = one('SELECT value FROM settings WHERE key = ?', [key]); return r ? r.value : '' } catch (e) { return '' } }
const putSetting = (key, value) => { try { run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]) } catch (e) {} }
const geomKey = (id) => 'nootbad.geom.' + id

function loadGeom(app, wins) {
  try {
    const g = JSON.parse(localStorage.getItem(geomKey(app.id)) || 'null')
    if (g && g.w > 300 && g.x > -g.w && g.x < window.innerWidth - 120 && g.y >= 0 && g.y < window.innerHeight - 80) return g
  } catch (e) {}
  const small = window.innerWidth < 780
  const w = small ? Math.min(window.innerWidth - 24, app.w) : app.w
  const h = small ? Math.min(window.innerHeight - 140, app.h) : app.h
  const offset = (wins.length % 6) * 26
  return {
    w, h,
    x: small ? 8 : Math.max(12, Math.round((window.innerWidth - w) / 2) + offset - 40),
    y: small ? 8 : Math.max(12, Math.round((window.innerHeight - h) / 2) - 40 + offset),
    max: false,
  }
}

function useClock() {
  const [now, setNow] = React.useState(new Date())
  React.useEffect(() => { const i = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(i) }, [])
  return now
}

function WindowFrame({ win, app, onFocus, onClose, onMin, onMax, onGeom, t }) {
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

  const App = app.C
  return (
    <div className={'window' + (win.min ? ' minimized' : '') + (win.max ? ' maxed' : '')}
      style={{ left: pos.x, top: pos.y, width: pos.w, height: pos.h, zIndex: win.z }} onPointerDown={onFocus}>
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
      <div className="win-body"><App /></div>
    </div>
  )
}

export default function App() {
  const [theme, setTheme] = React.useState(() => localStorage.getItem('nootbad.theme') || 'dark')
  const [lang, setLang] = React.useState(() => localStorage.getItem('nootbad.lang') || 'ar')
  const [wins, setWins] = React.useState([])
  const [zTop, setZTop] = React.useState(10)
  const [startOpen, setStartOpen] = React.useState(false)
  const [helpOpen, setHelpOpen] = React.useState(false)
  const [captureOpen, setCaptureOpen] = React.useState(false)
  const { open: openMenu } = useContextMenu()
  const [selected, setSelected] = React.useState(null)
  const [pending, setPending] = React.useState(null)
  const [layout, setLayout] = React.useState(emptyLayout)
  const [wallpaper, setWallpaper] = React.useState(null)
  const [wallpaperUrl, setWallpaperUrl] = React.useState('')
  const [deskPanel, setDeskPanel] = React.useState(false)
  const [externals, setExternals] = React.useState([])
  const [drag, setDrag] = React.useState(null)
  const [narrow, setNarrow] = React.useState(() => typeof window !== 'undefined' && window.innerWidth < 780)
  const wrapRef = React.useRef(null)
  const layoutRef = React.useRef(layout)
  layoutRef.current = layout
  const [stats, setStats] = React.useState({ notes: 0, media: 0, links: 0 })
  const [locked, setLocked] = React.useState(false)
  const lastActivity = React.useRef(Date.now())
  const lockedRef = React.useRef(false)
  lockedRef.current = locked
  const now = useClock()
  const t = React.useMemo(() => makeT(lang), [lang])
  const winsRef = React.useRef(wins)
  winsRef.current = wins

  React.useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('nootbad.theme', theme) }, [theme])
  React.useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    localStorage.setItem('nootbad.lang', lang)
  }, [lang])
  // desktop layout + background live in the settings table, so they ride along
  // in the backup
  React.useEffect(() => {
    setLayout(parseLayout(getSetting('desk_layout')))
    setWallpaper(parseWallpaper(getSetting('wallpaper')))
    loadExternals()
  }, [])

  const loadExternals = React.useCallback(() => {
    try { setExternals(all('SELECT * FROM external_apps ORDER BY id')) } catch (e) { setExternals([]) }
  }, [])

  const addExternal = React.useCallback((rawUrl, rawTitle) => {
    const url = normalizeUrl(rawUrl)
    if (!url) return { ok: false, error: 'الرابط مش صحيح' }
    const title = String(rawTitle || '').trim() || titleFromUrl(url)
    try { run('INSERT INTO external_apps (title, url, created_at) VALUES (?,?,?)', [title, url, new Date().toISOString()]) } catch (e) { return { ok: false, error: 'مقدرتش أحفظ' } }
    loadExternals()
    return { ok: true }
  }, [loadExternals])

  const removeExternal = React.useCallback((rowId) => {
    try { run('DELETE FROM external_apps WHERE id = ?', [rowId]) } catch (e) {}
    loadExternals()
  }, [loadExternals])

  React.useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 780)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  React.useEffect(() => {
    if (!wallpaper || wallpaper.kind !== 'image') { setWallpaperUrl(''); return }
    let url = ''
    idbGet('blobs', wallpaper.key).then((blob) => {
      if (blob) { url = URL.createObjectURL(blob); setWallpaperUrl(url) }
    }).catch(() => {})
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [wallpaper])

  React.useEffect(() => {
    const refresh = () => setStats(storageStats())
    refresh()
    const i = setInterval(refresh, 4000)
    return () => clearInterval(i)
  }, [])

  // lock + auto backup on boot (mount only)
  React.useEffect(() => {
    try { if (hasPassword()) setLocked(true) } catch (e) {}
    maybeAutoBackup().catch(() => {})
    const bump = () => { lastActivity.current = Date.now() }
    window.addEventListener('pointerdown', bump)
    window.addEventListener('keydown', bump)
    const idle = setInterval(() => {
      const mins = Number(localStorage.getItem('nootbad.idle') || 15)
      if (!mins) return
      if (hasPassword() && !lockedRef.current && Date.now() - lastActivity.current > mins * 60000) setLocked(true)
    }, 20000)
    return () => {
      window.removeEventListener('pointerdown', bump)
      window.removeEventListener('keydown', bump)
      clearInterval(idle)
    }
  }, [])

  const changeLayout = React.useCallback((next) => {
    const l = parseLayout(next)
    layoutRef.current = l
    setLayout(l)
    putSetting('desk_layout', JSON.stringify(l))
  }, [])

  const changeWallpaper = React.useCallback((w) => {
    const parsed = parseWallpaper(w)
    setWallpaper(parsed)
    putSetting('wallpaper', parsed ? JSON.stringify(parsed) : '')
  }, [])

  const pickWallpaperImage = React.useCallback(async (file) => {
    if (!file || !String(file.type || '').startsWith('image/')) return
    const key = 'wp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
    await idbSet('blobs', key, file)
    const prev = wallpaper && wallpaper.kind === 'image' ? wallpaper.key : ''
    changeWallpaper({ kind: 'image', key })
    if (prev) { try { await idbDel('blobs', prev) } catch (e) {} }
  }, [wallpaper, changeWallpaper])

  const focusWin = React.useCallback((id) => {
    setZTop((z) => z + 1)
    setWins((ws) => ws.map((w) => (w.id === id ? { ...w, z: zTop + 1, min: false } : w)))
  }, [zTop])

  const openApp = React.useCallback((appId) => {
    setStartOpen(false)
    const app = appById(appId)
    const existing = winsRef.current.find((w) => w.appId === appId)
    if (existing) {
      setWins((ws) => ws.map((w) => (w.id === existing.id ? { ...w, min: false, z: zTop + 1 } : w)))
      setZTop((z) => z + 1)
      return
    }
    const g = loadGeom(app, winsRef.current)
    setZTop((z) => z + 1)
    setWins((ws) => [...ws, {
      id: 'w' + Date.now() + Math.random().toString(16).slice(2, 6),
      appId, x: g.x, y: g.y, w: g.w, h: g.h, max: !!g.max, z: zTop + 1, min: false,
    }])
  }, [zTop])

  const openItem = React.useCallback((appId, item) => {
    setPending({ appId, item, ts: Date.now() })
    openApp(appId)
  }, [openApp])
  const clearPending = React.useCallback(() => setPending(null), [])

  const closeWin = (id) => setWins((ws) => ws.filter((w) => w.id !== id))
  const minWin = (id) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, min: true } : w)))
  const maxWin = (id) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, max: !w.max, z: zTop + 1 } : w)))
  const saveGeom = (win) => {
    const app = appById(win.appId)
    if (app) localStorage.setItem(geomKey(app.id), JSON.stringify({ x: Math.round(win.x), y: Math.round(win.y), w: Math.round(win.w), h: Math.round(win.h) }))
  }

  const showDesktop = React.useCallback(() => {
    setWins((ws) => {
      const allMin = ws.length > 0 && ws.every((w) => w.min)
      return ws.map((w) => ({ ...w, min: !allMin }))
    })
  }, [])

  const cycleWindows = React.useCallback(() => {
    const ws = winsRef.current.filter((w) => !w.min)
    if (ws.length < 2) return
    const sorted = [...ws].sort((a, b) => a.z - b.z)
    focusWin(sorted[0].id)
  }, [focusWin])

  // desktop shell bridge: quick captures taken from the global hotkey
  React.useEffect(() => {
    const api = window.nootbadDesktop
    if (!api || !api.onCapture) return
    api.onCapture((items) => {
      (items || []).forEach((it) => {
        try { captureText(it.text, localStorage.getItem('nootbad.lang') || 'ar') } catch (e) {}
        try { api.ack(it.id) } catch (e) {}
      })
      setStats(storageStats())
    })
    try { api.ready() } catch (e) {}
  }, [])

  // at most one automatic encrypted backup a day; silent when no token or vault is locked
  React.useEffect(() => {
    const t = setTimeout(() => { maybeAutoGistBackup().catch(() => {}) }, 8000)
    return () => clearTimeout(t)
  }, [])

  React.useEffect(() => {
    const openSettings = () => openApp('settings')
    window.addEventListener('nootbad:open-settings', openSettings)
    return () => window.removeEventListener('nootbad:open-settings', openSettings)
  }, [openApp])

  React.useEffect(() => {
    const onKey = (e) => {
      const k = (e.key || '').toLowerCase()
      if ((e.ctrlKey || e.metaKey) && k === 'k') { e.preventDefault(); openApp('search'); return }
      if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); showDesktop(); return }
      if ((e.ctrlKey || e.metaKey) && /^[1-9]$/.test(e.key)) { const a = APPS[Number(e.key) - 1]; if (a) { e.preventDefault(); openApp(a.id) } return }
      if (e.altKey && k === 'tab') { e.preventDefault(); cycleWindows(); return }
      if (e.ctrlKey && (e.key === '`' || e.key === '~')) { e.preventDefault(); cycleWindows(); return }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'n') { e.preventDefault(); setCaptureOpen((v) => !v); return }
      if (k === 'f1' || (e.shiftKey && e.key === '?')) { e.preventDefault(); setHelpOpen((v) => !v); return }
      if (k === 'escape') { setStartOpen(false); setHelpOpen(false); setCaptureOpen(false); return }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openApp, showDesktop, cycleWindows])

  const ctx = React.useMemo(() => ({ t, lang, theme, setTheme, setLang, pending, openItem, clearPending }), [t, lang, theme, pending, openItem, clearPending])

  if (locked) {
    return (
      <AppCtx.Provider value={ctx}>
        <LockScreen onUnlock={() => { lastActivity.current = Date.now(); setLocked(false) }} />
      </AppCtx.Provider>
    )
  }

  const [dueNotes, setDueNotes] = React.useState([])
  React.useEffect(() => {
    try {
      const today = new Date().toISOString().slice(0, 10)
      if (localStorage.getItem('nootbad.brief.seen') !== today) {
        localStorage.setItem('nootbad.brief.seen', today)
        setTimeout(() => openApp('brief'), 1200)
      }
    } catch (e) {}
  }, [])
  React.useEffect(() => {
    const check = () => {
      try {
        const rows = all("SELECT id, title, reminder_at, reminder_done FROM notes WHERE reminder_at != ''")
        setDueNotes(pickDueNotes(rows, new Date().toISOString()))
      } catch (e) {}
    }
    check()
    const i = setInterval(check, 8000)
    const onVis = () => { if (!document.hidden) check() }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', check)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', check) }
  }, [])

  const SHORTCUTS = [
    ['Ctrl + K', lang === 'ar' ? 'البحث الشامل' : 'Unified search'],
    ['Ctrl + Shift + N', lang === 'ar' ? 'التقاط سريع (ملاحظة أو لينك) من أي مكان في البرنامج' : 'Quick capture (note or link) from anywhere in the app'],
    ['Ctrl + D', lang === 'ar' ? 'إظهار سطح المكتب / استرجاع النوافذ' : 'Show desktop / restore'],
    ['Alt + Tab', lang === 'ar' ? 'تبديل بين النوافذ' : 'Switch windows'],
    ['Ctrl + `', lang === 'ar' ? 'تبديل بين النوافذ (بديل)' : 'Switch windows (fallback)'],
    ['F1', lang === 'ar' ? 'قائمة الاختصارات' : 'This shortcut list'],
    ['Esc', lang === 'ar' ? 'إغلاق القوائم' : 'Close menus'],
    ...APPS.map((a, i) => ['Ctrl + ' + (i + 1), t(a.nameKey)]),
  ]

  const allApps = React.useMemo(() => [...APPS, ...externals.map(externalToApp)], [externals])
  const visibleApps = allApps.filter((a) => !layout.hidden.includes(a.id))
  const freeApps = narrow ? [] : visibleApps.filter((a) => layout.pos[a.id])
  const gridApps = visibleApps.filter((a) => narrow || !layout.pos[a.id])

  const startDrag = (e, a) => {
    if (e.button !== 0) return
    const wrap = wrapRef.current
    if (!wrap) return
    const rect = e.currentTarget.getBoundingClientRect()
    const wrapRect = wrap.getBoundingClientRect()
    const base = { x: rect.left - wrapRect.left + wrap.scrollLeft, y: rect.top - wrapRect.top + wrap.scrollTop }
    const sx = e.clientX, sy = e.clientY
    let moved = false
    const move = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy
      if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return
      moved = true
      setDrag({ id: a.id, dx, dy })
    }
    const up = (ev) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDrag(null)
      if (!moved) return
      const p = clampPos(base.x + (ev.clientX - sx), base.y + (ev.clientY - sy), {
        width: wrap.clientWidth, height: Math.max(wrap.clientHeight, wrap.scrollHeight), tileW: 104, tileH: 114,
      })
      changeLayout(withPos(layoutRef.current, a.id, p.x, p.y))
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const renderTile = (a, style) => (
    <button key={a.id}
      className={'icon-tile' + (selected === a.id ? ' selected' : '') + (drag && drag.id === a.id ? ' dragging' : '')}
      style={drag && drag.id === a.id ? { ...(style || {}), transform: 'translate(' + drag.dx + 'px, ' + drag.dy + 'px)', zIndex: 60 } : style}
      onPointerDown={(e) => startDrag(e, a)}
      onDoubleClick={() => (a.external ? window.open(a.url, '_blank', 'noopener,noreferrer') : openApp(a.id))}
      onClick={(e) => { e.stopPropagation(); setSelected(a.id) }}
      onContextMenu={(e) => {
        e.stopPropagation()
        openMenu(e, [
          { label: lang === 'ar' ? 'افتح' : 'Open', onClick: () => (a.external ? window.open(a.url, '_blank', 'noopener,noreferrer') : openApp(a.id)) },
          ...(a.external ? [{ label: lang === 'ar' ? 'امسح البرنامج الخارجي' : 'Remove external app', onClick: () => removeExternal(a.rowId) }] : []),
          { label: lang === 'ar' ? 'إخفاء من سطح المكتب' : 'Hide from desktop', onClick: () => changeLayout(toggleHidden(layoutRef.current, a.id)) },
          { sep: true },
          { label: lang === 'ar' ? 'الخلفية والأيقونات' : 'Background & icons', onClick: () => setDeskPanel(true) },
        ])
      }}>
      {a.external ? <ExternalGlyph app={a} /> : <span className={'icon-glyph ' + a.grad}><a.Icon size={27} /></span>}
      <span className="icon-label">{a.external ? a.title : t(a.nameKey)}</span>
    </button>
  )

  return (
    <AppCtx.Provider value={ctx}>
      <div className="desktop" style={wallpaperCss(wallpaper, wallpaperUrl)} onClick={() => setSelected(null)}
        onContextMenu={(e) => {
          if (e.target.closest('.icon-tile') || e.target.closest('.window') || e.target.closest('.ctx-menu')) return
          openMenu(e, [
            { label: lang === 'ar' ? 'بحث شامل' : 'Search everything', kbd: 'Ctrl+K', onClick: () => openApp('search') },
            { label: lang === 'ar' ? 'التقاط سريع' : 'Quick capture', kbd: 'Ctrl+Shift+N', onClick: () => setCaptureOpen(true) },
            { sep: true },
            { label: lang === 'ar' ? 'الخلفية' : 'Background', onClick: () => setDeskPanel(true) },
            { label: lang === 'ar' ? 'البرامج والأيقونات' : 'Apps & icons', onClick: () => setDeskPanel(true) },
            { label: lang === 'ar' ? 'رتّب الأيقونات تلقائي' : 'Auto arrange icons', onClick: () => changeLayout(resetPositions(layoutRef.current)) },
            { sep: true },
            { label: lang === 'ar' ? 'إظهار سطح المكتب' : 'Show desktop', kbd: 'Ctrl+D', onClick: showDesktop },
            { label: lang === 'ar' ? 'قائمة الاختصارات' : 'Shortcuts', kbd: 'F1', onClick: () => setHelpOpen(true) },
            { sep: true },
            { label: lang === 'ar' ? (theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الغامق') : (theme === 'dark' ? 'Light mode' : 'Dark mode'), onClick: () => setTheme(theme === 'dark' ? 'light' : 'dark') },
          ])
        }}>
        <div className="icons-wrap" ref={wrapRef}>
          {CATS.map(([cat, key]) => {
            const list = gridApps.filter((a) => a.cat === cat)
            if (!list.length) return null
            return (
              <React.Fragment key={cat}>
                <div className="desk-group">{t(key)}</div>
                {list.map((a) => renderTile(a))}
              </React.Fragment>
            )
          })}
          {freeApps.map((a) => renderTile(a, { position: 'absolute', left: layout.pos[a.id].x, top: layout.pos[a.id].y, margin: 0 }))}
          {visibleApps.length === 0 && (
            <div className="desk-group" style={{ cursor: 'pointer' }} onClick={() => setDeskPanel(true)}>
              {lang === 'ar' ? 'كل البرامج مخفية — دوس هنا تظهرها تاني' : 'All apps are hidden — tap here to show them'}
            </div>
          )}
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
          <div className="w-hint">{lang === 'ar' ? 'دبل كليك على أي أيقونة تفتح البرنامج · Ctrl+K للبحث' : 'Double-click an icon · Ctrl+K to search'}</div>
        </div>

        {dueNotes.length > 0 && (
          <div className="rem-banner" onClick={(e) => e.stopPropagation()}>
            <span className="rem-dot" />
            <div className="grow" style={{ minWidth: 0 }}>
              <b>{lang === 'ar' ? 'تذكير مستحق' : 'Due reminder'}</b>
              <div className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {dueNotes.map((n) => n.title || (lang === 'ar' ? 'ملاحظة بدون عنوان' : 'Untitled note')).join(' · ')}
              </div>
            </div>
            <button className="btn sm" onClick={() => { openApp('notepad'); setSelected(null) }}>{lang === 'ar' ? 'افتح المفكرة' : 'Open notepad'}</button>
            <button className="btn sm" onClick={() => { dueNotes.forEach((n) => run('UPDATE notes SET reminder_done = 1 WHERE id = ?', [n.id])); setDueNotes([]) }}>{lang === 'ar' ? 'تم' : 'Done'}</button>
          </div>
        )}

        {wins.map((w) => (
          <WindowFrame key={w.id} win={w} app={appById(w.appId)} t={t}
            onFocus={() => focusWin(w.id)} onClose={closeWin} onMin={minWin} onMax={maxWin}
            onGeom={(p) => saveGeom({ ...w, ...p })} />
        ))}

        {startOpen && (
          <div className="start-menu" onClick={(e) => e.stopPropagation()}>
            <h4>{t('apps')}</h4>
            <div className="start-grid">
              {allApps.map((a) => (
                <button key={a.id} className="start-item" onClick={() => (a.external ? window.open(a.url, '_blank', 'noopener,noreferrer') : openApp(a.id))}>
                  {a.external ? <ExternalGlyph app={a} size={20} /> : <span className={'icon-glyph ' + a.grad}><a.Icon size={20} /></span>}
                  {a.external ? a.title : t(a.nameKey)}
                </button>
              ))}
            </div>
            <div className="start-foot">
              <span>{t('tagline')}</span>
              <span className="mono">SQLite · v1.1</span>
            </div>
          </div>
        )}

        <QuickCapture open={captureOpen} onClose={() => setCaptureOpen(false)} lang={lang} />
        {deskPanel && (
          <DesktopPanel
            lang={lang}
            apps={allApps.map((a) => ({ ...a, label: a.external ? a.title : t(a.nameKey) }))}
            externals={externals}
            onAddExternal={addExternal}
            onRemoveExternal={removeExternal}
            layout={layout}
            onChangeLayout={changeLayout}
            wallpaper={wallpaper}
            onChangeWallpaper={changeWallpaper}
            onPickImage={pickWallpaperImage}
            onClose={() => setDeskPanel(false)}
          />
        )}

        {helpOpen && (
          <div className="help-overlay" onClick={() => setHelpOpen(false)}>
            <div className="help-card" onClick={(e) => e.stopPropagation()}>
              <div className="row" style={{ marginBottom: 10 }}>
                <b className="grow">{lang === 'ar' ? 'اختصارات الكيبورد' : 'Keyboard shortcuts'}</b>
                <button className="iconbtn" onClick={() => setHelpOpen(false)}><CloseIcon size={14} /></button>
              </div>
              {SHORTCUTS.map(([k, label]) => (
                <div key={k} className="help-row"><kbd dir="ltr">{k}</kbd><span>{label}</span></div>
              ))}
            </div>
          </div>
        )}

        <div className="taskbar" onClick={(e) => e.stopPropagation()}>
          <div className="tb-tools">
            <button className="chip-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title={theme === 'dark' ? t('light') : t('dark')}>
              {theme === 'dark' ? <SunIcon size={14} /> : <MoonIcon size={14} />}
              <span>{theme === 'dark' ? t('light') : t('dark')}</span>
            </button>
            <button className="chip-btn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} title={t('language')}>
              <GridIcon size={14} /><span>{lang === 'ar' ? 'EN' : 'ع'}</span>
            </button>
            {hasPassword() && (
              <button className="chip-btn" onClick={() => setLocked(true)} title={lang === 'ar' ? 'اقفل البرنامج' : 'Lock'}>
                <LockGlyph size={14} />
              </button>
            )}
            <button className="chip-btn" onClick={() => setHelpOpen(true)} title="F1">?</button>
          </div>
          <div className="tb-group">
            <button className="start-btn" title={t('start')} onClick={() => setStartOpen((v) => !v)}>
              <span className="sq">N</span>
            </button>
            <button className="tb-app" title={t('searchAll')} onClick={() => openApp('search')}>
              <span className="sq g-search"><SearchIcon size={15} /></span>
              {wins.some((w) => w.appId === 'search') && <span className="dot" />}
            </button>
            {APPS.filter((a) => a.id !== 'search' && wins.some((w) => w.appId === a.id)).map((a) => {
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
