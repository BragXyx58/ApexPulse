import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { freeUser } from '../test/data'
import { renderApp, signInAs } from '../test/render'
import { server } from '../test/server'

describe('Round page', () => {
  it('opens from the calendar with every session in the user time zone', async () => {
    signInAs(freeUser)
    const { router, user } = renderApp('/calendar?month=2026-03')

    await user.click(await screen.findByRole('link', { name: /Chinese Grand Prix/ }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Chinese Grand Prix' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/events/2')
    expect(document.title).toBe('Chinese Grand Prix · ApexPulse')
    expect(screen.getByText('2026, round 2')).toBeInTheDocument()

    const schedule = within(screen.getByRole('heading', { name: 'Schedule' }).closest('section')!)
    expect(schedule.getByText('Times in Europe/Prague.')).toBeInTheDocument()
    expect(schedule.getByText('Qualifying')).toBeInTheDocument()
    expect(schedule.getByText('Saturday 14 March')).toBeInTheDocument()
    expect(schedule.getByText('Sunday 15 March')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Calendar feed settings' })).toHaveAttribute('href', '/settings')

    const back = screen
      .getAllByRole('link', { name: 'Calendar' })
      .find((link) => link.getAttribute('href') !== '/calendar')
    await user.click(back!)

    expect(router.state.location.search).toBe('?month=2026-03')
  })

  it('invites a guest to follow the series', async () => {
    renderApp('/events/3')

    const card = within((await screen.findByRole('heading', { name: 'Follow MotoGP' })).closest('section')!)

    expect(card.getByRole('link', { name: 'Create free account' })).toHaveAttribute('href', '/sign-up')
  })

  it('says when the round does not exist', async () => {
    renderApp('/events/999')

    expect(await screen.findByRole('heading', { name: 'Event not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open calendar' })).toHaveAttribute('href', '/calendar')
  })

  it('does not call a round missing when the server is down', async () => {
    server.use(http.get('/api/events/:id/', () => HttpResponse.error()))
    renderApp('/events/2')

    expect(await screen.findByRole('heading', { name: 'Event is not available' })).toBeInTheDocument()
    expect(screen.getByText('The calendar could not be loaded. Try again in a moment.')).toBeInTheDocument()
  })
})
