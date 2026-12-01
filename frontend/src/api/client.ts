import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { ApiError, Tokens } from '../types/api'
import { clearTokens, getTokens, setTokens } from './tokens'

export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api'

export const api = axios.create({ baseURL: API_URL })

api.interceptors.request.use((config) => {
  const tokens = getTokens()
  if (tokens && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${tokens.access}`
  }
  return config
})

let refreshing: Promise<string | null> | null = null

function refreshAccess() {
  const tokens = getTokens()
  if (!tokens) {
    return Promise.resolve(null)
  }
  refreshing ??= axios
    .post<Tokens>(`${API_URL}/auth/token/refresh/`, { refresh: tokens.refresh })
    .then(({ data }) => {
      setTokens({ access: data.access, refresh: data.refresh ?? tokens.refresh })
      return data.access
    })
    .catch(() => {
      const current = getTokens()
      if (current && current.refresh !== tokens.refresh) {
        return current.access
      }
      clearTokens()
      return null
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

type RetryConfig = InternalAxiosRequestConfig & { retried?: boolean }

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as RetryConfig | undefined
  if (error.response?.status !== 401 || !config || config.retried || !getTokens()) {
    return Promise.reject(error)
  }
  config.retried = true
  const access = await refreshAccess()
  if (!access) {
    return Promise.reject(error)
  }
  config.headers.Authorization = `Bearer ${access}`
  return api(config)
})

export function apiError(error: unknown): ApiError {
  if (axios.isAxiosError<ApiError>(error) && error.response?.data?.code) {
    return error.response.data
  }
  return { detail: 'Could not reach the server. Try again in a moment.', code: 'network_error' }
}
