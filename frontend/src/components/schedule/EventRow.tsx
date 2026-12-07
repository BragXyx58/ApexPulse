import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { formatDateRange, formatTime, formatWeekday } from '../../lib/datetime'
import { shortName } from '../../lib/series'
import { mainSession, shortSessionName } from '../../lib/sessions'
import type { CalendarEvent, Series } from '../../types/api'
import SessionPill from './SessionPill'

type Props = {
  event: CalendarEvent
  series?: Series
  timeZone: string
  today: string
  compact?: boolean
  results?: boolean
}

function mobileDetail(event: CalendarEvent, seriesName: string, timeZone: string) {
  if (event.is_cancelled) {
    return `${seriesName}, cancelled`
  }
  const session = mainSession(event)
  if (!session) {
    return seriesName
  }
  const name = session.name.toLowerCase()
  if (!session.start_time) {
    return `${seriesName}, ${name} TBA`
  }
  const weekday = formatWeekday(session.start_time, timeZone)
  return `${seriesName}, ${name} ${weekday} ${formatTime(session.start_time, timeZone)}`
}

export default function EventRow({ event, series, timeZone, today, compact = false, results = false }: Props) {
  const dates = formatDateRange(event.start_date, event.end_date)
  const seriesName = series ? shortName(series) : event.series.toUpperCase()
  const color = series?.color ?? 'var(--color-muted)'
  const past = event.end_date < today
  const main = mainSession(event)
  const place = compact ? (event.circuit?.locality ?? event.circuit?.name) : event.circuit?.name

  return (
    <li className="relative border-t border-line first:border-t-0">
      <Link
        to={`/events/${event.id}`}
        className={cx(
          'flex items-center gap-3 py-3 transition hover:bg-surface-2/60 lg:gap-5 lg:px-[22px]',
          compact ? 'lg:py-4' : 'lg:py-[18px]',
          past && 'opacity-70',
          results && 'lg:pr-[112px]',
        )}
      >
        <span className="w-[46px] shrink-0 type-mono-s-bold text-fg lg:hidden">{dates.days}</span>
        <div className={cx('hidden shrink-0 flex-col lg:flex', compact ? 'w-[90px]' : 'w-24')}>
          <span className="type-mono-l text-fg">{dates.days}</span>
          {!compact && <span className="type-caption-s text-muted">{dates.month}</span>}
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-3 lg:gap-3.5">
          <span
            className={cx('w-[3px] shrink-0 rounded-sm lg:w-1', compact ? 'h-8 lg:h-9' : 'h-8 lg:h-[42px]')}
            style={{ backgroundColor: color }}
          />
          <div className="flex min-w-0 flex-col">
            <span
              className={cx(
                'truncate type-body-s-semibold text-fg',
                compact ? 'lg:type-body-bold' : 'lg:type-heading-s',
                event.is_cancelled && 'line-through',
              )}
            >
              {event.name}
            </span>
            <span className="truncate type-caption-s text-muted lg:hidden">
              {mobileDetail(event, seriesName, timeZone)}
            </span>
            <span className="hidden truncate type-caption text-muted lg:block">
              {place ? `${seriesName}, ${place}` : seriesName}
            </span>
          </div>
        </div>
        {event.is_cancelled ? (
          <span className="hidden shrink-0 type-caption-semibold text-accent-text lg:block">Cancelled</span>
        ) : compact ? (
          main && (
            <span className="hidden shrink-0 items-center gap-1 lg:flex">
              <span className="type-caption text-muted">
                {main.name}
                {main.start_time && `, ${formatWeekday(main.start_time, timeZone)}`}
              </span>
              <span className="type-mono-s-bold text-fg">
                {main.start_time ? formatTime(main.start_time, timeZone) : 'TBA'}
              </span>
            </span>
          )
        ) : (
          <span className="hidden max-w-[62%] shrink-0 flex-wrap justify-end gap-1.5 lg:flex">
            {event.sessions.map((session) => (
              <SessionPill
                key={session.id}
                label={shortSessionName(session)}
                time={session.start_time ? formatTime(session.start_time, timeZone) : 'TBA'}
              />
            ))}
          </span>
        )}
      </Link>
      {results && (
        <Link
          to={`/results/${event.id}`}
          className="absolute top-1/2 right-[22px] hidden h-7 -translate-y-1/2 items-center rounded-[10px] bg-tint px-2.5 type-caption-semibold text-accent-text transition hover:brightness-95 lg:inline-flex"
        >
          Results
        </Link>
      )}
    </li>
  )
}
