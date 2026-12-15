import { useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { defaultReportStyle, loadReportStyle, saveReportStyle, type ReportStyle } from '../lib/reports'
import { useTheme } from '../theme/useTheme'
import type { ConstructorsResponse, DriversResponse, Favorites } from '../types/api'
import { useApi } from './useApi'

export function useReportStyle() {
  const { user } = useAuth()
  const { theme } = useTheme()
  const premium = Boolean(user?.is_premium)
  const favourites = useApi<Favorites>(premium ? '/me/favorites/' : null)
  const drivers = useApi<DriversResponse>(premium ? '/f1/drivers/' : null)
  const teams = useApi<ConstructorsResponse>(premium ? '/f1/constructors/' : null)
  const [saved, setSaved] = useState<ReportStyle | null>(() => (user ? loadReportStyle(user.id) : null))

  const style = saved ?? (user ? defaultReportStyle(theme, user, favourites.data) : null)
  const update = (next: ReportStyle) => {
    if (user) {
      saveReportStyle(user.id, next)
    }
    setSaved(next)
  }

  const liked = favourites.data
  const favouriteDrivers = (drivers.data?.drivers ?? [])
    .filter((row) => liked?.drivers.includes(row.driver.id))
    .map((row) => ({
      id: row.driver.id,
      label: `${row.driver.first_name} ${row.driver.last_name}`,
      color: row.constructor?.color,
    }))
  const favouriteTeams = (teams.data?.constructors ?? [])
    .filter((row) => liked?.constructors.includes(row.constructor.id))
    .map((row) => row.constructor)
  const accents = [user?.theme, ...favouriteTeams].filter(
    (team, index, all): team is NonNullable<typeof team> =>
      Boolean(team) && all.findIndex((other) => other?.id === team?.id) === index,
  )

  return {
    style,
    update,
    ready: Boolean(saved) || !favourites.loading,
    favouriteDrivers,
    favouriteTeams,
    accents,
  }
}
