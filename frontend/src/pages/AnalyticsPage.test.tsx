import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { drawn } from '../test/charts'
import { ferrari, hamilton, leclerc, mclaren, norris, premiumUser, race, raceEvent, sessions } from '../test/data'
import { renderApp, signInAs } from '../test/render'
import { server } from '../test/server'
import type { OverviewData, PaceData, StrategyData, TelemetryData } from '../types/api'

const overview: OverviewData = {
  start_finish: [
    { driver: leclerc, constructor: ferrari, grid: 2, position: 1, position_text: '1', gained: 1 },
    { driver: norris, constructor: mclaren, grid: 1, position: 2, position_text: '2', gained: -1 },
    { driver: hamilton, constructor: ferrari, grid: 5, position: null, position_text: 'R', gained: null },
  ],
  numbers: {
    laps: 58,
    winner: leclerc,
    fastest_lap: { driver: leclerc, ms: 86725, lap: 44 },
    pit_stops: 4,
    safety_cars: 1,
    virtual_safety_cars: 0,
    red_flags: 0,
    retirements: 1,
  },
  weather: { air: { min: 24.1, max: 26.3 }, track: { min: 29, max: 33.5 }, humidity: 61, rain: false },
}

const strategy: StrategyData = {
  drivers: [
    {
      driver: leclerc,
      constructor: ferrari,
      position: 1,
      stints: [
        { number: 1, compound: 'MEDIUM', lap_start: 1, lap_end: 24, tyre_age_at_start: 0 },
        { number: 2, compound: 'HARD', lap_start: 25, lap_end: 58, tyre_age_at_start: 0 },
      ],
      pit_stops: [{ lap: 24, duration_s: 2.4, tyre_change: true }],
      red_flag_stops: [],
    },
  ],
}

const pace: PaceData = {
  laps: [1, 2, 3],
  drivers: [
    { driver: leclerc, constructor: ferrari, times: [91000, 87200, 86900], pit_laps: [] },
    { driver: norris, constructor: mclaren, times: [90500, 87400, 87000], pit_laps: [] },
    { driver: hamilton, constructor: ferrari, times: [92000, 88000, 87900], pit_laps: [] },
  ],
  zones: [],
}

const telemetry = (driver: typeof leclerc, team: typeof ferrari): TelemetryData => ({
  lap: 44,
  drivers: [
    {
      driver,
      constructor: team,
      lap_time_ms: 86725,
      points: [
        { t: 0, speed: 280, throttle: 100, brake: 0 },
        { t: 1.5, speed: 120, throttle: 0, brake: 1 },
      ],
    },
  ],
})

let paceAsked: (string | null)[] = []

beforeEach(() => {
  paceAsked = []
  signInAs(premiumUser)
  server.use(
    http.get('/api/f1/events/24/results/', () => HttpResponse.json(race)),
    http.get('/api/f1/events/24/race-control/', () =>
      HttpResponse.json({
        event: raceEvent,
        sessions,
        session: sessions[0],
        messages: [
          {
            date: null,
            lap: 12,
            category: 'SafetyCar',
            flag: null,
            driver_number: null,
            message: 'SAFETY CAR DEPLOYED',
          },
        ],
        interruptions: [
          { kind: 'SAFETY_CAR', lap: 12, started_at: '2026-12-06T13:25:00Z', ended_at: '2026-12-06T13:31:00Z' },
        ],
      }),
    ),
    http.get('/api/f1/sessions/241/overview/', () => HttpResponse.json(overview)),
    http.get('/api/f1/sessions/241/strategy/', () => HttpResponse.json(strategy)),
    http.get('/api/f1/sessions/241/pace/', ({ request }) => {
      paceAsked.push(new URL(request.url).searchParams.get('drivers'))
      return HttpResponse.json(pace)
    }),
    http.get('/api/f1/sessions/241/telemetry/', ({ request }) =>
      HttpResponse.json(
        new URL(request.url).searchParams.get('drivers') === 'norris'
          ? telemetry(norris, mclaren)
          : telemetry(leclerc, ferrari),
      ),
    ),
  )
})

describe('Race analytics', () => {
  it('opens the last race for Premium', async () => {
    server.use(
      http.get('/api/f1/standings/drivers/', () =>
        HttpResponse.json({ season: 2026, rounds: 24, event: raceEvent, champion: null, standings: [] }),
      ),
    )
    const { router } = renderApp('/analytics')

    expect(await screen.findByRole('heading', { level: 1, name: 'Abu Dhabi Grand Prix' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/analytics/24')
  })

  it('puts every chart and card of the race on one page', async () => {
    renderApp('/analytics/24')

    expect(await screen.findByText('58 laps', { exact: false })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Tyre stints' })).toBeInTheDocument()
    for (const name of [
      'Race pace',
      'Lap telemetry',
      'Pit stops',
      'Grid to finish',
      'Weather during the race',
      'Race control',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    }

    const kpis = within(screen.getByText('Winner').closest('div')!.parentElement!)
    expect(kpis.getByText('LEC')).toBeInTheDocument()
    expect(kpis.getByText('1:26.725')).toBeInTheDocument()
    expect(screen.getByText('SAFETY CAR DEPLOYED')).toBeInTheDocument()

    expect(await screen.findAllByRole('img')).not.toHaveLength(0)
    expect(paceAsked).toEqual(['leclerc,norris'])
    expect(drawn.some((chart) => chart.data.datasets.some((set) => set.label === 'NOR'))).toBe(true)
  })

  it('explains a race without lap data', async () => {
    server.use(http.get('/api/f1/events/24/results/', () => HttpResponse.json({ ...race, telemetry: 'missing' })))
    renderApp('/analytics/24')

    expect(await screen.findByRole('heading', { name: 'No analytics for this race' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open results' })).toHaveAttribute('href', '/results/24')
    expect(paceAsked).toEqual([])
  })
})
