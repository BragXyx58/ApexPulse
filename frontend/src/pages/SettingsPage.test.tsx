import { act, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { freeUser, mclaren, premiumUser } from '../test/data'
import { renderApp, signInAs } from '../test/render'
import { server } from '../test/server'

const card = async (title: string) => within((await screen.findByRole('heading', { name: title })).closest('section')!)

describe('Settings', () => {
  it('saves favourite series within the Free limit', async () => {
    let sent: unknown = null
    signInAs(freeUser)
    server.use(
      http.put('/api/me/favorites/series/', async ({ request }) => {
        const body = (await request.json()) as { series: string[] }
        sent = body
        return HttpResponse.json(body)
      }),
    )
    const { user } = renderApp('/settings')
    const favourites = await card('Favourite series')

    expect(await favourites.findByText('2 of 3')).toBeInTheDocument()
    expect(favourites.getByRole('button', { name: 'Save' })).toBeDisabled()

    await user.click(favourites.getByRole('button', { name: 'WEC' }))

    expect(favourites.getByText('3 of 3')).toBeInTheDocument()
    expect(favourites.getByRole('button', { name: 'DTM' })).toBeDisabled()

    await user.click(favourites.getByRole('button', { name: 'Save' }))

    expect(sent).toEqual({ series: ['f1', 'motogp', 'wec'] })
    expect(await favourites.findByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('lets Premium follow any number of series', async () => {
    signInAs(premiumUser)
    const { user } = renderApp('/settings')
    const favourites = await card('Favourite series')

    await favourites.findByRole('button', { name: 'F1', pressed: true })
    for (const name of ['WEC', 'WSBK', 'DTM']) {
      await user.click(favourites.getByRole('button', { name }))
    }

    expect(favourites.getAllByRole('button', { pressed: true })).toHaveLength(5)
    expect(favourites.queryByText(/of 3/)).not.toBeInTheDocument()
  })

  it('paints the site in the team colours for Premium', async () => {
    let sent: unknown = null
    signInAs(premiumUser)
    server.use(
      http.patch('/api/me/', async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json({ ...premiumUser, theme: mclaren })
      }),
    )
    const { user } = renderApp('/settings')
    const appearance = await card('Appearance')

    expect(await appearance.findByRole('radio', { name: 'Ferrari' })).toHaveAttribute('aria-checked', 'true')
    expect(document.documentElement.style.getPropertyValue('--team')).toBe('#e8002d')

    await user.click(appearance.getByRole('radio', { name: 'McLaren' }))

    expect(await appearance.findByText('McLaren', { selector: 'b' })).toBeInTheDocument()
    expect(sent).toEqual({ theme: 'mclaren' })
    expect(document.documentElement.style.getPropertyValue('--team')).toBe('#ff8000')
    expect(document.documentElement.dataset.team).toBe('mclaren')

    await user.click(appearance.getByRole('radio', { name: 'Dark' }))

    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('apexpulse-theme')).toBe('dark')
  })

  it('adds the calendar feed to calendar apps in one click', async () => {
    signInAs(freeUser)
    renderApp('/settings')
    const feed = await card('Calendar feed')
    const google = await feed.findByRole('link', { name: 'Add to Google Calendar' })

    expect(google).toHaveAttribute(
      'href',
      'https://calendar.google.com/calendar/r?cid=webcal%3A%2F%2Flocalhost%3A3000%2Fapi%2Fics%2Ffeed.ics',
    )
    expect(google).toHaveAttribute('target', '_blank')
    expect(feed.getByRole('link', { name: 'Add to Apple Calendar' })).toHaveAttribute(
      'href',
      'webcal://localhost:3000/api/ics/feed.ics',
    )
    expect(feed.getByRole('link', { name: 'Add to Apple Calendar' })).not.toHaveAttribute('target')
    expect(feed.getByRole('link', { name: 'Add to Outlook' })).toHaveAttribute(
      'href',
      'https://outlook.live.com/calendar/0/addfromweb?url=http%3A%2F%2Flocalhost%3A3000%2Fapi%2Fics%2Ffeed.ics&name=ApexPulse',
    )
  })

  it('installs the app through the browser prompt', async () => {
    signInAs(freeUser)
    const { user } = renderApp('/settings')
    const app = await card('App')

    expect(app.getByText(/This browser cannot install sites/)).toBeInTheDocument()

    const prompt = vi.fn(() => Promise.resolve())
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    })
    act(() => {
      window.dispatchEvent(offer)
    })

    expect(offer.defaultPrevented).toBe(true)
    await user.click(app.getByRole('button', { name: 'Install app' }))
    expect(prompt).toHaveBeenCalledOnce()

    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })

    expect(app.getByText(/ApexPulse is installed/)).toBeInTheDocument()
  })

  it('hides the install card inside the installed app', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(display-mode: standalone)' }))
    signInAs(freeUser)
    renderApp('/settings')

    expect(await screen.findByRole('heading', { name: 'Calendar feed' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'App' })).not.toBeInTheDocument()
  })
})
