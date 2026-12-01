export type User = {
  id: number
  email: string
  timezone: string
  consent_at: string | null
  date_joined: string
}

export type Tokens = {
  access: string
  refresh: string
}

export type ApiError = {
  detail: string
  code: string
  fields?: Record<string, string[]>
}

export type Series = {
  code: string
  name: string
  color: string
  logo_url: string
}
