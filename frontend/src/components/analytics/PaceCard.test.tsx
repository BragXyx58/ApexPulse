import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { lastChart } from '../../test/charts'
import { ferrari, hamilton, leclerc } from '../../test/data'
import { server } from '../../test/server'
import ThemeProvider from '../../theme/ThemeProvider'
import type { PaceData } from '../../types/api'
import PaceCard from './PaceCard'

const pace: PaceData = {
  laps: [1, 2, 3, 4, 5, 6, 7, 8],
  drivers: [
    {
      driver: hamilton,
      constructor: ferrari,
      times: [99000, 93000, 92800, 92900, 120000, 93500, 93200, 92700],
      pit_laps: [5],
    },
    {
      driver: leclerc,
      constructor: ferrari,
      times: [98000, 92600, 92500, 92100, 92400, 104000, 92300, 92200],
      pit_laps: [],
    },
  ],
  zones: [{ kind: 'SAFETY_CAR', from_lap: 6, to_lap: 6 }],
}

describe('Race pace chart', () => {
  it('gets clean laps in seconds and leaves out lap 1, pit laps and the safety car', async () => {
    let query = ''
    server.use(
      http.get('/api/f1/sessions/117/pace/', ({ request }) => {
        query = new URL(request.url).search
        return HttpResponse.json(pace)
      }),
    )
    render(
      <ThemeProvider>
        <PaceCard
          sessionId={117}
          drivers={pace.drivers}
          favourites={[]}
          selected={['leclerc', 'hamilton']}
          onSelect={vi.fn()}
        />
      </ThemeProvider>,
    )

    expect(await screen.findByText('1:32.100')).toBeInTheDocument()
    expect(query).toBe('?drivers=hamilton%2Cleclerc')

    const [first, second] = lastChart().data.datasets as {
      label: string
      data: { x: number; y: number | null }[]
      borderColor: string
      borderDash: number[]
      pointRadius: number[]
    }[]
    expect(first.label).toBe('LEC')
    expect(first.data.map((point) => point.y)).toEqual([null, 92.6, 92.5, 92.1, 92.4, null, null, 92.2])
    expect(first.pointRadius[3]).toBe(4.5)
    expect(first).toMatchObject({ borderColor: '#e8002d', borderDash: [] })

    expect(second.label).toBe('HAM')
    expect(second.data.map((point) => point.y)).toEqual([null, 93, 92.8, 92.9, null, null, null, 92.7])
    expect(second.borderDash).toEqual([5, 3])
    expect(screen.getByText(/on lap 4/)).toBeInTheDocument()
  })

  it('offers a retry when OpenF1 does not answer', async () => {
    let calls = 0
    server.use(
      http.get('/api/f1/sessions/117/pace/', () => {
        calls += 1
        return calls === 1
          ? HttpResponse.json(
              { detail: 'Race data is not available right now. Try again in a minute.', code: 'analytics_unavailable' },
              { status: 503 },
            )
          : HttpResponse.json(pace)
      }),
    )
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <PaceCard sessionId={117} drivers={pace.drivers} favourites={[]} selected={['leclerc']} onSelect={vi.fn()} />
      </ThemeProvider>,
    )

    expect(await screen.findByText('OpenF1 is not answering right now. Try again in a minute.')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('img')).toBeInTheDocument()
    expect(calls).toBe(2)
  })
})
