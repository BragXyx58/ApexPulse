import { useEffect, useState } from 'react'
import { api, apiError } from '../api/client'
import type { ApiError } from '../types/api'

type State<T> = { key: string; data: T | null; error: ApiError | null }

export function useApi<T>(url: string | null, params: Record<string, string | null | undefined> = {}) {
  const query = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])),
  ).toString()
  const key = url ? (query ? `${url}?${query}` : url) : ''
  const [state, setState] = useState<State<T>>({ key: '', data: null, error: null })

  useEffect(() => {
    if (!key) {
      return
    }
    const controller = new AbortController()
    api
      .get<T>(key, { signal: controller.signal })
      .then(({ data }) => setState({ key, data, error: null }))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({ key, data: null, error: apiError(error) })
        }
      })
    return () => controller.abort()
  }, [key])

  const current = state.key === key ? state : null
  return { data: current?.data ?? null, error: current?.error ?? null, loading: Boolean(key) && !current }
}
