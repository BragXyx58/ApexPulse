import { Suspense } from 'react'
import { Outlet, useMatch } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { cx } from '../../lib/cx'
import Footer from './Footer'
import Header from './Header'
import MobileHeader from './MobileHeader'
import TabBar from './TabBar'

export default function AppLayout() {
  const { user, ready } = useAuth()
  const home = useMatch('/')

  return (
    <div
      className={cx('relative flex min-h-dvh flex-col', user && 'pb-[calc(106px+env(safe-area-inset-bottom))] lg:pb-0')}
    >
      <Header />
      <MobileHeader overlay={Boolean(home)} />
      <main className="flex-1">
        <Suspense fallback={null}>{ready && <Outlet />}</Suspense>
      </main>
      <Footer />
      {user && <TabBar />}
    </div>
  )
}
