import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import ContextMenu from './ContextMenu.jsx'
import { ContextMenuProvider } from './ctxmenu.jsx'
import './styles.css'
import { initDB } from './db.js'

function Boot({ error }) {
  return (
    <div className="boot">
      <div className="boot-card">
        <div className="boot-logo">N</div>
        {error ? (
          <>
            <div className="boot-title">تعذّر تشغيل قاعدة البيانات</div>
            <div className="boot-sub">{String(error.message || error)}</div>
          </>
        ) : (
          <>
            <div className="boot-title">Nootbad</div>
            <div className="boot-sub">جاري تجهيز سطح المكتب…</div>
          </>
        )}
      </div>
    </div>
  )
}

function Root() {
  const [ready, setReady] = React.useState(false)
  const [error, setError] = React.useState(null)
  React.useEffect(() => {
    initDB().then(() => setReady(true)).catch(setError)
  }, [])
  if (error) return <Boot error={error} />
  if (!ready) return <Boot />
  return (
    <ContextMenuProvider>
      <App />
      <ContextMenu />
    </ContextMenuProvider>
  )
}

createRoot(document.getElementById('root')).render(<Root />)

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__nootPrompt = e })

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
