import { createContext } from 'react'
import type { User } from '../types/api'

export type SignUpData = {
  email: string
  password: string
  password_confirm: string
  timezone: string
  series: string[]
  consent: boolean
}

export type AuthState = {
  user: User | null
  ready: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (data: SignUpData) => Promise<void>
  signOut: () => Promise<void>
  setUser: (user: User) => void
  refreshUser: () => Promise<User | null>
}

export const AuthContext = createContext<AuthState | null>(null)
