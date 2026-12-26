const { app, BrowserWindow, globalShortcut, ipcMain, Tray, Menu, shell, nativeImage, clipboard } = require('electron')
const path = require('path')
const fs = require('fs')

const LIVE_URL = 'https://mahmoud-gala-dev.github.io/nootbad/'
const STATE_FILE = () => path.join(app.getPath('userData'), 'window-state.json')

// A packaged build ships the app itself in ./app, so the desktop version opens
// with no network at all. NOOTBAD_URL still overrides it, and without a bundled
// build it falls back to the live site.
function resolveApp() {
  if (process.env.NOOTBAD_URL) return { url: process.env.NOOTBAD_URL, local: false }
  const candidates = [
    path.join(__dirname, 'app', 'index.html'),
    path.join(process.resourcesPath || '', 'app', 'index.html'),
  ]
  for (const candidate of candidates) {
    try { if (fs.existsSync(candidate)) return { url: 'file://' + candidate, local: true } } catch (e) {}
  }
  return { url: LIVE_URL, local: false }
}

const RESOLVED = resolveApp()
const APP_URL = RESOLVED.url

function readState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE(), 'utf8')) || {} } catch (e) { return {} }
}

function writeState(patch) {
  try {
    const next = { ...readState(), ...patch }
    fs.mkdirSync(path.dirname(STATE_FILE()), { recursive: true })
    fs.writeFileSync(STATE_FILE(), JSON.stringify(next), 'utf8')
  } catch (e) {}
}
const QUEUE_FILE = () => path.join(app.getPath('userData'), 'capture-queue.json')

let mainWindow = null
let captureWindow = null
let tray = null
let registeredHotkey = ''
let registeredVoiceHotkey = ''

function readQueue() {
  try {
    const raw = fs.readFileSync(QUEUE_FILE(), 'utf8')
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr : []
  } catch (e) {
    return []
  }
}

function writeQueue(items) {
  try {
    fs.mkdirSync(path.dirname(QUEUE_FILE()), { recursive: true })
    fs.writeFileSync(QUEUE_FILE(), JSON.stringify(items), 'utf8')
  } catch (e) {
    console.error('queue write failed', e)
  }
}

function enqueue(text) {
  const items = readQueue()
  const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: String(text || ''), at: new Date().toISOString() }
  items.push(item)
  writeQueue(items)
  return item
}

function flushQueue() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  const items = readQueue()
  if (!items.length) return
  mainWindow.webContents.send('nootbad:capture', items)
}

function createMainWindow() {
  const saved = readState()
  const bounds = saved.bounds && saved.bounds.width > 400 ? saved.bounds : { width: 1320, height: 860 }
  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0b0f18',
    title: 'Nootbad',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  })
  mainWindow.loadURL(APP_URL)
  mainWindow.on('resize', () => { if (mainWindow && !mainWindow.isDestroyed()) writeState({ bounds: mainWindow.getBounds() }) })
  mainWindow.on('move', () => { if (mainWindow && !mainWindow.isDestroyed()) writeState({ bounds: mainWindow.getBounds() }) })
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('did-finish-load', () => setTimeout(flushQueue, 800))
  mainWindow.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault()
      mainWindow.hide()
    }
  })
  mainWindow.on('closed', () => { mainWindow = null })
}

