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
  GridIcon, ClockIcon, WrenchIcon, DiffIcon, CalcIcon, PenIcon, TagIcon, PlayIcon, CopyIcon, ArrowUpIcon, SparkIcon,
  VoiceTextIcon, TelegramIcon,
} from './icons.jsx'
import DesktopPanel from './DesktopPanel.jsx'
import { emptyLayout, parseLayout, withOrder, applyOrder, moveBy, withCell, withCells, resetPositions, toggleHidden, parseWallpaper, wallpaperCss } from './desk.js'
import { toApp as externalToApp, normalizeUrl, titleFromUrl } from './external.js'
import WindowFrame from './shell/WindowFrame.jsx'
import DesktopIcons from './shell/DesktopIcons.jsx'
import StartMenu from './shell/StartMenu.jsx'
import Taskbar from './shell/Taskbar.jsx'
import Widget from './shell/Widget.jsx'
import HelpOverlay from './shell/HelpOverlay.jsx'
import ReminderBanner from './shell/ReminderBanner.jsx'
import UndoToast from './components/UndoToast.jsx'
import { openWindow, focusWindow, closeWindow, minimizeWindow, toggleMaximize, toggleShowDesktop, cycleTarget, geometryKey, nextZ } from './windows.js'

// Every tool is its own chunk: opening the desktop no longer downloads the
// code of thirty tools, only the one that is actually opened.
const lazyApp = (load) => React.lazy(load)

