import React from 'react'

// One global context-menu store: any component can open it with a list of items.
const Ctx = React.createContext(null)

export function ContextMenuProvider({ children }) {
  const [state, setState] = React.useState({ open: false, x: 0, y: 0, items: [] })

  const open = React.useCallback((event, items) => {
    if (event && event.preventDefault) event.preventDefault()
    if (!items || !items.length) return
    const x = event && (event.clientX || event.pageX) || 0
    const y = event && (event.clientY || event.pageY) || 0
    setState({ open: true, x, y, items })
  }, [])

  const close = React.useCallback(() => setState((s) => (s.open ? { ...s, open: false } : s)), [])

  const run = React.useCallback((item) => {
    setState((s) => ({ ...s, open: false }))
    try { item.onClick && item.onClick() } catch (e) {}
  }, [])

  // keyboard access: Shift+F10 or the menu key opens the menu for the focused element
  React.useEffect(() => {
    const onKey = (e) => {
      const isMenuKey = e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')
      if (!isMenuKey) return
      const el = document.activeElement
      if (!el) return
      const ev = new MouseEvent('contextmenu', { bubbles: true, clientX: el.getBoundingClientRect().left + 24, clientY: el.getBoundingClientRect().top + 16 })
      el.dispatchEvent(ev)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const value = React.useMemo(() => ({ state, open, close, run }), [state, open, close, run])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useContextMenu() {
  const v = React.useContext(Ctx)
  if (v) return v
  return { state: { open: false, x: 0, y: 0, items: [] }, open: () => {}, close: () => {}, run: () => {} }
}
