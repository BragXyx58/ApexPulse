import type { ButtonHTMLAttributes } from 'react'
import { cx } from '../../lib/cx'

export type ChipState = 'default' | 'selected' | 'picked'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string
  color: string
  state?: ChipState
}

export default function SeriesChip({ label, color, state = 'default', className, type = 'button', ...props }: Props) {
  return (
    <button
      type={type}
      aria-pressed={state !== 'default'}
      className={cx(
        'inline-flex h-9 shrink-0 items-center gap-[7px] rounded-full border px-3 type-caption-semibold transition',
        state === 'default' && 'border-line text-muted hover:text-fg',
        state === 'selected' && 'border-line bg-surface text-fg',
        state === 'picked' && 'border-accent bg-tint text-fg',
        className,
      )}
      {...props}
    >
      <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </button>
  )
}