export const APPS = [
  { id: 'search', cat: 'tools', nameKey: 'searchAll', Icon: SearchIcon, grad: 'g-search', w: 820, h: 600, C: lazyApp(() => import('./apps/Search.jsx')) },
  { id: 'notepad', cat: 'daily', nameKey: 'notepad', Icon: NotepadIcon, grad: 'g-notepad', w: 980, h: 640, C: lazyApp(() => import('./apps/Notepad.jsx')) },
  { id: 'screen', cat: 'media', nameKey: 'screen', Icon: ScreenIcon, grad: 'g-screen', w: 980, h: 640, C: lazyApp(() => import('./apps/ScreenRecorder.jsx')) },
  { id: 'audio', cat: 'media', nameKey: 'audio', Icon: MicIcon, grad: 'g-audio', w: 880, h: 590, C: lazyApp(() => import('./apps/AudioRecorder.jsx')) },
  { id: 'voicetext', cat: 'media', nameKey: 'voiceText', Icon: VoiceTextIcon, grad: 'g-voice', w: 1020, h: 700, C: lazyApp(() => import('./apps/VoiceText.jsx')) },
  { id: 'images', cat: 'media', nameKey: 'images', Icon: ImageIcon, grad: 'g-image', w: 940, h: 640, C: lazyApp(() => import('./apps/ImageSaver.jsx')) },
  { id: 'links', cat: 'media', nameKey: 'links', Icon: LinkIcon, grad: 'g-link', w: 980, h: 640, C: lazyApp(() => import('./apps/LinkSaver.jsx')) },
  { id: 'ai', cat: 'tools', nameKey: 'aiConsole', Icon: SparkIcon, grad: 'g-ai', w: 1000, h: 680, C: lazyApp(() => import('./apps/AIConsole.jsx')) },
  { id: 'telegram', cat: 'tools', nameKey: 'telegramBot', Icon: TelegramIcon, grad: 'g-ai', w: 1040, h: 720, C: lazyApp(() => import('./apps/TelegramBot.jsx')) },
  { id: 'annotate', cat: 'media', nameKey: 'annotate', Icon: PenIcon, grad: 'g-annotate', w: 980, h: 700, C: lazyApp(() => import('./apps/SnapAnnotate.jsx')) },
  { id: 'diff', cat: 'dev', nameKey: 'diffTool', Icon: DiffIcon, grad: 'g-diff', w: 1000, h: 700, C: lazyApp(() => import('./apps/DiffTool.jsx')) },
  { id: 'devbox', cat: 'dev', nameKey: 'devbox', Icon: WrenchIcon, grad: 'g-dev', w: 960, h: 660, C: lazyApp(() => import('./apps/DevBox.jsx')) },
  { id: 'apiclient', cat: 'dev', nameKey: 'apiClient', Icon: ArrowUpIcon, grad: 'g-api', w: 1000, h: 700, C: lazyApp(() => import('./apps/ApiClient.jsx')) },
  { id: 'sqlbox', cat: 'dev', nameKey: 'sqlBox', Icon: GridIcon, grad: 'g-sql', w: 1000, h: 700, C: lazyApp(() => import('./apps/SqlSandbox.jsx')) },
  { id: 'tokenkit', cat: 'dev', nameKey: 'tokenKit', Icon: TagIcon, grad: 'g-token', w: 960, h: 700, C: lazyApp(() => import('./apps/TokenKit.jsx')) },
  { id: 'hours', cat: 'daily', nameKey: 'hours', Icon: CalcIcon, grad: 'g-hours', w: 780, h: 620, C: lazyApp(() => import('./apps/Hours.jsx')) },
  { id: 'pricing', cat: 'daily', nameKey: 'pricing', Icon: CalcIcon, grad: 'g-price', w: 860, h: 660, C: lazyApp(() => import('./apps/Pricing.jsx')) },
  { id: 'focus', cat: 'daily', nameKey: 'focus', Icon: PlayIcon, grad: 'g-focus', w: 800, h: 700, C: lazyApp(() => import('./apps/Focus.jsx')) },
  { id: 'brief', cat: 'daily', nameKey: 'brief', Icon: GridIcon, grad: 'g-brief', w: 780, h: 620, C: lazyApp(() => import('./apps/Brief.jsx')) },
  { id: 'prompts', cat: 'dev', nameKey: 'prompts', Icon: SparkIcon, grad: 'g-prompt', w: 940, h: 620, C: lazyApp(() => import('./apps/Prompts.jsx')) },
  { id: 'snippets', cat: 'dev', nameKey: 'snippets', Icon: NotepadIcon, grad: 'g-code', w: 940, h: 620, C: lazyApp(() => import('./apps/Snippets.jsx')) },
  { id: 'bugreport', cat: 'dev', nameKey: 'bugReport', Icon: TagIcon, grad: 'g-bug', w: 900, h: 680, C: lazyApp(() => import('./apps/BugReport.jsx')) },
  { id: 'ask', cat: 'dev', nameKey: 'ask', Icon: NotepadIcon, grad: 'g-ask', w: 940, h: 700, C: lazyApp(() => import('./apps/Ask.jsx')) },
  { id: 'errors', cat: 'dev', nameKey: 'errorBank', Icon: WrenchIcon, grad: 'g-error', w: 900, h: 680, C: lazyApp(() => import('./apps/ErrorBank.jsx')) },
  { id: 'ideas', cat: 'daily', nameKey: 'ideas', Icon: SparkIcon, grad: 'g-ideas', w: 820, h: 640, C: lazyApp(() => import('./apps/Ideas.jsx')) },
  { id: 'projects', cat: 'daily', nameKey: 'projects', Icon: GridIcon, grad: 'g-projects', w: 940, h: 660, C: lazyApp(() => import('./apps/Projects.jsx')) },
  { id: 'clipboard', cat: 'tools', nameKey: 'clipboard', Icon: CopyIcon, grad: 'g-clip', w: 900, h: 660, C: lazyApp(() => import('./apps/Clipboard.jsx')) },
  { id: 'translator', cat: 'tools', nameKey: 'translator', Icon: NotepadIcon, grad: 'g-translate', w: 880, h: 660, C: lazyApp(() => import('./apps/Translator.jsx')) },
  { id: 'passwordforge', cat: 'tools', nameKey: 'passwordForge', Icon: TagIcon, grad: 'g-pass', w: 820, h: 640, C: lazyApp(() => import('./apps/PasswordForge.jsx')) },
  { id: 'sessions', cat: 'daily', nameKey: 'sessions', Icon: ClockIcon, grad: 'g-session', w: 940, h: 620, C: lazyApp(() => import('./apps/Sessions.jsx')) },
  { id: 'dhikr', cat: 'daily', nameKey: 'dhikr', Icon: MicIcon, grad: 'g-dhikr', w: 820, h: 580, C: lazyApp(() => import('./apps/Dhikr.jsx')) },
  { id: 'settings', cat: 'tools', nameKey: 'settings', Icon: SettingsIcon, grad: 'g-settings', w: 760, h: 580, C: lazyApp(() => import('./apps/Settings.jsx')) },
]

const CATS = [['daily', 'grpDaily'], ['media', 'grpMedia'], ['dev', 'grpDev'], ['tools', 'grpTools'], ['ext', 'grpExt']]

const appById = (id) => APPS.find((a) => a.id === id)
const getSetting = (key) => { try { const r = one('SELECT value FROM settings WHERE key = ?', [key]); return r ? r.value : '' } catch (e) { return '' } }
const putSetting = (key, value) => { try { run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]) } catch (e) {} }

