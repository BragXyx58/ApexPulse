import { Link } from 'react-router-dom'
import { useNow } from '../../hooks/useNow'
import { countdown, formatTime } from '../../lib/datetime'
import { shortName } from '../../lib/series'
import type { DashboardData } from '../../types/api'
import { block } from './block'

type Props = { data: DashboardData['NEXT_SESSION']; timeZone: string }

function shortEvent(name: string) {
  return name.replace(/ Grand Prix$/, ' GP')
}

export default function NextSessionBlock({ data, timeZone }: Props) {
  const now = useNow()

  if (!data) {
    return (
      <section className={block}>
        <span className="type-caption text-muted">Next session in your series</span>
        <p className="mt-2 type-body-s text-muted">
          Nothing announced yet. The calendar fills up as series publish it.
        </p>
      </section>
    )
  }

  const { series, event, session } = data
  const start = session.start_time
  const day = start
    ? new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'long', day: 'numeric', month: 'short' }).format(
        new Date(start),
      )
    : null
  const parts = start ? countdown(Date.parse(start) - now) : null
  const cells = parts && [
    { value: parts.days, unit: 'days' },
    { value: parts.hours, unit: 'hours' },
    { value: parts.minutes, unit: 'min' },
    { value: parts.seconds, unit: 'sec' },
  ]

  return (
    <section className={block}>
      <span className="type-caption text-muted">Next session in your series</span>
      <Link to={`/events/${event.id}`} className="mt-2 type-body-semibold text-fg hover:underline lg:type-heading-s">
        {shortEvent(event.name)}, {session.name}
      </Link>
      <span className="type-caption text-muted">
        {shortName(series)}, {start && day ? `${day} at ${formatTime(start, timeZone)}` : 'time to be announced'}
      </span>
      {cells && (
        <div className="mt-3 flex gap-2" role="timer" aria-live="off">
          {cells.map((cell) => (
            <div key={cell.unit} className="flex flex-1 flex-col items-center rounded-xl bg-tint py-1.5">
              <span className="type-mono-l text-accent-text">{cell.value}</span>
              <span className="type-caption-s text-muted">{cell.unit}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
