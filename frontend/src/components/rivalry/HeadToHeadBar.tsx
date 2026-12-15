import { cx } from '../../lib/cx'
import { formatPoints } from '../../lib/f1'

type Props = {
  label: string
  values: [number, number]
  colors: [string, string]
  size?: 's' | 'm'
}

export default function HeadToHeadBar({ label, values, colors, size = 'm' }: Props) {
  const [a, b] = values
  const share = a + b > 0 ? (a / (a + b)) * 100 : 50

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className={cx('text-fg', size === 'm' ? 'type-mono-m' : 'type-mono-s-bold')}>{formatPoints(a)}</span>
        <span className="truncate type-caption text-muted">{label}</span>
        <span className={cx('text-fg', size === 'm' ? 'type-mono-m' : 'type-mono-s-bold')}>{formatPoints(b)}</span>
      </div>
      <div className="flex h-1.5 gap-1" aria-hidden="true">
        <span className="rounded-full" style={{ width: `${share}%`, backgroundColor: colors[0] }} />
        <span className="flex-1 rounded-full" style={{ backgroundColor: colors[1] }} />
      </div>
    </div>
  )
}