function loadGeom(app, wins) {
  try {
    const g = JSON.parse(localStorage.getItem(geometryKey(app.id)) || 'null')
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

export default function App() {
  const [theme, setTheme] = React.useState(() => localStorage.getItem('nootbad.theme') || 'dark')
  const [lang, setLang] = React.useState(() => localStorage.getItem('nootbad.lang') || 'ar')
  const [wins, setWins] = React.useState([])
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
  const [narrow, setNarrow] = React.useState(() => typeof window !== 'undefined' && window.innerWidth < 780)
  const [stats, setStats] = React.useState({ notes: 0, media: 0, links: 0 })
  const [locked, setLocked] = React.useState(false)
  const lastActivity = React.useRef(Date.now())
  const lockedRef = React.useRef(false)
  lockedRef.current = locked
  const now = useClock()
  const t = React.useMemo(() => makeT(lang), [lang])
  const winsRef = React.useRef(wins)
  winsRef.current = wins
  const layoutRef = React.useRef(layout)
  layoutRef.current = layout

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
    setWins((ws) => focusWindow(ws, id))
  }, [])

  const openApp = React.useCallback((appId) => {
    setStartOpen(false)
    const app = appById(appId)
    if (!app) return
    setWins((ws) => openWindow(ws, {
      id: 'w' + Date.now() + Math.random().toString(16).slice(2, 6),
      appId,
      geom: loadGeom(app, ws),
      z: nextZ(ws),
    }))
  }, [])

  // Deep link: a manifest shortcut or a shared link can name a tool, e.g.
  // ./?app=notepad opens the notepad straight away.
  React.useEffect(() => {
    try {
      const params = new URLSearchParams(location.search)
      const wanted = params.get('app') || (String(location.hash || '').startsWith('#app=') ? location.hash.slice(5) : '')
      if (wanted && appById(wanted)) setTimeout(() => openApp(wanted), 350)
    } catch (e) {}
  }, [openApp])

  const openItem = React.useCallback((appId, item) => {
    setPending({ appId, item, ts: Date.now() })
    openApp(appId)
  }, [openApp])
  const clearPending = React.useCallback(() => setPending(null), [])

  const closeWin = (id) => setWins((ws) => closeWindow(ws, id))
  const minWin = (id) => setWins((ws) => minimizeWindow(ws, id))
  const maxWin = (id) => setWins((ws) => toggleMaximize(ws, id, nextZ(ws)))
  const saveGeom = (win) => {
    const app = appById(win.appId)
    if (app) localStorage.setItem(geometryKey(app.id), JSON.stringify({ x: Math.round(win.x), y: Math.round(win.y), w: Math.round(win.w), h: Math.round(win.h) }))
  }

  const showDesktop = React.useCallback(() => setWins((ws) => toggleShowDesktop(ws)), [])

  const cycleWindows = React.useCallback(() => {
    const target = cycleTarget(winsRef.current)
    if (target) focusWin(target)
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
    const timer = setTimeout(() => { maybeAutoGistBackup().catch(() => {}) }, 8000)
    return () => clearTimeout(timer)
  }, [])

  React.useEffect(() => {
    const openSettings = () => openApp('settings')
    window.addEventListener('nootbad:open-settings', openSettings)
    return () => window.removeEventListener('nootbad:open-settings', openSettings)
  }, [openApp])

  // The desktop shell can call the voice tool from any program with its global
  // hotkey; it opens the window here and the tool starts recording itself.
  React.useEffect(() => {
    const openVoice = () => {
      openApp('voicetext')
      setTimeout(() => { try { window.dispatchEvent(new CustomEvent('nootbad:voice-record')) } catch (e) {} }, 450)
    }
    window.addEventListener('nootbad:voice', openVoice)
    return () => window.removeEventListener('nootbad:voice', openVoice)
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
  const visibleApps = applyOrder(allApps.filter((a) => !layout.hidden.includes(a.id)), layout.order)
  const reorder = (from, to) => changeLayout(withOrder(layoutRef.current, from, to, visibleApps.map((a) => a.id)))
  const place = (cells) => changeLayout(withCells(layoutRef.current, cells))
  const tidy = () => changeLayout({ ...parseLayout(layoutRef.current), cells: {}, pos: {} })

  const openTile = (a) => (a.external ? window.open(a.url, '_blank', 'noopener,noreferrer') : openApp(a.id))

  const tileMenu = (e, a) => openMenu(e, [
    { label: lang === 'ar' ? 'افتح' : 'Open', onClick: () => openTile(a) },
    ...(a.external ? [{ label: lang === 'ar' ? 'امسح البرنامج الخارجي' : 'Remove external app', onClick: () => removeExternal(a.rowId) }] : []),
    { label: lang === 'ar' ? 'لمّ الأيقونات' : 'Tidy the icons', onClick: tidy },
    { label: lang === 'ar' ? 'إخفاء من سطح المكتب' : 'Hide from desktop', onClick: () => changeLayout(toggleHidden(layoutRef.current, a.id)) },
    { sep: true },
    { label: lang === 'ar' ? 'الخلفية والأيقونات' : 'Background & icons', onClick: () => setDeskPanel(true) },
  ])

  const visibleWins = wins.filter((w) => !w.min)
  const topWin = visibleWins.reduce((top, w) => (!top || w.z > top.z ? w : top), null)
  const runningApps = APPS
    .filter((a) => wins.some((w) => w.appId === a.id))
    .map((a) => {
      const win = wins.find((w) => w.appId === a.id)
      return { ...a, winId: win.id, minimized: !!win.min, focused: !!topWin && topWin.id === win.id }
    })

  // Windows behaviour: a click on the taskbar button of the window in front
  // minimizes it; a click on any other (including a minimized one) brings it
  // back exactly where it was.
  const toggleApp = (winId) => {
    setWins((ws) => {
      const win = ws.find((w) => w.id === winId)
      if (!win) return ws
      const visible = ws.filter((w) => !w.min)
      const top = visible.reduce((t, w) => (!t || w.z > t.z ? w : t), null)
      if (!win.min && top && top.id === win.id) return minimizeWindow(ws, winId)
      return focusWindow(ws, winId)
    })
  }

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
            { label: lang === 'ar' ? 'لمّ الأيقونات' : 'Tidy the icons', onClick: tidy },
            { sep: true },
            { label: lang === 'ar' ? 'إظهار سطح المكتب' : 'Show desktop', kbd: 'Ctrl+D', onClick: showDesktop },
            { label: lang === 'ar' ? 'قائمة الاختصارات' : 'Shortcuts', kbd: 'F1', onClick: () => setHelpOpen(true) },
            { sep: true },
            { label: lang === 'ar' ? (theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الغامق') : (theme === 'dark' ? 'Light mode' : 'Dark mode'), onClick: () => setTheme(theme === 'dark' ? 'light' : 'dark') },
          ])
        }}>
        <DesktopIcons
          apps={visibleApps}
          cells={layout.cells}
          onPlace={place}
          lang={lang}
          t={t}
          selected={selected}
          onSelect={setSelected}
          onOpen={openTile}
          onMenu={tileMenu}
          onReorder={reorder}
          onOpenPanel={() => setDeskPanel(true)}
          emptyText={lang === 'ar' ? 'كل البرامج مخفية — دوس هنا تظهرها تاني' : 'All apps are hidden — tap here to show them'}
        />

        <Widget now={now} lang={lang} stats={stats} t={t} />

        {dueNotes.length > 0 && (
          <ReminderBanner notes={dueNotes} lang={lang}
            onOpen={() => { openApp('notepad'); setSelected(null) }}
            onDone={() => { dueNotes.forEach((n) => run('UPDATE notes SET reminder_done = 1 WHERE id = ?', [n.id])); setDueNotes([]) }} />
        )}

        {wins.map((w) => (
          <WindowFrame key={w.id} win={w} app={appById(w.appId)} t={t}
            onFocus={() => focusWin(w.id)} onClose={closeWin} onMin={minWin} onMax={maxWin}
            onGeom={(p) => saveGeom({ ...w, ...p })} />
        ))}

        {startOpen && (
          <StartMenu apps={applyOrder(allApps, layout.order)} t={t} lang={lang}
            onOpen={openApp} onReorder={reorder}
            onOpenExternal={(a) => window.open(a.url, '_blank', 'noopener,noreferrer')} />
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

        <UndoToast />

        {helpOpen && <HelpOverlay shortcuts={SHORTCUTS} lang={lang} onClose={() => setHelpOpen(false)} />}

        <Taskbar t={t} lang={lang} theme={theme} setTheme={setTheme} setLang={setLang}
          hasPassword={hasPassword()} onLock={() => setLocked(true)} onHelp={() => setHelpOpen(true)}
          onStart={() => setStartOpen((v) => !v)} openApps={runningApps} onFocusWin={focusWin} onToggleApp={toggleApp}
          onOpenSearch={() => openApp('search')} now={now} />
      </div>
    </AppCtx.Provider>
  )
}
