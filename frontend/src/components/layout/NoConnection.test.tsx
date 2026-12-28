import { act, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderApp } from '../../test/render'

describe('No connection', () => {
  it('takes the place of the page while offline and gives it back online', async () => {
    renderApp('/calendar?month=2026-03')
    expect(await screen.findByText('Chinese Grand Prix')).toBeInTheDocument()

    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })

    expect(screen.getByRole('heading', { name: 'No connection' })).toBeInTheDocument()
    expect(screen.queryByText('Chinese Grand Prix')).not.toBeInTheDocument()
    expect(document.title).toBe('No connection · ApexPulse')

    online.mockReturnValue(true)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })

    expect(await screen.findByText('Chinese Grand Prix')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'No connection' })).not.toBeInTheDocument()
  })
})
