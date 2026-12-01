import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { CalendarEvent } from '../types/api'

type Query = { from: string; to: string; series?: string[] }

type State = { key: string; events: CalendarEvent[]; failed: boolean }

export function useCalendar(query: Query | null) {
  const key = query ? `${query.from}|${query.to}|${query.series?.join(',') ?? ''}` : ''
  const [state, setState] = useState<State>({ key: '', events: [], failed: false })

  useEffect(() => {
    if (!key) {
      return
    }
    const [from, to, series] = key.split('|')
    const controller = new AbortController()
    api
      .get<CalendarEvent[]>('/calendar/', {
        params: { from, to, ...(series ? { series } : {}) },
        signal: controller.signal,
      })
      .then(({ data }) => setState({ key, events: data, failed: false }))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({ key, events: [], failed: Boolean(error) })
        }
      })
    return () => controller.abort()
  }, [key])

  return {
    events: state.key === key ? state.events : [],
    loading: Boolean(key) && state.key !== key,
    failed: state.key === key && state.failed,
  }
}
