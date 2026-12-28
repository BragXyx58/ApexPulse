import { useMemo, useState } from 'react'
import { useAuth } from '../../auth/useAuth'
import { useCalendar } from '../../hooks/useCalendar'
import { useFavorites } from '../../hooks/useFavorites'
import { useSeries } from '../../hooks/useSeries'
import { useTimezone } from '../../hooks/useTimezone'
import { cx } from '../../lib/cx'
import { dayKey, monthBounds, monthTitle, shiftMonth, type Month } from '../../lib/datetime'
import { resultsReady } from '../../lib/f1'
import IconButton from '../ui/IconButton'
import SegmentedControl from '../ui/SegmentedControl'
import EventRow from './EventRow'
import MonthGrid from './MonthGrid'
import SeriesFilter from './SeriesFilter'

export type CalendarMode = 'list' | 'month'

type Props = {
  month: Month
  onMonthChange?: (month: Month) => void
  mode?: CalendarMode
  onModeChange?: (mode: CalendarMode) => void
  compact?: boolean
  heading?: 'h1' | 'h2'
  className?: string
}

export default function CalendarView({
  month,
  onMonthChange,
  mode = 'list',
  onModeChange,
  compact = false,
  heading: Heading = 'h2',
  className,
}: Props) {
  const { user } = useAuth()
  const timeZone = useTimezone()
  const { series, failed: seriesFailed } = useSeries()
  const { favorites, ready } = useFavorites()
  const [picked, setPicked] = useState<string[] | null>(null)
  const today = dayKey(new Date(), timeZone)
  const { first, last } = monthBounds(month)
  const codes = useMemo(() => series.map((item) => item.code), [series])
  const { events, loading, failed } = useCalendar(codes.length ? { from: first, to: last, series: codes } : null)

  const defaults = favorites.length ? favorites : codes
  const visible = picked ?? defaults
  const byCode = useMemo(() => Object.fromEntries(series.map((item) => [item.code, item])), [series])
  const shown = events.filter((event) => visible.includes(event.series))
  const title = monthTitle(month, Number(today.slice(0, 4)))
  const usingFavorites = Boolean(user && favorites.length) && picked === null
  const now = new Date().getTime()

  return (
    <section className={cx('flex flex-col gap-2.5 lg:gap-[18px]', className)}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-3 lg:flex-nowrap lg:gap-4">
            <Heading className="type-display-s text-fg lg:min-w-[164px] lg:type-display-l">{title}</Heading>
            {onMonthChange && (
              <div className="ml-auto flex gap-1 lg:ml-0">
                <IconButton
                  icon="chevron-left"
                  label="Previous month"
                  onClick={() => onMonthChange(shiftMonth(month, -1))}
                  className="size-9 rounded-[10px] bg-surface"
                />
                <IconButton
                  icon="chevron-right"
                  label="Next month"
                  onClick={() => onMonthChange(shiftMonth(month, 1))}
                  className="size-9 rounded-[10px] bg-surface"
                />
              </div>
            )}
            {onModeChange && (
              <div className="w-full lg:w-auto">
                <SegmentedControl
                  label="View"
                  options={[
                    { value: 'list', label: 'List' },
                    { value: 'month', label: 'Month' },
                  ]}
                  value={mode}
                  onChange={onModeChange}
                  block
                />
              </div>
            )}
          </div>
          <SeriesFilter series={series} visible={visible} onChange={setPicked} />
        </div>
        {usingFavorites && !compact && (
          <p className="type-caption text-muted">
            Showing your {favorites.length} series. Free accounts can follow up to 3, Premium has no limit.
          </p>
        )}
      </div>
      {mode === 'month' ? (
        <MonthGrid month={month} events={shown} series={byCode} today={today} />
      ) : (
        <div className="rounded-[18px] border border-line bg-surface px-3.5 lg:rounded-[22px] lg:px-0">
          {failed || seriesFailed ? (
            <p className="py-6 text-center type-body-s text-muted">Could not load the calendar. Try again later.</p>
          ) : loading || !ready || !series.length ? (
            <p className="py-6 text-center type-body-s text-muted">Loading the calendar…</p>
          ) : shown.length ? (
            <ul>
              {shown.map((event) => (
                <EventRow
                  key={event.id}
                  event={event}
                  series={byCode[event.series]}
                  timeZone={timeZone}
                  today={today}
                  compact={compact}
                  results={Boolean(user) && event.series === 'f1' && resultsReady(event, now)}
                />
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center type-body-s text-muted">
              {visible.length ? `No events in ${title} for the selected series.` : 'Pick at least one series.'}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
