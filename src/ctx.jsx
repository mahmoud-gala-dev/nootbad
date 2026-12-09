import { createContext, useContext } from 'react'

export const AppCtx = createContext({ t: (k) => k, lang: 'ar', theme: 'dark', setTheme: () => {}, setLang: () => {} })
export const useApp = () => useContext(AppCtx)
