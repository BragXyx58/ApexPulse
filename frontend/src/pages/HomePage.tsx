import { useMemo, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import GuestHero from '../components/home/GuestHero'
import NextSessionHero from '../components/home/NextSessionHero'
import WeekendCard from '../components/home/WeekendCard'
import { pageWidth } from '../components/layout/page'
import CalendarView, { type CalendarMode } from '../components/schedule/CalendarView'
import { useCalendar } from '../hooks/useCalendar'
import { useNow } from '../hooks/useNow'
import { useSeries } from '../hooks/useSeries'
import { useTimezone } from '../hooks/useTimezone'
import { cx } from '../lib/cx'
import { addDays, dayKey, monthOf } from '../lib/datetime'
import { upcomingSessions } from '../lib/sessions'

const AHEAD_DAYS = 180

export default function HomePage() {
  const { user } = useAuth()
  const timeZone = useTimezone()
  const now = useNow()
  const { series } = useSeries()
  const today = dayKey(new Date(now), timeZone)
  const { events, loading } = useCalendar({ from: today, to: addDays(today, AHEAD_DAYS) })
  const [month, setMonth] = useState(() => monthOf(today))
  const [mode, setMode] = useState<CalendarMode>('list')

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
        </div>
      </>
    )
  }

  return (
    <>
      <div className="lg:hidden">
        <NextSessionHero layout="mobile" {...hero} />
      </div>
      <div className={cx(pageWidth, 'flex flex-col gap-12 pt-4 pb-16 lg:pt-7')}>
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
        <CalendarView
          month={month}
          onMonthChange={setMonth}
          mode={mode}
          onModeChange={setMode}
          className="hidden lg:flex"
        />
      </div>
    </>
  )
}
