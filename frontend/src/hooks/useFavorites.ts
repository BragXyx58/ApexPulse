import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { useAuth } from '../auth/useAuth'

type State = { userId: number | null; series: string[] }

export function useFavorites() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [state, setState] = useState<State | null>(null)

  useEffect(() => {
    if (userId === null) {
      return
    }
    let active = true
    api
      .get<{ series: string[] }>('/me/favorites/')
      .then(({ data }) => active && setState({ userId, series: data.series }))
      .catch(() => active && setState({ userId, series: [] }))
    return () => {
      active = false
    }
  }, [userId])

  if (userId === null) {
    return { favorites: [], ready: true }
  }
  const loaded = state?.userId === userId
  return { favorites: loaded ? state.series : [], ready: loaded }
}
