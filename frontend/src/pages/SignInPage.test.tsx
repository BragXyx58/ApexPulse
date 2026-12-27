import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { getTokens } from '../api/tokens'
import { freeUser } from '../test/data'
import { tokens } from '../test/handlers'
import { renderApp } from '../test/render'
import { server } from '../test/server'

describe('Sign in', () => {
  it('sends a guest from a closed page to sign in and back after it', async () => {
    let sent: unknown = null
    server.use(
      http.post('/api/auth/token/', async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json(tokens)
      }),
    )
    const { router, user } = renderApp('/settings')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/sign-in')
    expect(document.title).toBe('Sign in · ApexPulse')

    await user.type(screen.getByLabelText('Email'), '  example1@gmail.com ')
    await user.type(screen.getByLabelText('Password'), 'Verstappen3!')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/settings')
    await waitFor(() => expect(document.title).toBe('Settings · ApexPulse'))
    expect(sent).toEqual({ email: 'example1@gmail.com', password: 'Verstappen3!' })
    expect(getTokens()).toEqual(tokens)
    expect(screen.getByText(new RegExp(`${freeUser.email} · Free`))).toBeInTheDocument()
  })

  it('says so when the email or password is wrong', async () => {
    server.use(
      http.post('/api/auth/token/', () =>
        HttpResponse.json(
          { detail: 'No active account found with the given credentials', code: 'no_active_account' },
          { status: 401 },
        ),
      ),
    )
    const { router, user } = renderApp('/sign-in')

    await user.type(await screen.findByLabelText('Email'), 'example1@gmail.com')
    await user.type(screen.getByLabelText('Password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Wrong email or password.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/sign-in')
    expect(getTokens()).toBeNull()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled())
  })
})
