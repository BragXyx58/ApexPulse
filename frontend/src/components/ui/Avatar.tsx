import { cx } from '../../lib/cx'

type Props = { name: string; premium?: boolean; className?: string }

export default function Avatar({ name, premium, className }: Props) {
  return (
    <span
      className={cx(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-full type-body-s-semibold uppercase',
        premium ? 'bg-accent text-on-accent' : 'border border-line bg-surface-2 text-fg',
        className,
      )}
    >
      {name.charAt(0)}
    </span>
  )
}
