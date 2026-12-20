import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { events, ferrari, leclerc } from '../test/data'
import { renderApp } from '../test/render'
import { server } from '../test/server'

describe('Search', () => {
  it('finds rounds, drivers and teams as the user types', async () => {
    const asked: (string | null)[] = []
    server.use(
      http.get('/api/search/', ({ request }) => {
        asked.push(new URL(request.url).searchParams.get('q'))
        return HttpResponse.json({ events: [events[0]], drivers: [leclerc], constructors: [ferrari] })
      }),
    )
    const { user } = renderApp('/search')

    await user.type(await screen.findByRole('searchbox', { name: 'Search events' }), 'c')

    expect(screen.getByText('Type at least 2 characters.')).toBeInTheDocument()

    await user.type(screen.getByRole('searchbox', { name: 'Search events' }), 'hin')

    expect(await screen.findByRole('link', { name: /Chinese Grand Prix/ })).toHaveAttribute('href', '/events/2')
    expect(screen.getByRole('link', { name: /Charles Leclerc/ })).toHaveAttribute('href', '/drivers/leclerc')
    expect(screen.getByRole('link', { name: /Ferrari/ })).toHaveAttribute('href', '/teams/ferrari')
    expect(asked).toEqual(['chin'])
  })

  it('tells the user when nothing matches', async () => {
    renderApp('/search?q=zandvoort')

    expect(await screen.findByText('Nothing found for “zandvoort”.')).toBeInTheDocument()
  })
})
