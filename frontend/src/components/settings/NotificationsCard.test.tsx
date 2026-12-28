import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { freeUser } from '../../test/data'
import { PUSH_KEY } from '../../test/handlers'
import { renderApp, signInAs } from '../../test/render'
import { server } from '../../test/server'

const endpoint = 'https://fcm.googleapis.com/fcm/send/device-1'
const keys = { p256dh: 'client-key', auth: 'client-auth' }

function device(subscribed = false) {
  const subscription = {
    endpoint,
    toJSON: () => ({ endpoint, keys }),
    unsubscribe: vi.fn(() => Promise.resolve(true)),
  }
  const pushManager = {
    getSubscription: vi.fn(() => Promise.resolve(subscribed ? subscription : null)),
    subscribe: vi.fn<(options: PushSubscriptionOptionsInit) => Promise<typeof subscription>>(() =>
      Promise.resolve(subscription),
    ),
  }
  const requestPermission = vi.fn(() => Promise.resolve('granted'))
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', { permission: 'default', requestPermission })
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: () => Promise.resolve({ pushManager }) },
  })
  return { subscription, pushManager, requestPermission }
}

const notifications = async () =>
  within((await screen.findByRole('heading', { name: 'Notifications' })).closest('section')!)

describe('Notifications in settings', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'serviceWorker')
  })

  it('turns reminders on, switches practice, sends a test and turns them off', async () => {
    const sent: { path: string; body: unknown }[] = []
    const record =
      (path: string) =>
      async ({ request }: { request: Request }) => {
        const body = await request.text()
        sent.push({ path, body: body ? JSON.parse(body) : null })
      }
    server.use(
      http.post('/api/me/push/subscriptions/', async (info) => {
        await record('subscribe')(info)
        return HttpResponse.json({ public_key: PUSH_KEY, practice: false, minutes: [15], devices: 1 }, { status: 201 })
      }),
      http.patch('/api/me/push/', async (info) => {
        const body = (await info.request.clone().json()) as { practice?: boolean; minutes?: number[] }
        await record('settings')(info)
        return HttpResponse.json({
          public_key: PUSH_KEY,
          practice: body.practice ?? false,
          minutes: body.minutes ?? [15],
          devices: 1,
        })
      }),
      http.post('/api/me/push/test/', async (info) => {
        await record('test')(info)
        return HttpResponse.json({ sent: 1 })
      }),
      http.delete('/api/me/push/subscriptions/', async (info) => {
        await record('unsubscribe')(info)
        return HttpResponse.json({ public_key: PUSH_KEY, practice: true, minutes: [15], devices: 0 })
      }),
    )
    const { subscription, pushManager, requestPermission } = device()
    signInAs(freeUser)
    const { user } = renderApp('/settings')
    const card = await notifications()

    await user.click(await card.findByRole('button', { name: 'Enable notifications' }))

    expect(requestPermission).toHaveBeenCalledOnce()
    expect(pushManager.subscribe.mock.calls[0][0].userVisibleOnly).toBe(true)
    expect(pushManager.subscribe.mock.calls[0][0].applicationServerKey).toHaveLength(65)
    expect(await card.findByRole('checkbox', { name: 'Practice sessions too' })).not.toBeChecked()
    expect(card.getByRole('checkbox', { name: '15 minutes before' })).toBeChecked()
    expect(card.getByRole('checkbox', { name: '1 hour before' })).not.toBeChecked()

    await user.click(card.getByRole('checkbox', { name: '1 hour before' }))
    expect(await card.findByRole('checkbox', { name: '1 hour before' })).toBeChecked()

    await user.click(card.getByRole('checkbox', { name: 'Practice sessions too' }))
    expect(await card.findByRole('checkbox', { name: 'Practice sessions too' })).toBeChecked()

    await user.click(card.getByRole('button', { name: 'Send a test notification' }))
    expect(await card.findByText('Sent. It should appear in a few seconds.')).toBeInTheDocument()

    await user.click(card.getByRole('button', { name: 'Turn off on this device' }))
    expect(await card.findByRole('button', { name: 'Enable notifications' })).toBeInTheDocument()
    expect(subscription.unsubscribe).toHaveBeenCalledOnce()

    expect(sent).toEqual([
      { path: 'subscribe', body: { endpoint, keys } },
      { path: 'settings', body: { minutes: [15, 60] } },
      { path: 'settings', body: { practice: true } },
      { path: 'test', body: null },
      { path: 'unsubscribe', body: { endpoint } },
    ])
  })

  it('hands the device to the signed-in account when it is already subscribed', async () => {
    let synced: unknown = null
    server.use(
      http.post('/api/me/push/subscriptions/', async ({ request }) => {
        synced = await request.json()
        return HttpResponse.json({ public_key: PUSH_KEY, practice: false, minutes: [15], devices: 1 }, { status: 201 })
      }),
    )
    device(true)
    signInAs(freeUser)
    renderApp('/settings')
    const card = await notifications()

    expect(await card.findByRole('button', { name: 'Send a test notification' })).toBeInTheDocument()
    expect(synced).toEqual({ endpoint, keys })
  })

  it('explains when notifications are blocked', async () => {
    device()
    vi.stubGlobal('Notification', { permission: 'denied', requestPermission: vi.fn() })
    signInAs(freeUser)
    renderApp('/settings')
    const card = await notifications()

    expect(await card.findByText(/Notifications are blocked for ApexPulse/)).toBeInTheDocument()
    expect(card.queryByRole('button', { name: 'Enable notifications' })).not.toBeInTheDocument()
  })

  it('says so when the browser has no notifications', async () => {
    signInAs(freeUser)
    renderApp('/settings')
    const card = await notifications()

    expect(card.getByText('This browser does not support notifications.')).toBeInTheDocument()
  })
})
