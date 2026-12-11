import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { formatSessionDay, formatShortRange, formatTime } from '../../lib/datetime'
import type { Finisher, SeasonEvent } from '../../types/api'
import TeamMark from './TeamMark'

type Props = {
  event: SeasonEvent
  timeZone: string
  isFavourite: (row: Finisher) => boolean
  analytics: boolean
}

const labels = { next: 'Next', upcoming: 'Ahead', cancelled: 'Cancelled', finished: '' }

function Podium({ rows, isFavourite }: { rows: Finisher[]; isFavourite: Props['isFavourite'] }) {
  return (
    <ol className="flex flex-col">
      {rows.map((row, index) => (
        <li
          key={row.driver.id}
          className={cx(
            'flex items-center gap-2.5 border-t border-line px-1 py-1.5',
            isFavourite(row) && 'rounded-md border-transparent bg-tint',
          )}
        >
          <span className="w-3 type-mono-s-bold text-fg">{index + 1}</span>
          <TeamMark color={row.constructor.color} className="h-4" />
          <span className="truncate type-body-s-semibold text-fg">{row.driver.last_name}</span>
          <span className="ml-auto type-mono-s text-muted">{row.driver.code}</span>
        </li>
      ))}
    </ol>
  )
}

export default function SeasonEventCard({ event, timeZone, isFavourite, analytics }: Props) {
  const finished = event.status === 'finished'
  const cancelled = event.status === 'cancelled'
  const place = [event.circuit?.name, event.circuit?.country].filter(Boolean).join(' · ')
  const winner = event.podium[0]?.constructor.color
  const start = event.race_start
  const note = cancelled
    ? 'This round will not take place.'
    : start
      ? `Race on ${formatSessionDay(start, timeZone, true)}, ${formatTime(start, timeZone)}`
      : 'Race time to be confirmed.'

  return (
    <article
      className={cx(
        'group relative flex flex-col gap-3 overflow-hidden rounded-[18px] border border-line bg-surface p-4 transition focus-within:border-muted hover:border-muted',
        event.status === 'next' && 'border-accent',
        cancelled && 'opacity-60',
      )}
    >
      {winner && <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: winner }} />}
      <div className="flex items-center gap-2 type-caption text-muted">
        <span className="type-mono-s-bold text-fg">R{String(event.round).padStart(2, '0')}</span>
        <span>{formatShortRange(event.start_date, event.end_date)}</span>
        {event.sprint && <span className="rounded-md bg-surface-2 px-1.5 py-px type-label text-fg">Sprint</span>}
        {labels[event.status] && (
          <span
            className={cx(
              'ml-auto rounded-md px-1.5 py-px type-label',
              event.status === 'next' ? 'bg-tint text-accent-text' : 'bg-surface-2 text-muted',
            )}
          >
            {labels[event.status]}
          </span>
        )}
      </div>
      <div className="flex flex-col">
        <h2 className={cx('type-heading-s text-fg group-hover:underline', cancelled && 'line-through')}>
          <Link
            to={finished ? `/results/${event.id}` : `/events/${event.id}`}
            className="after:absolute after:inset-0 focus:outline-none"
          >
            {event.name}
          </Link>
        </h2>
        <p className="truncate type-caption text-muted">{place}</p>
      </div>
      {finished ? (
        <div className="mt-auto flex flex-col gap-2">
          <Podium rows={event.podium} isFavourite={isFavourite} />
          {(event.pole || analytics) && (
            <div className="flex items-center gap-1.5 px-1 type-caption-s text-muted">
              {event.pole && (
                <>
                  Pole
                  <TeamMark color={event.pole.constructor.color} className="h-3" />
                  <span className="type-caption-s-bold text-fg">{event.pole.driver.last_name}</span>
                </>
              )}
              {analytics && (
                <Link
                  to={`/analytics/${event.id}`}
                  className="relative z-10 ml-auto type-caption-semibold text-accent-text transition hover:opacity-80"
                >
                  Analytics ›
                </Link>
              )}
            </div>
          )}
        </div>
      ) : (
        <p className="mt-auto px-1 type-caption text-muted">{note}</p>
      )}
    </article>
  )
}
