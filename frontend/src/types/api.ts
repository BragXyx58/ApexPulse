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

export type Favorites = {
  series: string[]
  drivers: string[]
  constructors: string[]
}

export type EventBrief = {
  id: number
  name: string
  season: number
  round: number
  start_date: string
  end_date: string
}

export type EventHeader = EventBrief & { circuit: Circuit | null }

export type SessionBrief = {
  id: number
  type: string
  name: string
  start_time: string | null
}

export type ResultRow = {
  position: number | null
  position_text: string
  driver: DriverBrief
  constructor: ConstructorBrief
  grid: number | null
  laps: number | null
  points: number
  status: string
  time: string
  best_lap_ms: number | null
  fastest_lap: boolean
  favourite: boolean
}

export type ResultsResponse = {
  event: EventHeader
  previous: EventHeader | null
  next: EventHeader | null
  sessions: SessionBrief[]
  session: SessionBrief | null
  results: ResultRow[]
}

export type RaceControlMessage = {
  date: string | null
  lap: number | null
  category: string | null
  flag: string | null
  driver_number: number | null
  message: string
}

export type RaceControlResponse = {
  event: EventBrief
  sessions: SessionBrief[]
  session: SessionBrief | null
  messages: RaceControlMessage[]
}

export type DriverStanding = {
  position: number
  driver: DriverBrief
  constructor: ConstructorBrief | null
  points: number
  wins: number
  favourite: boolean
}

export type ConstructorStanding = {
  position: number
  constructor: ConstructorBrief
  points: number
  wins: number
  favourite: boolean
}

export type Champion = {
  driver?: DriverBrief
  constructor?: ConstructorBrief
  points: number
  round: number
  points_left: number
  rounds_left: number
  runner_up: { driver?: DriverBrief; constructor?: ConstructorBrief; points: number } | null
  decided: { event: EventHeader; rounds_left: number }
}

export type StandingsResponse<T> = {
  season: number
  rounds: number
  event: EventHeader | null
  champion: Champion | null
  standings: T[]
}

export type DriverDetail = DriverBrief & { nationality: string; date_of_birth: string | null }

export type DriverRaceResult = {
  event: EventBrief
  session_type: string
  grid: number | null
  position: number | null
  position_text: string
  points: number
  status: string
}

export type DriverPage = {
  season: number
  driver: DriverDetail
  constructor: ConstructorBrief | null
  favourite: boolean
  stats: {
    position: number | null
    points: number
    wins: number
    podiums: number
    poles: number
    best_finish: number | null
    races: number
    dnfs: number
  }
  results: DriverRaceResult[]
}

export type ConstructorPage = {
  season: number
  constructor: ConstructorBrief & { nationality: string }
  favourite: boolean
  stats: { position: number | null; points: number; wins: number; podiums: number; poles: number }
  drivers: { driver: DriverBrief; points: number }[]
  results: { event: EventBrief; points: number; best_position: number | null }[]
}
