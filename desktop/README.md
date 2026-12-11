# Nootbad desktop (Electron)

The same app in a window, with a global quick-capture hotkey and a tray icon.

## Offline build

The packaged app carries the site inside it, so it starts with no network:

```
npm run build:desktop        # builds the site into desktop/app with relative paths
cd desktop && npm install && npm run dist
```

`main.js` looks for `app/index.html` next to itself (or in `resources/app` when
packaged) and loads it from disk. Without that folder it opens the live site, and
`NOOTBAD_URL` overrides both.

## What it adds over the browser

- global quick capture: `Ctrl+Shift+N`, `Ctrl+Alt+N` or `Ctrl+Shift+Space`
- a tray icon that keeps the app running when the window is closed
- the window remembers its size and position between runs

## CI

`.github/workflows/desktop.yml` builds the Windows installer on `windows-latest`
and uploads it as an artifact. Run it from the Actions tab.
