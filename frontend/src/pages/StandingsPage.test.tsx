import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { ferrari, freeUser, hamilton, leclerc, mclaren, norris } from '../test/data'
import { renderApp, signInAs } from '../test/render'
import { server } from '../test/server'

const event = {
  id: 5,
  name: 'Japanese Grand Prix',
  season: 2026,
  round: 3,
  start_date: '2026-03-27',
  end_date: '2026-03-29',
}

const driverStandings = {
  season: 2026,
  rounds: 24,
  event,
  champion: null,
  standings: [
    { position: 1, driver: norris, constructor: mclaren, points: 68, wins: 2, favourite: false },
    { position: 2, driver: leclerc, constructor: ferrari, points: 43, wins: 1, favourite: true },
    { position: 3, driver: hamilton, constructor: ferrari, points: 30.5, wins: 0, favourite: false },
  ],
}

const teamStandings = {
  season: 2026,
  rounds: 24,
  event,
  champion: null,
  standings: [
    { position: 1, constructor: mclaren, points: 100, wins: 2, favourite: false },
    { position: 2, constructor: ferrari, points: 73.5, wins: 1, favourite: true },
  ],
}

describe('Standings', () => {
  it('lists drivers and teams after the last round', async () => {
    const seasons: (string | null)[] = []
    signInAs(freeUser)
    server.use(
      http.get('/api/f1/standings/drivers/', ({ request }) => {
        seasons.push(new URL(request.url).searchParams.get('season'))
        return HttpResponse.json(driverStandings)
      }),
      http.get('/api/f1/standings/constructors/', () => HttpResponse.json(teamStandings)),
    )
    renderApp('/standings?season=2026')

    expect(await screen.findByRole('heading', { name: '2026 standings' })).toBeInTheDocument()
    expect(screen.getByText('After round 3 of 24, Japanese')).toBeInTheDocument()
    expect(seasons).toEqual(['2026'])

    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(rows.map((row) => row.textContent)).toEqual([
      '1Lando NorrisMcLaren268',
      '2Charles LeclercFerrari143',
      '3Lewis HamiltonFerrari030.5',
    ])
    expect(within(rows[1]).getByRole('link', { name: 'Charles Leclerc' })).toHaveAttribute('href', '/drivers/leclerc')

    const teams = within(screen.getByRole('heading', { name: 'Constructors' }).closest('section')!)
    expect(teams.getByRole('link', { name: /Ferrari/ })).toHaveAttribute('href', '/teams/ferrari')
    expect(screen.getByRole('heading', { name: "Constructors' title is still open" })).toBeInTheDocument()
  })

  it('waits for the first race of the season', async () => {
    signInAs(freeUser)
    renderApp('/standings')

    expect(await screen.findByText('The championship starts after the first race of the season.')).toBeInTheDocument()
  })

  it('says so when the standings cannot be loaded', async () => {
    signInAs(freeUser)
    server.use(http.get('/api/f1/standings/constructors/', () => HttpResponse.error()))
    renderApp('/standings')

    expect(await screen.findByText('Standings are not available right now. Try again in a moment.')).toBeInTheDocument()
  })
})
