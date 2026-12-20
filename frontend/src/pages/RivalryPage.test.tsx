import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { lastChart } from '../test/charts'
import { premiumUser, rivalry } from '../test/data'
import { renderApp, signInAs } from '../test/render'
import { server } from '../test/server'

describe('Rivalry', () => {
  it('compares the favourite driver and draws the gap by round', async () => {
    const asked: string[] = []
    signInAs(premiumUser)
    server.use(
      http.get('/api/f1/rivalry/', ({ request }) => {
        asked.push(new URL(request.url).search)
        return HttpResponse.json(rivalry)
      }),
    )
    const { router, user } = renderApp('/rivalry')

    expect(await screen.findByRole('heading', { name: 'Points gap by round' })).toBeInTheDocument()
    expect(asked[0]).toBe('?kind=drivers&a=leclerc')
    expect(screen.getByText('Rounds 1 to 3')).toBeInTheDocument()
    expect(screen.getByText('+13')).toBeInTheDocument()

    const { type, data } = lastChart()
    const [total, rounds] = data.datasets
    expect(type).toBe('bar')
    expect(data.labels).toEqual(['1', '2', '3'])
    expect(total).toMatchObject({ type: 'line', data: [6, -9, 13] })
    expect(rounds).toMatchObject({ type: 'bar', data: [6, -15, 22] })
    expect(rounds.backgroundColor).toEqual(['#e8002d', '#f5c518', '#e8002d'])

    await user.click(screen.getByRole('button', { name: 'Leader: NOR' }))

    await waitFor(() => expect(asked.at(-1)).toBe('?kind=drivers&a=leclerc&b=norris'))
    expect(router.state.location.search).toBe('?kind=drivers&a=leclerc&b=norris')
  })

  it('shows the reason when the server refuses the pair', async () => {
    signInAs(premiumUser)
    server.use(
      http.get('/api/f1/rivalry/', () =>
        HttpResponse.json(
          { detail: 'Invalid input.', code: 'invalid', fields: { b: ['Pick two different drivers.'] } },
          { status: 400 },
        ),
      ),
    )
    renderApp('/rivalry?a=leclerc&b=leclerc')

    expect(await screen.findByRole('alert')).toHaveTextContent('Pick two different drivers.')
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
