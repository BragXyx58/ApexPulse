import type { Tokens } from '../types/api'

const KEY = 'apexpulse-tokens'
const listeners = new Set<() => void>()

export function getTokens(): Tokens | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Tokens) : null
  } catch {
    return null
  }
}

export function setTokens(tokens: Tokens) {
  localStorage.setItem(KEY, JSON.stringify(tokens))
  listeners.forEach((listener) => listener())
}

export function clearTokens() {
  localStorage.removeItem(KEY)
  listeners.forEach((listener) => listener())
}

export function onTokensChange(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) {
      listener()
    }
  }
  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}
