import { Outlet } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { cx } from '../../lib/cx'
import Footer from './Footer'
import Header from './Header'
import MobileHeader from './MobileHeader'
import TabBar from './TabBar'

export default function AppLayout() {
  const { user, ready } = useAuth()

  return (
    <div className={cx('flex min-h-dvh flex-col', user && 'pb-[calc(106px+env(safe-area-inset-bottom))] lg:pb-0')}>
      <Header />
      <MobileHeader />
      <main className="flex-1">{ready && <Outlet />}</main>
      <Footer />
      {user && <TabBar />}
    </div>
  )
}
