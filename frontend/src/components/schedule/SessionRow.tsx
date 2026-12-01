import { cx } from '../../lib/cx'
import { formatDayNumber, formatTime, formatWeekday } from '../../lib/datetime'
import type { EventSession } from '../../types/api'

type Props = {
  session: EventSession
  detail: string
  color: string
  timeZone: string
  past?: boolean
}

export default function SessionRow({ session, detail, color, timeZone, past = false }: Props) {
  const start = session.start_time

  return (
    <li className={cx('flex items-center gap-3 border-t border-line py-2.5 first:border-t-0', past && 'opacity-60')}>
      <div className="flex w-[38px] shrink-0 flex-col items-center">
        {start && (
          <>
            <span className="type-caption-s text-muted">{formatWeekday(start, timeZone)}</span>
            <span className="type-mono-m text-fg">{formatDayNumber(start, timeZone)}</span>
          </>
        )}
      </div>
      <span className="h-[30px] w-[3px] shrink-0 rounded-sm" style={{ backgroundColor: color }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate type-body-s-semibold text-fg">{session.name}</span>
        <span className="truncate type-caption-s text-muted">{detail}</span>
      </div>
      <span className="shrink-0 type-mono-s-medium text-fg">{start ? formatTime(start, timeZone) : 'TBA'}</span>
    </li>
  )
}
