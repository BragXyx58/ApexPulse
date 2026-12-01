import { createBrowserRouter } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout'
import HomePage from './pages/HomePage'
import NotFoundPage from './pages/NotFoundPage'
import UiKitPage from './pages/UiKitPage'

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      ...(import.meta.env.DEV ? [{ path: 'ui', element: <UiKitPage /> }] : []),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
