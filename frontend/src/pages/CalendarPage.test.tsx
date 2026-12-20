import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { freeUser } from '../test/data'
import { renderApp, signInAs } from '../test/render'
import { server } from '../test/server'

const MARCH = '/calendar?month=2026-03'

const filter = () => within(screen.getByRole('group', { name: 'Series' }))

describe('Calendar', () => {
  it('shows every series to a guest and hides the ones switched off', async () => {
    const { user } = renderApp(MARCH)

    expect(await screen.findByText('Chinese Grand Prix')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /^March/ })).toBeInTheDocument()
    expect(screen.getByText('Grand Prix of Thailand')).toBeInTheDocument()
    expect(screen.getByText('Qatar 1812 km')).toBeInTheDocument()

    await user.click(filter().getByRole('button', { name: 'MotoGP' }))

    expect(screen.queryByText('Grand Prix of Thailand')).not.toBeInTheDocument()
    expect(filter().getByRole('button', { name: 'MotoGP' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Chinese Grand Prix')).toBeInTheDocument()

    for (const name of ['F1', 'WEC', 'WSBK', 'DTM', 'IMSA', 'IndyCar', 'GTWC']) {
      await user.click(filter().getByRole('button', { name }))
    }

    expect(screen.getByText('Pick at least one series.')).toBeInTheDocument()
  })

  it('starts a signed-in user on the favourite series', async () => {
    signInAs(freeUser)
    const { user } = renderApp(MARCH)

    expect(await screen.findByText('Chinese Grand Prix')).toBeInTheDocument()
    expect(screen.getByText('Grand Prix of Thailand')).toBeInTheDocument()
    expect(screen.queryByText('Qatar 1812 km')).not.toBeInTheDocument()
    expect(screen.getByText(/Showing your 2 series/)).toBeInTheDocument()
    const row = within(screen.getByText('Chinese Grand Prix').closest('li')!)
    expect(row.getByRole('link', { name: 'Results' })).toHaveAttribute('href', '/results/2')

    await user.click(filter().getByRole('button', { name: 'WEC' }))

    expect(screen.getByText('Qatar 1812 km')).toBeInTheDocument()
    expect(screen.queryByText(/Showing your 2 series/)).not.toBeInTheDocument()
  })

  it('moves between months through the address bar', async () => {
    const { router, user } = renderApp(MARCH)

    await screen.findByText('Chinese Grand Prix')
    await user.click(screen.getByRole('button', { name: 'Next month' }))

    expect(await screen.findByText(/No events in April/)).toBeInTheDocument()
    expect(router.state.location.search).toBe('?month=2026-04')

    await user.click(screen.getByRole('radio', { name: 'Month' }))

    expect(router.state.location.search).toBe('?month=2026-04&view=month')
  })

  it('shows session times in the time zone saved in settings', async () => {
    let saved: unknown = null
    signInAs(freeUser)
    server.use(
      http.patch('/api/me/', async ({ request }) => {
        saved = await request.json()
        return HttpResponse.json({ ...freeUser, timezone: 'America/New_York' })
      }),
    )
    const { router, user } = renderApp(MARCH)

    expect(await screen.findByText('F1, race Sun 08:00')).toBeInTheDocument()

    await router.navigate('/settings')
    await user.click(await screen.findByLabelText('Show session times in'))
    await user.keyboard('New York')
    await user.click(screen.getByRole('option', { name: /America\/New_York/ }))
    const card = within(screen.getByLabelText('Show session times in').closest('form')!)
    await user.click(card.getByRole('button', { name: 'Save' }))

    expect(await card.findByRole('button', { name: 'Saved' })).toBeDisabled()
    expect(saved).toEqual({ timezone: 'America/New_York' })

    await router.navigate(MARCH)

    expect(await screen.findByText('F1, race Sun 03:00')).toBeInTheDocument()
  })
})
