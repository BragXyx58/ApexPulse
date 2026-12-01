import { cx } from '../../lib/cx'

type Props = { kind?: 'pro' | 'fastest-lap'; className?: string }

export default function Badge({ kind = 'pro', className }: Props) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-md px-1.5 py-px type-label',
        kind === 'pro' ? 'bg-tint text-accent-text' : 'bg-fastest-lap text-white',
        className,
      )}
    >
      {kind === 'pro' ? 'Pro' : 'FL'}
    </span>
  )
}
