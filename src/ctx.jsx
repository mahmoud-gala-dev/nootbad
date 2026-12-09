import { createContext, useContext } from 'react'

export const AppCtx = createContext({
  t: (k) => k, lang: 'ar', theme: 'dark', setTheme: () => {}, setLang: () => {},
  pending: null, openItem: () => {}, clearPending: () => {},
})
export const useApp = () => useContext(AppCtx)
