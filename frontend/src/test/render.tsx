import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { setTokens } from '../api/tokens'
import AuthProvider from '../auth/AuthProvider'
import { routes } from '../router'
import TeamColors from '../theme/TeamColors'
import ThemeProvider from '../theme/ThemeProvider'
import type { User } from '../types/api'
import { tokens } from './handlers'
import { server } from './server'

export function signInAs(user: User) {
  setTokens(tokens)
  server.use(http.get('/api/me/', () => HttpResponse.json(user)))
}

export function renderApp(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const user = userEvent.setup()
  render(
    <ThemeProvider>
      <AuthProvider>
        <TeamColors />
        <RouterProvider router={router} />
      </AuthProvider>
    </ThemeProvider>,
  )
  return { router, user }
}
