import { cx } from '../../lib/cx'

type Props = { email: string; premium?: boolean; className?: string }

export default function Avatar({ email, premium, className }: Props) {
  return (
    <span
      className={cx(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-full type-body-s-semibold uppercase',
        premium ? 'bg-accent text-on-accent' : 'border border-line bg-surface-2 text-fg',
        className,
      )}
    >
      {email.charAt(0)}
    </span>
  )
}
