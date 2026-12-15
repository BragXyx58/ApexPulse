import { api } from '../api/client'
import type { Theme } from '../theme/context'
import type { EventBrief, Favorites, User } from '../types/api'

export type ReportStyle = {
  theme: Theme
  accent: string | null
  color: string | null
  drivers: string[]
  teams: string[]
  analytics: boolean
  date: boolean
}

export const REPORT_ACCENT = '#ff4d1f'

export const reportPages = {
  light: { page: '#ffffff', surface: '#f4f5f7', ink: '#14161a', muted: '#6b7280', line: '#e6e8ec' },
  dark: { page: '#0f1115', surface: '#1b1e24', ink: '#f2f3f5', muted: '#9aa1ad', line: '#2c3038' },
}

const rgb = (hex: string) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16))

export function mixColor(color: string, base: string, amount: number) {
  const under = rgb(base)
  const parts = rgb(color).map((part, index) => Math.round(part * amount + under[index] * (1 - amount)))
  return `#${parts.map((part) => part.toString(16).padStart(2, '0')).join('')}`
}

const key = (userId: number) => `apexpulse-report-style-${userId}`

function slug(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [])

export function reportFileName(event: EventBrief) {
  return `apexpulse-${event.season}-r${String(event.round).padStart(2, '0')}-${slug(event.name)}.pdf`
}

export function reportSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function loadReportStyle(userId: number): ReportStyle | null {
  try {
    const value = JSON.parse(localStorage.getItem(key(userId)) ?? 'null') as Partial<ReportStyle> | null
    if (!value || (value.theme !== 'light' && value.theme !== 'dark')) {
      return null
    }
    return {
      theme: value.theme,
      accent: typeof value.accent === 'string' ? value.accent : null,
      color: typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : null,
      drivers: strings(value.drivers),
      teams: strings(value.teams),
      analytics: value.analytics !== false,
      date: value.date !== false,
    }
  } catch {
    return null
  }
}

export function saveReportStyle(userId: number, style: ReportStyle) {
  try {
    localStorage.setItem(key(userId), JSON.stringify(style))
  } catch {
    return
  }
}

export function defaultReportStyle(theme: Theme, user: User, favourites: Favorites | null): ReportStyle {
  return {
    theme,
    accent: user.theme?.id ?? null,
    color: user.theme?.color ?? null,
    drivers: favourites?.drivers ?? [],
    teams: favourites?.constructors ?? [],
    analytics: true,
    date: true,
  }
}

export function styledReportUrl(url: string, style: ReportStyle) {
  const params = new URLSearchParams()
  if (style.theme === 'dark') {
    params.set('theme', 'dark')
  }
  if (style.accent) {
    params.set('accent', style.accent)
  }
  if (style.drivers.length) {
    params.set('drivers', style.drivers.join(','))
  }
  if (style.teams.length) {
    params.set('teams', style.teams.join(','))
  }
  if (!style.analytics) {
    params.set('analytics', '0')
  }
  if (!style.date) {
    params.set('date', '0')
  }
  const query = params.toString()
  return query ? `${url}?${query}` : url
}

export async function downloadReport(url: string, event: EventBrief) {
  const { data } = await api.get<Blob>(url, { responseType: 'blob' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(data)
  link.download = reportFileName(event)
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
