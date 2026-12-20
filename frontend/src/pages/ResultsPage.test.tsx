import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  ferrari,
  freeUser,
  leclerc,
  mclaren,
  norris,
  premiumUser,
  race,
  raceEvent,
  resultRow,
  sessions,
} from '../test/data'
import { renderApp, signInAs } from '../test/render'
import { server } from '../test/server'
import type { ResultsResponse } from '../types/api'

const qualifying: ResultsResponse = {
  ...race,
  session: sessions[1],
  results: [
    resultRow(norris, mclaren, { position: 1, position_text: '1', laps: 21, best_lap_ms: 82207 }),
    resultRow(leclerc, ferrari, { position: 2, position_text: '2', laps: 20, best_lap_ms: 82416, favourite: true }),
  ],
}

let asked: (string | null)[] = []

beforeEach(() => {
  asked = []
  server.use(
    http.get('/api/f1/events/24/results/', ({ request }) => {
      const session = new URL(request.url).searchParams.get('session')
      asked.push(session)
      return HttpResponse.json(session === 'QUALIFYING' ? qualifying : race)
    }),
    http.get('/api/f1/events/24/race-control/', () =>
      HttpResponse.json({ event: raceEvent, sessions, session: sessions[0], messages: [], interruptions: [] }),
    ),
  )
})

describe('Race results', () => {
  it('shows the classification and switches to qualifying', async () => {
    signInAs(freeUser)
    const { router, user } = renderApp('/results/24')

    expect(await screen.findByRole('heading', { level: 1, name: 'Abu Dhabi Grand Prix' })).toBeInTheDocument()

    const table = within(screen.getByRole('table'))
    expect(table.getAllByRole('link', { name: /^(Charles|Lando|Lewis)/ }).map((link) => link.textContent)).toEqual([
      'Charles Leclerc',
      'Lando Norris',
      'Lewis Hamilton',
    ])
    expect(table.getByText('1:26.725')).toBeInTheDocument()
    expect(table.getByText('+12.594')).toBeInTheDocument()
    expect(table.getByText('Retired')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Race' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('link', { name: 'Open analytics' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Race report' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Qualifying' }))

    expect(await screen.findByText('1:22.207')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?session=QUALIFYING')
    expect(asked).toEqual([null, 'QUALIFYING'])
  })

  it('links a Premium account to analytics and the race report', async () => {
    signInAs(premiumUser)
    renderApp('/results/24')

    expect(await screen.findByRole('link', { name: 'Open analytics' })).toHaveAttribute('href', '/analytics/24')
    expect(await screen.findByRole('button', { name: 'Race report' })).toBeInTheDocument()
  })

  it('says when the round is not in the calendar', async () => {
    signInAs(freeUser)
    server.use(
      http.get('/api/f1/events/24/results/', () =>
        HttpResponse.json({ detail: 'Not found.', code: 'not_found' }, { status: 404 }),
      ),
    )
    renderApp('/results/24')

    expect(await screen.findByRole('heading', { name: 'Results not found' })).toBeInTheDocument()
  })
})
