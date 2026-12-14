import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '../api/client'
import { clearTokens, getTokens, onTokensChange, setTokens } from '../api/tokens'
import type { Tokens, User } from '../types/api'
import { AuthContext, type SignUpData } from './context'

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(() => !getTokens())

  useEffect(() => {
    if (!getTokens()) {
      return
    }
    api
      .get<User>('/me/')
      .then(({ data }) => setUser(data))
      .catch(() => clearTokens())
      .finally(() => setReady(true))
  }, [])

  useEffect(
    () =>
      onTokensChange(() => {
        if (!getTokens()) {
          setUser(null)
        }
      }),
    [],
  )

  const signIn = useCallback(async (email: string, password: string) => {
    const { data } = await api.post<Tokens>('/auth/token/', { email, password })
    setTokens(data)
    const me = await api.get<User>('/me/')
    setUser(me.data)
  }, [])

  const signUp = useCallback(async (payload: SignUpData) => {
    const { data } = await api.post<Tokens & { user: User }>('/auth/register/', payload)
    setTokens({ access: data.access, refresh: data.refresh })
    setUser(data.user)
  }, [])

  const refreshUser = useCallback(async () => {
    if (!getTokens()) {
      return null
    }
    const { data } = await api.get<User>('/me/')
    setUser(data)
    return data
  }, [])

  const signOut = useCallback(async () => {
    const tokens = getTokens()
    if (tokens) {
      await api.post('/auth/logout/', { refresh: tokens.refresh }).catch(() => undefined)
    }
    clearTokens()
  }, [])

  const value = useMemo(
    () => ({ user, ready, signIn, signUp, signOut, setUser, refreshUser }),
    [user, ready, signIn, signUp, signOut, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
