import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { premiumUser } from '../../test/data'
import { renderApp, signInAs } from '../../test/render'
import { server } from '../../test/server'

let saved: string[] = []

beforeEach(() => {
  saved = []
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:report'), revokeObjectURL: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved.push(this.download)
  })
  signInAs(premiumUser)
})

async function openSheet() {
  const page = renderApp('/reports')
  expect(await screen.findByText('Round 24', { exact: false })).toBeInTheDocument()
  await page.user.click(screen.getByRole('button', { name: 'Download the Abu Dhabi report' }))
  const sheet = within(await screen.findByRole('dialog', { name: 'Abu Dhabi GP report' }))
  await sheet.findByRole('button', { name: 'Charles Leclerc' })
  return { ...page, sheet }
}

describe('Report style', () => {
  it('starts from the account and downloads the PDF in the picked style', async () => {
    let asked = ''
    server.use(
      http.get('/api/reports/:id/pdf/', ({ request }) => {
        asked = new URL(request.url).search
        return new HttpResponse('%PDF-1.7', { headers: { 'Content-Type': 'application/pdf' } })
      }),
    )
    const { user, sheet } = await openSheet()

    expect(sheet.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true')
    expect(sheet.getAllByRole('button', { name: 'Ferrari', pressed: true })).toHaveLength(2)
    expect(sheet.getByRole('button', { name: 'Charles Leclerc' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(sheet.getByRole('radio', { name: 'Dark' }))
    await user.click(sheet.getByRole('button', { name: 'Charles Leclerc' }))
    await user.click(sheet.getByRole('checkbox', { name: /Race analysis/ }))
    await user.click(sheet.getByRole('button', { name: 'Download PDF' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(asked).toBe('?theme=dark&accent=ferrari&teams=ferrari&analytics=0')
    expect(saved).toEqual(['apexpulse-2026-r24-abu-dhabi-grand-prix.pdf'])
    expect(JSON.parse(localStorage.getItem('apexpulse-report-style-2')!)).toMatchObject({
      theme: 'dark',
      drivers: [],
      analytics: false,
    })
  })

  it('remembers the style for the next report', async () => {
    localStorage.setItem(
      'apexpulse-report-style-2',
      JSON.stringify({
        theme: 'dark',
        accent: null,
        color: null,
        drivers: [],
        teams: [],
        analytics: true,
        date: false,
      }),
    )
    const { sheet } = await openSheet()

    expect(sheet.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
    expect(sheet.getByRole('button', { name: 'ApexPulse' })).toHaveAttribute('aria-pressed', 'true')
    expect(sheet.getByRole('checkbox', { name: 'Date the report was made' })).not.toBeChecked()
  })

  it('keeps the window open and explains a refused download', async () => {
    server.use(http.get('/api/reports/:id/pdf/', () => new HttpResponse(null, { status: 429 })))
    const { user, sheet } = await openSheet()

    await user.click(sheet.getByRole('button', { name: 'Download PDF' }))

    expect(await sheet.findByRole('alert')).toHaveTextContent(
      'Too many downloads in a row. Wait a minute and try again.',
    )
    expect(saved).toEqual([])
    expect(sheet.getByRole('button', { name: 'Download PDF' })).toBeEnabled()
  })
})
