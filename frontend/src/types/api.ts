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

export type EventSession = {
  id: number
  type: string
  name: string
  start_time: string | null
  is_tba: boolean
}

export type Circuit = {
  name: string
  locality: string
  country: string
}

export type CalendarEvent = {
  id: number
  series: string
  name: string
  season: number
  round: number
  start_date: string
  end_date: string
  is_cancelled: boolean
  circuit: Circuit | null
  sessions: EventSession[]
}

export type EventDetail = Omit<CalendarEvent, 'series'> & { series: Series }

export type SearchResult = Omit<CalendarEvent, 'round' | 'is_cancelled' | 'sessions'>

export type DriverBrief = {
  id: string
  code: string
  number: number | null
  first_name: string
  last_name: string
  headshot_url: string
}

export type ConstructorBrief = {
  id: string
  name: string
  color: string
}

export type SearchResponse = {
  events: SearchResult[]
  drivers: DriverBrief[]
  constructors: ConstructorBrief[]
}
