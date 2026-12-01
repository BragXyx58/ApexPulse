import { Link } from 'react-router-dom'
import { addDays, dayKey, formatShortRange, weekdayIndex } from '../../lib/datetime'
import { shortName } from '../../lib/series'
import { shortEventName, type UpcomingSession } from '../../lib/sessions'
import type { CalendarEvent, Series } from '../../types/api'
import SessionRow from '../schedule/SessionRow'

type Props = {
  events: CalendarEvent[]
  first: UpcomingSession | null
  series: Record<string, Series>
  timeZone: string
  now: number
  loading: boolean
}

const LIMIT = 8

export default function WeekendCard({ events, first, series, timeZone, now, loading }: Props) {
  const today = dayKey(new Date(now), timeZone)
  let title = 'This weekend'
  let range = ''
  let sessions: { event: CalendarEvent; session: CalendarEvent['sessions'][number]; start: string }[] = []

  if (first) {
    const firstDay = dayKey(first.session.start_time, timeZone)
    const sunday = addDays(firstDay, 6 - weekdayIndex(firstDay))
    const friday = addDays(sunday, -2)
    const from = firstDay < friday ? firstDay : friday
    if (addDays(today, 6 - weekdayIndex(today)) !== sunday) {
      title = 'Next race weekend'
    }
    range = formatShortRange(from, sunday)
    sessions = events
      .filter((event) => !event.is_cancelled)
      .flatMap((event) =>
        event.sessions.flatMap((session) => {
          if (!session.start_time) {
            return []
          }
          const day = dayKey(session.start_time, timeZone)
          return day >= from && day <= sunday ? [{ event, session, start: session.start_time }] : []
        }),
      )
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  }

  return (
    <section className="flex flex-col rounded-[18px] border border-line bg-surface px-3.5 py-1 lg:gap-1.5 lg:rounded-[28px] lg:p-[22px]">
      <div className="flex items-center justify-between pt-3 pb-1.5 lg:p-0">
        <h2 className="type-heading-s text-fg lg:type-heading-m">{title}</h2>
        <span className="hidden type-caption text-muted lg:inline">{range}</span>
        <Link to="/calendar" className="type-caption-semibold text-accent-text lg:hidden">
          Calendar
        </Link>
      </div>
      {sessions.length ? (
        <ul>
          {sessions.slice(0, LIMIT).map(({ event, session, start }) => {
            const item = series[event.series]
            return (
              <SessionRow
                key={session.id}
                session={session}
                detail={`${item ? shortName(item) : event.series.toUpperCase()}, ${shortEventName(event.name)}`}
                color={item?.color ?? 'var(--color-muted)'}
                timeZone={timeZone}
                past={Date.parse(start) <= now}
              />
            )
          })}
        </ul>
      ) : (
        <p className="py-4 type-body-s text-muted">
          {loading ? 'Loading sessions…' : 'Nothing is scheduled yet. New sessions appear as series announce them.'}
        </p>
      )}
    </section>
  )
}
