import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { addDays, monthBounds, weekdayIndex, type Month } from '../../lib/datetime'
import type { CalendarEvent, Series } from '../../types/api'

type Props = {
  month: Month
  events: CalendarEvent[]
  series: Record<string, Series>
  today: string
}

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const VISIBLE = 3

export default function MonthGrid({ month, events, series, today }: Props) {
  const { first, last } = monthBounds(month)
  const start = addDays(first, -weekdayIndex(first))
  const end = addDays(last, 6 - weekdayIndex(last))
  const days: string[] = []
  for (let day = start; day <= end; day = addDays(day, 1)) {
    days.push(day)
  }

  return (
    <div className="overflow-hidden rounded-[18px] border border-line bg-surface lg:rounded-[22px]">
      <div className="grid grid-cols-7 border-b border-line">
        {weekdays.map((weekday) => (
          <span key={weekday} className="py-2 text-center type-caption-s text-muted">
            {weekday}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-px bg-line">
        {days.map((day) => {
          const outside = day < first || day > last
          const dayEvents = events.filter((event) => event.start_date <= day && event.end_date >= day)
          return (
            <div
              key={day}
              className={cx(
                'flex min-h-14 flex-col gap-1 bg-surface p-1.5 lg:min-h-[108px] lg:p-2',
                outside && 'bg-surface-2/50',
              )}
            >
              <span
                className={cx(
                  'inline-flex size-6 items-center justify-center self-start rounded-full type-mono-xs',
                  day === today ? 'bg-accent text-on-accent' : outside ? 'text-muted' : 'text-fg',
                )}
              >
                {Number(day.slice(8))}
              </span>
              <div className="flex flex-wrap gap-1 lg:hidden">
                {dayEvents.map((event) => (
                  <span
                    key={event.id}
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: series[event.series]?.color }}
                  />
                ))}
              </div>
              <div className="hidden flex-col gap-1 lg:flex">
                {dayEvents.slice(0, VISIBLE).map((event) => (
                  <Link
                    key={event.id}
                    to={`/events/${event.id}`}
                    className={cx(
                      'flex items-center gap-1.5 rounded-md bg-surface-2 px-1.5 py-0.5 transition hover:bg-tint',
                      event.is_cancelled && 'line-through opacity-60',
                    )}
                  >
                    <span
                      className="h-3 w-[3px] shrink-0 rounded-sm"
                      style={{ backgroundColor: series[event.series]?.color }}
                    />
                    <span className="truncate type-caption-s text-fg">{event.name}</span>
                  </Link>
                ))}
                {dayEvents.length > VISIBLE && (
                  <span className="px-1.5 type-caption-s text-muted">+{dayEvents.length - VISIBLE} more</span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
