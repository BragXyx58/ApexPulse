import { http, HttpResponse } from 'msw'
import type { SignUpData } from '../auth/context'
import {
  constructors,
  drivers,
  events,
  favorites,
  freeUser,
  payments,
  premiumPlan,
  reports,
  rivalry,
  series,
  subscription,
} from './data'

export const tokens = { access: 'access-token', refresh: 'refresh-token' }

export const PUSH_KEY = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'

export const handlers = [
  http.get('/api/series/', () => HttpResponse.json(series)),
  http.get('/api/me/', () => HttpResponse.json(freeUser)),
  http.get('/api/me/favorites/', () => HttpResponse.json(favorites)),
  http.get('/api/me/ics/', () => HttpResponse.json({ url: 'http://localhost:3000/api/ics/feed.ics' })),
  http.get('/api/me/push/', () =>
    HttpResponse.json({ public_key: PUSH_KEY, practice: false, minutes: [15], devices: 0 }),
  ),
  http.post('/api/auth/token/', () => HttpResponse.json(tokens)),
  http.post('/api/auth/logout/', () => new HttpResponse(null, { status: 204 })),
  http.post('/api/auth/register/', async ({ request }) => {
    const body = (await request.json()) as SignUpData
    return HttpResponse.json(
      { ...tokens, user: { ...freeUser, email: body.email, timezone: body.timezone } },
      { status: 201 },
    )
  }),
  http.get('/api/calendar/', ({ request }) => {
    const params = new URL(request.url).searchParams
    const from = params.get('from') ?? ''
    const to = params.get('to') ?? ''
    const codes = params.get('series')?.split(',')
    return HttpResponse.json(
      events.filter(
        (event) => event.end_date >= from && event.start_date <= to && (!codes || codes.includes(event.series)),
      ),
    )
  }),
  http.get('/api/events/:id/', ({ params }) => {
    const event = events.find((item) => String(item.id) === params.id)
    return event
      ? HttpResponse.json({ ...event, series: series.find((item) => item.code === event.series) })
      : HttpResponse.json({ detail: 'Not found.', code: 'not_found' }, { status: 404 })
  }),
  http.get('/api/search/', () => HttpResponse.json({ events: [], drivers: [], constructors: [] })),
  http.get('/api/plans/', () => HttpResponse.json([premiumPlan])),
  http.get('/api/billing/subscription/', () => HttpResponse.json({ is_premium: true, subscription })),
  http.get('/api/billing/payments/', () => HttpResponse.json(payments)),
  http.post('/api/billing/subscription/cancel/', () =>
    HttpResponse.json({ ...subscription, status: 'CANCELLED', cancelled_at: '2026-12-20T10:00:00Z' }),
  ),
  http.post('/api/billing/checkout/', () =>
    HttpResponse.json({ order_id: 'ap-8', checkout: { url: 'https://pay.monobank.ua/test-invoice' } }, { status: 201 }),
  ),
  http.get('/api/f1/drivers/', () => HttpResponse.json(drivers)),
  http.get('/api/f1/constructors/', () => HttpResponse.json(constructors)),
  http.get('/api/f1/rivalry/', () => HttpResponse.json(rivalry)),
  http.get('/api/f1/seasons/', () => HttpResponse.json({ seasons: [2026, 2025, 2024] })),
  http.get('/api/f1/standings/drivers/', () =>
    HttpResponse.json({ season: 2026, rounds: 0, event: null, champion: null, standings: [] }),
  ),
  http.get('/api/f1/standings/constructors/', () =>
    HttpResponse.json({ season: 2026, rounds: 0, event: null, champion: null, standings: [] }),
  ),
  http.get('/api/reports/', () => HttpResponse.json(reports)),
  http.get(
    '/api/reports/:id/pdf/',
    () => new HttpResponse('%PDF-1.7', { headers: { 'Content-Type': 'application/pdf' } }),
  ),
]
