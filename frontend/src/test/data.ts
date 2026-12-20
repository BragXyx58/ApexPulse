import type {
  CalendarEvent,
  ConstructorBrief,
  ConstructorsResponse,
  DriverBrief,
  DriversResponse,
  Favorites,
  Payment,
  Plan,
  RaceReport,
  ResultRow,
  ResultsResponse,
  Rivalry,
  Series,
  Subscription,
  User,
} from '../types/api'

export const series: Series[] = [
  ['f1', 'Formula 1', '#e10600'],
  ['motogp', 'MotoGP', '#ff6b00'],
  ['wec', 'FIA World Endurance Championship', '#0055a4'],
  ['wsbk', 'World Superbike', '#c8102e'],
  ['dtm', 'DTM', '#1e5bc6'],
  ['imsa', 'IMSA SportsCar Championship', '#d40f2a'],
  ['indycar', 'IndyCar Series', '#0072ce'],
  ['gtwc', 'GT World Challenge Europe', '#ffcc00'],
].map(([code, name, color]) => ({ code, name, color, logo_url: '' }))

export const ferrari: ConstructorBrief = { id: 'ferrari', name: 'Ferrari', color: '#e8002d' }
export const mclaren: ConstructorBrief = { id: 'mclaren', name: 'McLaren', color: '#ff8000' }

const driver = (id: string, code: string, number: number, first: string, last: string): DriverBrief => ({
  id,
  code,
  number,
  first_name: first,
  last_name: last,
  headshot_url: '',
})

export const leclerc = driver('leclerc', 'LEC', 16, 'Charles', 'Leclerc')
export const hamilton = driver('hamilton', 'HAM', 44, 'Lewis', 'Hamilton')
export const norris = driver('norris', 'NOR', 4, 'Lando', 'Norris')

export const freeUser: User = {
  id: 1,
  email: 'example1@gmail.com',
  name: '',
  timezone: 'Europe/Prague',
  consent_at: '2026-11-01T10:00:00Z',
  date_joined: '2026-11-01T10:00:00Z',
  is_premium: false,
  theme: null,
}

export const premiumUser: User = { ...freeUser, id: 2, email: 'example2@gmail.com', is_premium: true, theme: ferrari }

export const favorites: Favorites = { series: ['f1', 'motogp'], drivers: ['leclerc'], constructors: ['ferrari'] }

export const events: CalendarEvent[] = [
  {
    id: 2,
    series: 'f1',
    name: 'Chinese Grand Prix',
    season: 2026,
    round: 2,
    start_date: '2026-03-13',
    end_date: '2026-03-15',
    is_cancelled: false,
    circuit: { name: 'Shanghai International Circuit', locality: 'Shanghai', country: 'China' },
    sessions: [
      { id: 21, type: 'QUALIFYING', name: 'Qualifying', start_time: '2026-03-14T07:00:00Z', is_tba: false },
      { id: 22, type: 'RACE', name: 'Race', start_time: '2026-03-15T07:00:00Z', is_tba: false },
    ],
  },
  {
    id: 3,
    series: 'motogp',
    name: 'Grand Prix of Thailand',
    season: 2026,
    round: 1,
    start_date: '2026-03-06',
    end_date: '2026-03-08',
    is_cancelled: false,
    circuit: { name: 'Chang International Circuit', locality: 'Buriram', country: 'Thailand' },
    sessions: [{ id: 31, type: 'RACE', name: 'Race', start_time: '2026-03-08T08:00:00Z', is_tba: false }],
  },
  {
    id: 4,
    series: 'wec',
    name: 'Qatar 1812 km',
    season: 2026,
    round: 1,
    start_date: '2026-03-26',
    end_date: '2026-03-28',
    is_cancelled: false,
    circuit: { name: 'Lusail International Circuit', locality: 'Lusail', country: 'Qatar' },
    sessions: [{ id: 41, type: 'RACE', name: 'Race', start_time: '2026-03-28T08:00:00Z', is_tba: false }],
  },
]

export const premiumPlan: Plan = {
  code: 'premium_monthly',
  name: 'Premium',
  price_cents: 299,
  currency: 'USD',
  interval: 'month',
}

