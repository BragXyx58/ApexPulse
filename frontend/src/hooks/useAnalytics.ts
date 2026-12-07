import { useEffect, useState } from 'react'
import { api, apiError } from '../api/client'
import type { ApiError } from '../types/api'

const POLL_MS = 2000

type State<T> = { key: string; data: T | null; pending: boolean; error: ApiError | null }

export function useAnalytics<T>(url: string | null, params: Record<string, string | null | undefined> = {}) {
  const query = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])),
  ).toString()
  const key = url ? (query ? `${url}?${query}` : url) : ''
  const [state, setState] = useState<State<T>>({ key: '', data: null, pending: false, error: null })
  const [attempt, setAttempt] = useState(0)
  const stateKey = `${key}|${attempt}`

  useEffect(() => {
    if (!key) {
      return
    }
    const controller = new AbortController()
    let timer = 0
    const load = () => {
      api
        .get<{ status?: string; data?: T }>(key, { signal: controller.signal })
        .then(({ data, status }) => {
          if (status === 202) {
            setState({ key: stateKey, data: null, pending: true, error: null })
            timer = window.setTimeout(load, POLL_MS)
            return
          }
          const result = data.status === 'ready' && data.data ? data.data : (data as T)
          setState({ key: stateKey, data: result, pending: false, error: null })
        })
        .catch((error) => {
          if (!controller.signal.aborted) {
            setState({ key: stateKey, data: null, pending: false, error: apiError(error) })
          }
        })
    }
    load()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [key, stateKey])

  const current = state.key === stateKey ? state : null
  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: Boolean(key) && (!current || current.pending),
    retry: () => setAttempt((value) => value + 1),
  }
}
