import { useState } from 'react'
import { api, apiError } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { openCheckout } from '../lib/plans'
import type { ApiError, Checkout } from '../types/api'

export function useCheckout() {
  const { refreshUser } = useAuth()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  const start = async () => {
    setPending(true)
    setError(null)
    try {
      const { data } = await api.post<Checkout>('/billing/checkout/', { plan: 'premium_monthly' })
      openCheckout(data)
    } catch (err) {
      const problem = apiError(err)
      if (problem.code === 'already_premium') {
        await refreshUser()
      }
      setError(problem)
      setPending(false)
    }
  }

  return { start, pending, error }
}
