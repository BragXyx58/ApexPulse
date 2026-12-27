import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import GuestOnly from './auth/GuestOnly'
import RequireAuth from './auth/RequireAuth'
import AppLayout from './components/layout/AppLayout'
import CalendarPage from './pages/CalendarPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import HomePage from './pages/HomePage'
import {
  AnalyticsPage,
  BillingReturnPage,
  DriverPage,
  EventPage,
  LegalPage,
  PricingPage,
  ReportsPage,
  ResultsPage,
  RivalryPage,
  SearchPage,
  SettingsPage,
  StandingsPage,
  TeamPage,
} from './pages/lazy'
import NotFoundPage from './pages/NotFoundPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import SignInPage from './pages/SignInPage'
import SignUpPage from './pages/SignUpPage'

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
