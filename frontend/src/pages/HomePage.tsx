import { useMemo, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import Dashboard from '../components/dashboard/Dashboard'
import ProfileBanner from '../components/dashboard/ProfileBanner'
import ChampionBanner from '../components/f1/ChampionBanner'
import LockedPreview from '../components/f1/LockedPreview'
import DriversCard from '../components/home/DriversCard'
import GuestHero from '../components/home/GuestHero'
import LastRaceCard from '../components/home/LastRaceCard'
import NextSessionHero from '../components/home/NextSessionHero'
import PremiumTeaser from '../components/home/PremiumTeaser'
import WeekendCard from '../components/home/WeekendCard'
import { pageWidth } from '../components/layout/page'
import CalendarView, { type CalendarMode } from '../components/schedule/CalendarView'
import { useCalendar } from '../hooks/useCalendar'
import { useLatestRace } from '../hooks/useLatestRace'
import { useNow } from '../hooks/useNow'
import { usePageTitle } from '../hooks/usePageTitle'
import { useSeries } from '../hooks/useSeries'
import { useTimezone } from '../hooks/useTimezone'
import { cx } from '../lib/cx'
import { addDays, dayKey, monthOf } from '../lib/datetime'
import { upcomingSessions } from '../lib/sessions'

const AHEAD_DAYS = 180

export default function HomePage() {
  const { user } = useAuth()
  usePageTitle('')

  if (user?.is_premium) {
    return (
      <>
        <div className="lg:mx-auto lg:w-full lg:max-w-[1280px] lg:px-8 lg:pt-7">
          <ProfileBanner />
        </div>
        <div className={cx(pageWidth, 'pt-5 pb-16 lg:pt-7')}>
          <Dashboard />
        </div>
      </>
    )
  }
  return <Overview />
}

function Overview() {
  const { user } = useAuth()
  const timeZone = useTimezone()
  const now = useNow()
  const { series } = useSeries()
  const today = dayKey(new Date(now), timeZone)
  const { events, loading } = useCalendar({ from: today, to: addDays(today, AHEAD_DAYS) })
  const [month, setMonth] = useState(() => monthOf(today))
  const [mode, setMode] = useState<CalendarMode>('list')
  const { standings, race } = useLatestRace(Boolean(user))

  const byCode = useMemo(() => Object.fromEntries(series.map((item) => [item.code, item])), [series])
  const upcoming = useMemo(() => upcomingSessions(events, now), [events, now])
  const next = upcoming[0] ?? null
  const nextSeries = next ? byCode[next.event.series] : undefined

  const hero = { next, series: nextSeries, timeZone, now, loading }

  if (!user) {
    return (
      <>
        <div className="lg:hidden">
          <GuestHero layout="mobile" {...hero} />
        </div>
        <div className={cx(pageWidth, 'flex flex-col gap-12 pt-5 pb-16 lg:pt-7')}>
          <div className="hidden lg:block">
            <GuestHero layout="desktop" {...hero} />
          </div>
          <CalendarView month={monthOf(today)} compact />
          <LockedPreview />
        </div>
      </>
    )
  }

  return (
    <>
      <div className="lg:hidden">
        <NextSessionHero layout="mobile" {...hero} />
      </div>
      <div className={cx(pageWidth, 'flex flex-col gap-3 pt-4 pb-16 lg:gap-12 lg:pt-7')}>
        <div className="grid items-start gap-5 lg:grid-cols-[791fr_405fr] lg:items-stretch">
          <div className="hidden lg:block">
            <NextSessionHero layout="desktop" {...hero} />
          </div>
          <WeekendCard
            events={events}
            first={next}
            series={byCode}
            timeZone={timeZone}
            now={now}
            loading={loading}
          />
        </div>
        {standings?.champion && (
          <div className="-order-1 lg:order-none">
            <ChampionBanner
              champion={standings.champion}
              team={standings.standings[0]?.constructor ?? null}
              season={standings.season}
            />
          </div>
        )}
        <CalendarView
          month={month}
          onMonthChange={setMonth}
          mode={mode}
          onModeChange={setMode}
          className="hidden lg:flex"
        />
        {Boolean(race?.results.length || standings?.standings.length) && (
          <div className="grid items-start gap-3 lg:grid-cols-2 lg:gap-5">
            {race && race.results.length > 0 && <LastRaceCard race={race} timeZone={timeZone} />}
            {standings && standings.standings.length > 0 && <DriversCard standings={standings} />}
          </div>
        )}
        {!user.is_premium && <PremiumTeaser />}
      </div>
    </>
  )
}
