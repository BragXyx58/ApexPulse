import type { ButtonHTMLAttributes } from 'react'
import { cx } from '../../lib/cx'
import Icon, { type IconName } from './Icon'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }

export default function IconButton({ icon, label, className, type = 'button', ...props }: Props) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line text-fg transition hover:bg-surface-2',
        className,
      )}
      {...props}
    >
      <Icon name={icon} size={18} />
    </button>
  )
}