function createCaptureWindow() {
  captureWindow = new BrowserWindow({
    width: 560,
    height: 300,
    frame: false,
    resizable: false,
    show: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    center: true,
    backgroundColor: '#111827',
    webPreferences: {
      preload: path.join(__dirname, 'capture-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  captureWindow.loadFile(path.join(__dirname, 'capture.html'))
  captureWindow.on('blur', () => { if (captureWindow && !captureWindow.webContents.isDevToolsOpened()) captureWindow.hide() })
  captureWindow.on('closed', () => { captureWindow = null })
}

function toggleCapture() {
  if (!captureWindow) createCaptureWindow()
  if (captureWindow.isVisible()) {
    captureWindow.hide()
    return
  }
  captureWindow.show()
  captureWindow.focus()
  captureWindow.webContents.send('capture:reset')
}

function registerHotkey() {
  const candidates = ['CommandOrControl+Shift+N', 'CommandOrControl+Alt+N', 'CommandOrControl+Shift+Space']
  for (const combo of candidates) {
    try {
      if (globalShortcut.register(combo, toggleCapture)) {
        registeredHotkey = combo
        console.log('[nootbad] hotkey=' + combo)
        return combo
      }
    } catch (e) {}
  }
  return ''
}

// The voice hotkey is the whole point of the audio-to-text tool in the desktop
// build: press it inside any program, speak, and the words come back here.
function startVoice() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  mainWindow.show()
  mainWindow.focus()
  mainWindow.webContents.executeJavaScript(
    "window.dispatchEvent(new CustomEvent('nootbad:voice'))"
  ).catch(() => {})
}

function registerVoiceHotkey() {
  const candidates = ['CommandOrControl+Alt+V', 'CommandOrControl+Shift+V', 'CommandOrControl+Alt+Space']
  for (const combo of candidates) {
    try {
      if (globalShortcut.register(combo, startVoice)) {
        registeredVoiceHotkey = combo
        console.log('[nootbad] voice-hotkey=' + combo)
        return combo
      }
    } catch (e) {}
  }
  return ''
}

// Hands the finished text back to the program he was in before the hotkey: the
// window hides, the previous window takes the focus, and one Ctrl+V lands there.
function pasteIntoPreviousApp(text) {
  return new Promise((resolve) => {
    const value = String(text || '')
    if (!value) return resolve({ ok: false })
    clipboard.writeText(value)
    if (process.platform !== 'win32') return resolve({ ok: true, copied: true })
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide()
    setTimeout(() => {
      const { execFile } = require('child_process')
      const script = "$wshell = New-Object -ComObject wscript.shell; Start-Sleep -Milliseconds 150; $wshell.SendKeys('^v')"
      execFile('powershell', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', script], () => {
        resolve({ ok: true, pasted: true })
      })
    }, 320)
  })
}

function buildTray() {
  const iconPath = path.join(__dirname, 'icon.png')
  let img = nativeImage.createFromPath(iconPath)
  if (img.isEmpty()) img = nativeImage.createEmpty()
  tray = new Tray(img.resize({ width: 16, height: 16 }))
  tray.setToolTip('Nootbad — ' + (registeredHotkey || 'no hotkey'))
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'التقاط سريع  (' + (registeredHotkey || '—') + ')', click: toggleCapture },
    { label: 'محوّل الصوت إلى نص  (' + (registeredVoiceHotkey || '—') + ')', click: startVoice },
    { label: 'فتح نوتباد', click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus() } } },
    { type: 'separator' },
    { label: 'الإعدادات / المزامنة', click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); mainWindow.webContents.executeJavaScript("window.dispatchEvent(new CustomEvent('nootbad:open-settings'))") } } },
    { type: 'separator' },
    { label: 'خروج', click: () => { app.isQuitting = true; app.quit() } },
  ]))
  tray.on('click', () => { if (mainWindow) { mainWindow.show(); mainWindow.focus() } })
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) { mainWindow.show(); mainWindow.focus() }
  })

  app.whenReady().then(() => {
    createMainWindow()
    createCaptureWindow()
    registerHotkey()
    registerVoiceHotkey()
    buildTray()

    ipcMain.handle('capture:save', (_e, text) => {
      const clean = String(text || '').trim()
      if (!clean) return { ok: false }
      const item = enqueue(clean)
      if (captureWindow) captureWindow.hide()
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('nootbad:capture', [item])
      return { ok: true, id: item.id }
    })
    ipcMain.handle('capture:close', () => { if (captureWindow) captureWindow.hide() })
    ipcMain.on('capture:ack', (_e, id) => {
      writeQueue(readQueue().filter((i) => i.id !== id))
      console.log('[nootbad] acked=' + id + ' queue=' + readQueue().length)
    })
    ipcMain.on('capture:ready', () => flushQueue())
    ipcMain.handle('voice:paste', (_e, text) => pasteIntoPreviousApp(text))
    ipcMain.handle('app:info', () => ({
      version: app.getVersion(),
      hotkey: registeredHotkey,
      voiceHotkey: registeredVoiceHotkey,
      url: APP_URL,
      platform: process.platform,
      queue: readQueue().length,
      local: RESOLVED.local,
    }))

    app.on('activate', () => { if (mainWindow) mainWindow.show() })

    if (process.env.NOOTBAD_CAPTURE_TEST === '1') {
      setTimeout(() => {
        const item = enqueue('ملاحظة من الاختصار العام ' + new Date().toISOString())
        console.log('[nootbad] queued=' + item.id)
        if (mainWindow) mainWindow.webContents.send('nootbad:capture', [item])
      }, 7000)
      setTimeout(() => { console.log('[nootbad] queue_after=' + readQueue().length); app.isQuitting = true; app.quit() }, 14000)
    }
  })

  app.on('will-quit', () => { globalShortcut.unregisterAll() })
  app.on('window-all-closed', (e) => { e.preventDefault && e.preventDefault() })
}
