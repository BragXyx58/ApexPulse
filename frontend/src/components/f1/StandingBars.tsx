import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { formatPoints } from '../../lib/f1'

export type BarRow = {
  key: string
  to: string
  position: number
  name: string
  points: number
  color?: string
  favourite?: boolean
}

type Props = { rows: BarRow[]; size?: 'm' | 's' }

export default function StandingBars({ rows, size = 'm' }: Props) {
  const top = Math.max(...rows.map((row) => row.points), 1)

  return (
    <ul className="flex flex-col gap-1">
      {rows.map((row) => (
        <li key={row.key}>
          <Link
            to={row.to}
            className={cx(
              'flex items-center gap-3 rounded-xl px-2.5 transition hover:bg-surface-2/60',
              size === 'm' ? 'py-2' : 'py-1.5',
              row.favourite && 'bg-tint hover:bg-tint',
            )}
          >
            <span className="w-5 shrink-0 type-mono-s text-muted">{row.position}</span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate type-body-s-semibold text-fg">{row.name}</span>
                <span className="type-mono-s-bold text-fg">{formatPoints(row.points)}</span>
              </div>
              <span className="h-1 overflow-hidden rounded-full bg-surface-2">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${(row.points / top) * 100}%`, backgroundColor: row.color || 'var(--color-muted)' }}
                />
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
