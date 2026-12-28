import { useAuth } from '../auth/useAuth'
import { pageWidth } from '../components/layout/page'
import AccountCard from '../components/settings/AccountCard'
import CalendarFeedCard from '../components/settings/CalendarFeedCard'
import DeleteAccountCard from '../components/settings/DeleteAccountCard'
import FavoritesCard from '../components/settings/FavoritesCard'
import InstallAppCard from '../components/settings/InstallAppCard'
import NotificationsCard from '../components/settings/NotificationsCard'
import PasswordCard from '../components/settings/PasswordCard'
import PremiumCard from '../components/settings/PremiumCard'
import SubscriptionCard from '../components/settings/SubscriptionCard'
import TeamFavouritesCard from '../components/settings/TeamFavouritesCard'
import ThemeCard from '../components/settings/ThemeCard'
import TimezoneCard from '../components/settings/TimezoneCard'
import { usePageTitle } from '../hooks/usePageTitle'
import { cx } from '../lib/cx'

export default function SettingsPage() {
  const { user } = useAuth()
  usePageTitle('Settings')

  if (!user) {
    return null
  }

  return (
    <div className={cx(pageWidth, 'flex flex-col gap-6 pt-6 pb-16 lg:pt-7')}>
      <h1 className="type-display-title text-fg">Settings</h1>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <AccountCard />
          <TimezoneCard user={user} />
          <FavoritesCard />
          <TeamFavouritesCard />
          <ThemeCard />
        </div>
        <div className="flex flex-col gap-5">
          {user.is_premium ? <SubscriptionCard /> : <PremiumCard />}
          <CalendarFeedCard />
          <NotificationsCard />
          <InstallAppCard />
          <PasswordCard />
          <DeleteAccountCard />
        </div>
      </div>
    </div>
  )
}
