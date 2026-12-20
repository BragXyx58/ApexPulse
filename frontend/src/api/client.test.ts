import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { server } from '../test/server'
import { api, apiError } from './client'
import { getTokens, setTokens } from './tokens'

const expired = () =>
  HttpResponse.json({ detail: 'Given token not valid for any token type', code: 'token_not_valid' }, { status: 401 })

let refreshes: unknown[] = []

beforeEach(() => {
  refreshes = []
  setTokens({ access: 'old-access', refresh: 'old-refresh' })
  server.use(
    http.get('/api/me/favorites/', ({ request }) =>
      request.headers.get('Authorization') === 'Bearer new-access'
        ? HttpResponse.json({ series: ['f1'], drivers: [], constructors: [] })
        : expired(),
    ),
    http.post('/api/auth/token/refresh/', async ({ request }) => {
      refreshes.push(await request.json())
      return HttpResponse.json({ access: 'new-access', refresh: 'new-refresh' })
    }),
  )
})

describe('API client', () => {
  it('refreshes an expired access token once and repeats the requests', async () => {
    const [first, second] = await Promise.all([api.get('/me/favorites/'), api.get('/me/favorites/')])

    expect(first.data.series).toEqual(['f1'])
    expect(second.status).toBe(200)
    expect(refreshes).toEqual([{ refresh: 'old-refresh' }])
    expect(getTokens()).toEqual({ access: 'new-access', refresh: 'new-refresh' })
  })

  it('signs out when the refresh token is dead too', async () => {
    server.use(http.post('/api/auth/token/refresh/', expired))

    const error = await api.get('/me/favorites/').catch((reason: unknown) => reason)

    expect(apiError(error)).toMatchObject({ code: 'token_not_valid' })
    expect(getTokens()).toBeNull()
  })

  it('turns a lost connection into a readable message', async () => {
    server.use(http.get('/api/series/', () => HttpResponse.error()))

    const error = await api.get('/series/').catch((reason: unknown) => reason)

    expect(apiError(error)).toEqual({
      detail: 'Could not reach the server. Try again in a moment.',
      code: 'network_error',
    })
  })
})
