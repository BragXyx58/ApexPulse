import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { premiumUser, reports, series } from '../../test/data'
import { renderApp, signInAs } from '../../test/render'
import { server } from '../../test/server'
import type { DashboardBlock } from '../../types/api'

const blocks: DashboardBlock[] = [
  {
    kind: 'NEXT_SESSION',
    is_visible: true,
    data: {
      series: series[0],
      event: {
        id: 30,
        name: 'Australian Grand Prix',
        season: 2027,
        round: 1,
        start_date: '2027-03-12',
        end_date: '2027-03-14',
      },
      session: { id: 301, type: 'RACE', name: 'Race', start_time: '2027-03-14T04:00:00Z', is_tba: false },
    },
  },
  { kind: 'LATEST_REPORT', is_visible: true, data: { event: reports[0].event, pdf_url: reports[0].pdf_url } },
  { kind: 'FAV_DRIVERS', is_visible: true, data: { season: 2026, drivers: [] } },
  { kind: 'RIVALRY', is_visible: false, data: null },
]

let stored: unknown = null

beforeEach(() => {
  stored = null
  signInAs(premiumUser)
  server.use(
    http.get('/api/me/dashboard/', () => HttpResponse.json({ blocks })),
    http.put('/api/me/dashboard/', async ({ request }) => {
      stored = await request.json()
      const layout = (stored as { blocks: { kind: string; is_visible: boolean }[] }).blocks
      return HttpResponse.json({
        blocks: layout.map((item) => ({ ...blocks.find((block) => block.kind === item.kind)!, ...item })),
      })
    }),
  )
})

describe('Dashboard', () => {
  it('shows the visible blocks to a Premium account on the home page', async () => {
    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Australian GP, Race' })).toHaveAttribute('href', '/events/30')
    expect(screen.getByText('F1, Sunday 14 Mar at 05:00')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'My drivers' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choose the report style' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Rivalry' })).not.toBeInTheDocument()
  })

  it('saves the order and the hidden blocks', async () => {
    const { user } = renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Arrange blocks' }))
    const panel = within(screen.getByRole('heading', { name: 'Arrange blocks' }).closest('section')!)

    expect(panel.getByRole('button', { name: 'Move Next session up' })).toBeDisabled()

    await user.click(panel.getByRole('button', { name: 'Move Next session down' }))
    await user.click(panel.getAllByRole('checkbox')[3])
    await user.click(panel.getAllByRole('checkbox')[2])
    await user.click(panel.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('button', { name: 'Arrange blocks' })).toBeInTheDocument()
    expect(stored).toEqual({
      blocks: [
        { kind: 'LATEST_REPORT', is_visible: true },
        { kind: 'NEXT_SESSION', is_visible: true },
        { kind: 'FAV_DRIVERS', is_visible: false },
        { kind: 'RIVALRY', is_visible: true },
      ],
    })
    expect(screen.queryByRole('heading', { name: 'My drivers' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Rivalry' })).toBeInTheDocument()
  })
})