export const subscription: Subscription = {
  plan: premiumPlan,
  status: 'ACTIVE',
  started_at: '2026-12-01T10:00:00Z',
  next_charge_at: '2027-01-01T10:00:00Z',
  cancelled_at: null,
  is_active: true,
}

export const payments: Payment[] = [
  {
    id: 7,
    order_id: 'ap-7',
    plan: 'premium_monthly',
    amount_cents: 299,
    currency: 'USD',
    status: 'SUCCESS',
    created_at: '2026-12-01T10:00:00Z',
    paid_at: '2026-12-01T10:01:00Z',
  },
]

export const drivers: DriversResponse = {
  season: 2026,
  drivers: [
    { driver: norris, constructor: mclaren, position: 1, points: 410, favourite: false },
    { driver: leclerc, constructor: ferrari, position: 2, points: 356, favourite: true },
    { driver: hamilton, constructor: ferrari, position: 5, points: 241, favourite: false },
  ],
}

export const constructors: ConstructorsResponse = {
  season: 2026,
  constructors: [
    { constructor: mclaren, position: 1, points: 702, drivers: [norris], favourite: false },
    { constructor: ferrari, position: 2, points: 597, drivers: [leclerc, hamilton], favourite: true },
  ],
}

export const reports: RaceReport[] = [
  {
    event: {
      id: 24,
      name: 'Abu Dhabi Grand Prix',
      season: 2026,
      round: 24,
      start_date: '2026-12-04',
      end_date: '2026-12-06',
    },
    status: 'READY',
    size: 412_000,
    generated_at: '2026-12-06T18:00:00Z',
    pdf_url: '/reports/24/pdf/',
  },
]

export const rivalry: Rivalry = {
  kind: 'drivers',
  season: 2026,
  rounds: { from: 1, to: 3 },
  head_to_head: { points: [43, 30], wins: [1, 0], qualifying: [2, 1], finish: [2, 1] },
  by_round: [
    { round: 1, event: { id: 1, name: 'Australian Grand Prix' }, a: 18, b: 12, gap: 6, total: 6 },
    { round: 2, event: { id: 2, name: 'Chinese Grand Prix' }, a: 0, b: 15, gap: -15, total: -9 },
    { round: 3, event: { id: 5, name: 'Japanese Grand Prix' }, a: 25, b: 3, gap: 22, total: 13 },
  ],
  a: { driver: leclerc, constructor: ferrari, position: 2, points: 43 },
  b: { driver: hamilton, constructor: ferrari, position: 5, points: 30 },
  suggestions: { teammate: hamilton, leader: norris },
}

export const raceEvent = {
  ...reports[0].event,
  circuit: { name: 'Yas Marina Circuit', locality: 'Abu Dhabi', country: 'UAE' },
}

export const resultRow = (
  driver: ResultRow['driver'],
  team: ResultRow['constructor'],
  values: Omit<Partial<ResultRow>, 'driver' | 'constructor'>,
): ResultRow => ({
  position: null,
  position_text: 'R',
  driver,
  constructor: team,
  grid: null,
  laps: 58,
  points: 0,
  status: 'Finished',
  time: '',
  best_lap_ms: null,
  fastest_lap: false,
  favourite: false,
  ...values,
})

export const sessions = [
  { id: 241, type: 'RACE', name: 'Race', start_time: '2026-12-06T13:00:00Z' },
  { id: 240, type: 'QUALIFYING', name: 'Qualifying', start_time: '2026-12-05T14:00:00Z' },
]

export const race: ResultsResponse = {
  event: raceEvent,
  previous: null,
  next: null,
  sessions,
  session: sessions[0],
  telemetry: 'ready',
  results: [
    resultRow(leclerc, ferrari, {
      position: 1,
      position_text: '1',
      grid: 2,
      points: 25,
      time: '1:26:07.469',
      best_lap_ms: 86725,
      fastest_lap: true,
      favourite: true,
    }),
    resultRow(norris, mclaren, {
      position: 2,
      position_text: '2',
      grid: 1,
      points: 18,
      time: '+12.594',
      best_lap_ms: 87100,
    }),
    resultRow(hamilton, ferrari, { position: null, position_text: 'R', grid: 5, laps: 31, status: 'Retired' }),
  ],
}
