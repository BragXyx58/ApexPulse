import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { openCheckout } from '../lib/plans'
import { freeUser, premiumUser } from '../test/data'
import { renderApp, signInAs } from '../test/render'
import { server } from '../test/server'

vi.mock('../lib/plans', async (original) => ({
  ...(await original<typeof import('../lib/plans')>()),
  openCheckout: vi.fn(),
}))

const premium = () => within(screen.getByRole('heading', { name: 'Premium' }).closest('section')!)

describe('Pricing', () => {
  it('sends a guest to sign up before paying', async () => {
    server.use(
      http.get('/api/plans/', () =>
        HttpResponse.json([
          { code: 'premium_monthly', name: 'Premium', price_cents: 349, currency: 'USD', interval: 'month' },
        ]),
      ),
    )
    renderApp('/pricing')

    expect(await screen.findByText('$3.49')).toBeInTheDocument()
    expect(premium().getByRole('link', { name: 'Get Premium' })).toHaveAttribute('href', '/sign-up')
    expect(screen.getByRole('link', { name: 'Create free account' })).toHaveAttribute('href', '/sign-up')
  })

  it('opens the monobank page for a Free account', async () => {
    let body: unknown = null
    signInAs(freeUser)
    server.use(
      http.post('/api/billing/checkout/', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(
          { order_id: 'ap-8', checkout: { url: 'https://pay.monobank.ua/test' } },
          { status: 201 },
        )
      }),
    )
    const { user } = renderApp('/pricing')

    await screen.findByRole('heading', { name: 'Premium' })
    await user.click(premium().getByRole('button', { name: 'Get Premium' }))

    expect(await premium().findByRole('button', { name: 'Opening monobank…' })).toBeDisabled()
    expect(body).toEqual({ plan: 'premium_monthly' })
    expect(openCheckout).toHaveBeenCalledWith({ order_id: 'ap-8', checkout: { url: 'https://pay.monobank.ua/test' } })
    expect(screen.getByRole('button', { name: 'Your plan' })).toBeDisabled()
  })

  it('refreshes the account when it is already Premium', async () => {
    signInAs(freeUser)
    server.use(
      http.post('/api/billing/checkout/', () => {
        server.use(http.get('/api/me/', () => HttpResponse.json(premiumUser)))
        return HttpResponse.json(
          { detail: 'You already have an active Premium subscription.', code: 'already_premium' },
          { status: 409 },
        )
      }),
    )
    const { user } = renderApp('/pricing')

    await screen.findByRole('heading', { name: 'Premium' })
    await user.click(premium().getByRole('button', { name: 'Get Premium' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('You already have an active Premium subscription.')
    expect(premium().getByRole('link', { name: 'Your plan · manage in settings' })).toHaveAttribute('href', '/settings')
    expect(openCheckout).not.toHaveBeenCalled()
  })
})
