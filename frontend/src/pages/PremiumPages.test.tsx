import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { freeUser } from '../test/data'
import { renderApp, signInAs } from '../test/render'
import { server } from '../test/server'

const pages = [
  { path: '/analytics', title: 'Race analytics is part of Premium', back: '/results' },
  { path: '/rivalry', title: 'Rivalry is part of Premium', back: '/standings' },
  { path: '/reports', title: 'Race reports are part of Premium', back: '/results' },
]

const premiumApi = ['/api/f1/rivalry/', '/api/reports/', '/api/f1/sessions/:id/pace/', '/api/f1/sessions/:id/overview/']

let premiumCalls: string[] = []

beforeEach(() => {
  premiumCalls = []
  server.use(
    ...premiumApi.map((path) =>
      http.get(path, ({ request }) => {
        premiumCalls.push(new URL(request.url).pathname)
        return HttpResponse.json({ detail: 'Premium only.', code: 'premium_required' }, { status: 403 })
      }),
    ),
  )
})

describe('Premium pages', () => {
  it.each(pages)('$path is locked for a Free account', async ({ path, title, back }) => {
    signInAs(freeUser)
    renderApp(path)

    const card = within((await screen.findByRole('heading', { name: title })).closest('section')!)

    expect(card.getByRole('link', { name: 'Get Premium' })).toHaveAttribute('href', '/pricing')
    expect(card.getByRole('link', { name: /^Back to/ })).toHaveAttribute('href', back)
    expect(premiumCalls).toEqual([])
  })

  it.each(pages)('$path asks a guest to sign up first', async ({ path }) => {
    renderApp(path)

    const card = within(
      (await screen.findByRole('heading', { name: 'F1 results open after sign-up' })).closest('section')!,
    )

    expect(card.getByRole('link', { name: 'Create free account' })).toHaveAttribute('href', '/sign-up')
    expect(card.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in')
    expect(premiumCalls).toEqual([])
  })
})
