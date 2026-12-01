import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { ThemeContext, type Theme } from './context'

const KEY = 'apexpulse-theme'

function save(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    return
  }
}

export default function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setCurrent] = useState<Theme>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  )

  const setTheme = useCallback((next: Theme) => {
    document.documentElement.dataset.theme = next
    save(next)
    setCurrent(next)
  }, [])

  const toggle = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme, setTheme])

  const value = useMemo(() => ({ theme, setTheme, toggle }), [theme, setTheme, toggle])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
