import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { EventDetail } from '../types/api'

type State = { id: string; event: EventDetail | null; missing: boolean }

export function useEvent(id: string | undefined) {
  const [state, setState] = useState<State | null>(null)

  useEffect(() => {
    if (!id) {
      return
    }
    const controller = new AbortController()
    api
      .get<EventDetail>(`/events/${id}/`, { signal: controller.signal })
      .then(({ data }) => setState({ id, event: data, missing: false }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ id, event: null, missing: true })
        }
      })
    return () => controller.abort()
  }, [id])

  const current = state?.id === id ? state : null
  return { event: current?.event ?? null, missing: !id || Boolean(current?.missing), loading: Boolean(id) && !current }
}
