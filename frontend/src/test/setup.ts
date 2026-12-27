import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'
import { drawn } from './charts'
import { server } from './server'

vi.mock('react-chartjs-2', () => import('./charts'))

const pages = import.meta.glob('../pages/*Page.tsx')

Element.prototype.scrollIntoView ??= () => undefined

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))

beforeAll(() => Promise.all(Object.values(pages).map((load) => load())))

afterEach(() => {
  cleanup()
  server.resetHandlers()
  localStorage.clear()
  document.documentElement.removeAttribute('style')
  document.documentElement.removeAttribute('data-theme')
  document.documentElement.removeAttribute('data-team')
  drawn.length = 0
})

afterAll(() => server.close())
