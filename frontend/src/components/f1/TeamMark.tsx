import { cx } from '../../lib/cx'

type Props = { color?: string; className?: string }

export default function TeamMark({ color, className }: Props) {
  return (
    <span
      className={cx('w-1 shrink-0 rounded-sm', className ?? 'h-5')}
      style={{ backgroundColor: color || 'var(--color-muted)' }}
    />
  )
}
