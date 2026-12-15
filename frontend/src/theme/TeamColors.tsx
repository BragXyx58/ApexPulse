import { useEffect } from 'react'
import { useAuth } from '../auth/useAuth'
import { applyTeam } from '../lib/team'

export default function TeamColors() {
  const { user, ready } = useAuth()
  const id = user?.theme?.id ?? null
  const color = user?.theme?.color ?? null

  useEffect(() => {
    if (ready) {
      applyTeam(id, color)
    }
  }, [ready, id, color])

  return null
}
