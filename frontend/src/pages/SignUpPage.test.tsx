import { screen } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { getTokens } from '../api/tokens'
import { tokens } from '../test/handlers'
import { renderApp } from '../test/render'
import { server } from '../test/server'

async function fillAccount(user: UserEvent, confirm = 'Verstappen3!') {
  await user.type(await screen.findByLabelText('Email'), 'example1@gmail.com')
  await user.type(screen.getByLabelText('Password'), 'Verstappen3!')
  await user.type(screen.getByLabelText('Repeat password'), confirm)
}

const chip = (name: string) => screen.getByRole('button', { name })

describe('Sign up', () => {
  it('lets a Free account pick no more than three series', async () => {
    const { user } = renderApp('/sign-up')

    expect(await screen.findByRole('button', { name: 'GTWC' })).toBeInTheDocument()
    expect(screen.getByText('0 of 3')).toBeInTheDocument()

    await user.click(chip('F1'))
    await user.click(chip('MotoGP'))
    await user.click(chip('WEC'))

    expect(screen.getByText('3 of 3')).toBeInTheDocument()
    expect(chip('F1')).toHaveAttribute('aria-pressed', 'true')
    expect(chip('WSBK')).toBeDisabled()
    expect(chip('WSBK')).toHaveAttribute('aria-pressed', 'false')

    await user.click(chip('F1'))

    expect(screen.getByText('2 of 3')).toBeInTheDocument()
    expect(chip('F1')).toHaveAttribute('aria-pressed', 'false')
    expect(chip('WSBK')).toBeEnabled()
  })

  it('creates the account with the chosen time zone and series', async () => {
    let sent: Record<string, unknown> | null = null
    server.use(
      http.post('/api/auth/register/', async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...tokens, user: { id: 9, email: sent.email, is_premium: false } }, { status: 201 })
      }),
    )
    const { router, user } = renderApp('/sign-up')

    await fillAccount(user)
    await user.click(screen.getByLabelText('Time zone'))
    await user.keyboard('Prague')
    await user.click(screen.getByRole('option', { name: /Europe\/Prague/ }))
    await user.click(chip('F1'))
    await user.click(chip('WEC'))
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    await screen.findByText(/Free accounts can follow up to 3/)
    expect(router.state.location.pathname).toBe('/')
    expect(sent).toEqual({
      email: 'example1@gmail.com',
      password: 'Verstappen3!',
      password_confirm: 'Verstappen3!',
      timezone: 'Europe/Prague',
      series: ['f1', 'wec'],
      consent: true,
    })
    expect(getTokens()).toEqual(tokens)
  })

  it('shows the errors the server returns next to the fields', async () => {
    server.use(
      http.post('/api/auth/register/', () =>
        HttpResponse.json(
          {
            detail: 'Invalid input.',
            code: 'invalid',
            fields: {
              email: ['A user with this email already exists.'],
              consent: ['Accept the Terms of Service and Privacy Policy to continue.'],
            },
          },
          { status: 400 },
        ),
      ),
    )
    const { router, user } = renderApp('/sign-up')

    await fillAccount(user)
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('A user with this email already exists.')).toBeInTheDocument()
    expect(screen.getByText('Accept the Terms of Service and Privacy Policy to continue.')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(router.state.location.pathname).toBe('/sign-up')
  })

  it('does not send the form when the passwords differ', async () => {
    let calls = 0
    server.use(
      http.post('/api/auth/register/', () => {
        calls += 1
        return HttpResponse.json({}, { status: 500 })
      }),
    )
    const { user } = renderApp('/sign-up')

    await fillAccount(user, 'Verstappen4!')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument()
    expect(calls).toBe(0)
  })
})
