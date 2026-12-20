import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import GuestOnly from './auth/GuestOnly'
import RequireAuth from './auth/RequireAuth'
import AppLayout from './components/layout/AppLayout'
import AnalyticsPage from './pages/AnalyticsPage'
import BillingReturnPage from './pages/BillingReturnPage'
import CalendarPage from './pages/CalendarPage'
import DriverPage from './pages/DriverPage'
import EventPage from './pages/EventPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import HomePage from './pages/HomePage'
import LegalPage from './pages/LegalPage'
import NotFoundPage from './pages/NotFoundPage'
import PricingPage from './pages/PricingPage'
import ReportsPage from './pages/ReportsPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import ResultsPage from './pages/ResultsPage'
import RivalryPage from './pages/RivalryPage'
import SearchPage from './pages/SearchPage'
import SettingsPage from './pages/SettingsPage'
import SignInPage from './pages/SignInPage'
import SignUpPage from './pages/SignUpPage'
import StandingsPage from './pages/StandingsPage'
import TeamPage from './pages/TeamPage'

export const routes: RouteObject[] = [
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
      { path: 'results', element: <ResultsPage /> },
      { path: 'results/:id', element: <ResultsPage /> },
      { path: 'standings', element: <StandingsPage /> },
      { path: 'drivers/:id', element: <DriverPage /> },
      { path: 'teams/:id', element: <TeamPage /> },
      { path: 'analytics', element: <AnalyticsPage /> },
      { path: 'analytics/:id', element: <AnalyticsPage /> },
      { path: 'rivalry', element: <RivalryPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'pricing', element: <PricingPage /> },
      { path: 'terms', element: <LegalPage page="terms" /> },
      { path: 'privacy', element: <LegalPage page="privacy" /> },
      { path: 'refunds', element: <LegalPage page="refunds" /> },
      { path: 'contact', element: <LegalPage page="contact" /> },
      {
        path: 'billing/return',
        element: (
          <RequireAuth>
            <BillingReturnPage />
          </RequireAuth>
        ),
      },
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
]

export const router = createBrowserRouter(routes)
