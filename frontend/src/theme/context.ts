import { createContext } from 'react'

export type Theme = 'light' | 'dark'

export type ThemeState = {
  theme: Theme
  setTheme: (theme: Theme) => void
  toggle: () => void
}

export const ThemeContext = createContext<ThemeState | null>(null)
