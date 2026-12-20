import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { freeUser, premiumUser } from '../../test/data'
import { renderApp, signInAs } from '../../test/render'
import { server } from '../../test/server'

const card = async () => within((await screen.findByRole('heading', { name: 'Subscription' })).closest('section')!)

describe('Subscription in settings', () => {
  it('shows the plan, the payments and cancels at the end of the month', async () => {
    let cancelled = false
    signInAs(premiumUser)
    server.use(
      http.post('/api/billing/subscription/cancel/', () => {
        cancelled = true
        return HttpResponse.json({
          plan: { code: 'premium_monthly', name: 'Premium', price_cents: 299, currency: 'USD', interval: 'month' },
          status: 'CANCELLED',
          started_at: '2026-12-01T10:00:00Z',
          next_charge_at: '2027-01-01T10:00:00Z',
          cancelled_at: '2026-12-20T10:00:00Z',
          is_active: true,
        })
      }),
    )
    const { user } = renderApp('/settings')
    const subscription = await card()

    expect(await subscription.findByText('Premium, monthly')).toBeInTheDocument()
    expect(subscription.getByText('1 January 2027')).toBeInTheDocument()
    expect(subscription.getByText('$2.99 a month')).toBeInTheDocument()

    await user.click(subscription.getByRole('button', { name: 'Manage subscription' }))

    expect(await subscription.findByText('Paid')).toBeInTheDocument()
    expect(subscription.getByText('1 December 2026')).toBeInTheDocument()

    await user.click(subscription.getByRole('button', { name: 'Cancel subscription' }))
    await user.click(subscription.getByRole('button', { name: 'Keep Premium' }))

    expect(cancelled).toBe(false)

    await user.click(subscription.getByRole('button', { name: 'Cancel subscription' }))
    await user.click(subscription.getByRole('button', { name: 'Cancel subscription' }))

    expect(await subscription.findByText('Premium until')).toBeInTheDocument()
    expect(subscription.getByText('No more charges')).toBeInTheDocument()
    expect(subscription.getByText(/Premium stays on until 1 January 2027/)).toBeInTheDocument()
    expect(cancelled).toBe(true)
  })

  it('offers plans to a Free account instead', async () => {
    signInAs(freeUser)
    renderApp('/settings')

    const premium = within((await screen.findByRole('heading', { name: 'Premium' })).closest('section')!)

    expect(premium.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/pricing')
    expect(screen.queryByRole('heading', { name: 'Subscription' })).not.toBeInTheDocument()
  })
})
