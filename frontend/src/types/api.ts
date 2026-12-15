export type User = {
  id: number
  email: string
  name: string
  timezone: string
  consent_at: string | null
  date_joined: string
  is_premium: boolean
  theme: ConstructorBrief | null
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

export type RaceReport = {
  event: EventBrief
  status: 'READY' | 'FAILED'
  size: number
  generated_at: string
  pdf_url: string
}

export type Finisher = { driver: DriverBrief; constructor: ConstructorBrief }

export type SeasonEventStatus = 'finished' | 'next' | 'upcoming' | 'cancelled'

export type SeasonEvent = EventHeader & {
  status: SeasonEventStatus
  sprint: boolean
  race_start: string | null
  podium: Finisher[]
  pole: Finisher | null
  telemetry: boolean
}

export type SeasonsResponse = { seasons: number[] }

export type SeasonEventsResponse = { season: number; events: SeasonEvent[] }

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
  telemetry: 'ready' | 'pending' | 'missing' | null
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

export type Interruption = {
  kind: 'SAFETY_CAR' | 'VSC' | 'RED_FLAG'
  lap: number | null
  started_at: string
  ended_at: string | null
}

export type RaceControlResponse = {
  event: EventBrief
  sessions: SessionBrief[]
  session: SessionBrief | null
  messages: RaceControlMessage[]
  interruptions: Interruption[]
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

export type DriverLine = { driver: DriverBrief; constructor: ConstructorBrief | null }

export type PaceData = {
  laps: number[]
  drivers: (DriverLine & { times: (number | null)[]; pit_laps: number[] })[]
  zones: { kind: Interruption['kind']; from_lap: number | null; to_lap: number }[]
}

export type TelemetryPoint = { t: number; speed: number | null; throttle: number | null; brake: number | null }

export type TelemetryData = {
  lap: number
  drivers: (DriverLine & { lap_time_ms: number | null; points: TelemetryPoint[] })[]
}

export type Stint = {
  number: number
  compound: string
  lap_start: number
  lap_end: number | null
  tyre_age_at_start: number | null
}

export type StrategyData = {
  drivers: (DriverLine & {
    position: number | null
    stints: Stint[]
    pit_stops: { lap: number; duration_s: number | null; tyre_change: boolean }[]
    red_flag_stops: { lap: number; duration_s: number | null; parked: boolean; tyre_change: boolean }[]
  })[]
}

export type OverviewData = {
  start_finish: (DriverLine & {
    grid: number | null
    position: number | null
    position_text: string
    gained: number | null
  })[]
  numbers: {
    laps: number | null
    winner: DriverBrief | null
    fastest_lap: { driver: DriverBrief; ms: number; lap: number | null } | null
    pit_stops: number
    safety_cars: number
    virtual_safety_cars: number
    red_flags: number
    retirements: number
  }
  weather: {
    air: { min: number; max: number } | null
    track: { min: number; max: number } | null
    humidity: number | null
    rain: boolean
  }
}

export type Plan = {
  code: string
  name: string
  price_cents: number
  currency: string
  interval: 'month'
}

export type Checkout = {
  order_id: string
  checkout: { url: string }
}

export type SubscriptionStatus = 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED'

export type Subscription = {
  plan: Plan
  status: SubscriptionStatus
  started_at: string
  next_charge_at: string | null
  cancelled_at: string | null
  is_active: boolean
}

export type SubscriptionInfo = {
  is_premium: boolean
  subscription: Subscription | null
}

export type Payment = {
  id: number
  order_id: string
  plan: string
  amount_cents: number
  currency: string
  status: 'CREATED' | 'PROCESSING' | 'SUCCESS' | 'FAILURE'
  created_at: string
  paid_at: string | null
}

export type DriverRow = {
  driver: DriverBrief
  constructor: ConstructorBrief | null
  position: number | null
  points: number
  favourite: boolean
}

export type DriversResponse = { season: number; drivers: DriverRow[] }

export type ConstructorRow = {
  constructor: ConstructorBrief
  position: number | null
  points: number
  drivers: DriverBrief[]
  favourite: boolean
}

export type ConstructorsResponse = { season: number; constructors: ConstructorRow[] }

export type HeadToHead = {
  points: [number, number]
  wins: [number, number]
  qualifying: [number, number]
  finish: [number, number]
}

export type RivalrySide = {
  driver?: DriverBrief
  constructor: ConstructorBrief | null
  position: number | null
  points: number
}

export type Rivalry = {
  kind: 'drivers' | 'teams'
  season: number
  rounds: { from: number; to: number } | null
  head_to_head: HeadToHead
  by_round: { round: number; event: { id: number; name: string }; a: number; b: number; gap: number; total: number }[]
  a: RivalrySide
  b: RivalrySide
  suggestions?: { teammate: DriverBrief | null; leader: DriverBrief | null }
}

export type DashboardKind = 'NEXT_SESSION' | 'LATEST_REPORT' | 'FAV_DRIVERS' | 'RIVALRY'

export type FavouriteDriverBlock = {
  driver: DriverBrief
  constructor: ConstructorBrief | null
  position: number | null
  points: number
  last_race: { event: EventBrief; position: number | null; position_text: string } | null
  progress: { round: number; total: number }[]
}

export type DashboardData = {
  NEXT_SESSION: { series: Series; event: EventBrief; session: EventSession } | null
  LATEST_REPORT: { event: EventBrief; pdf_url: string | null } | null
  FAV_DRIVERS: { season: number; drivers: FavouriteDriverBlock[] } | null
  RIVALRY: Omit<Rivalry, 'by_round' | 'suggestions'> | null
}

export type DashboardBlock = {
  [K in DashboardKind]: { kind: K; is_visible: boolean; data: DashboardData[K] }
}[DashboardKind]

export type DriverStats = {
  season: number
  driver: DriverBrief
  stats: DriverPage['stats']
  progress: { round: number; event: { id: number; name: string }; points: number; total: number; position: number }[]
  career: {
    seasons: number
    wins: number
    titles: number
    by_season: { season: number; team: string; position: number | null; points: number; wins: number }[]
  }
}
