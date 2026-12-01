import { createBrowserRouter } from 'react-router-dom'
import GuestOnly from './auth/GuestOnly'
import RequireAuth from './auth/RequireAuth'
import AppLayout from './components/layout/AppLayout'
import CalendarPage from './pages/CalendarPage'
import EventPage from './pages/EventPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import HomePage from './pages/HomePage'
import NotFoundPage from './pages/NotFoundPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import SearchPage from './pages/SearchPage'
import SettingsPage from './pages/SettingsPage'
import SignInPage from './pages/SignInPage'
import SignUpPage from './pages/SignUpPage'

export const router = createBrowserRouter([
  {
    path: 'sign-in',
    element: (
      <GuestOnly>
        <SignInPage />
      </GuestOnly>
    ),
  },
  {
    path: 'sign-up',
    element: (
      <GuestOnly>
        <SignUpPage />
      </GuestOnly>
    ),
  },
  { path: 'forgot-password', element: <ForgotPasswordPage /> },
  { path: 'reset-password', element: <ResetPasswordPage /> },
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'calendar', element: <CalendarPage /> },
      { path: 'events/:id', element: <EventPage /> },
      { path: 'search', element: <SearchPage /> },
      {
        path: 'settings',
        element: (
          <RequireAuth>
            <SettingsPage />
          </RequireAuth>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
