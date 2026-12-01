import type { InputHTMLAttributes, ReactNode } from 'react'
import { cx } from '../../lib/cx'
import Icon from './Icon'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  children: ReactNode
  error?: string
}

export default function Checkbox({ children, error, className, ...props }: Props) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label className="flex cursor-pointer gap-2.5">
        <input type="checkbox" className="peer sr-only" {...props} />
        <span
          className={cx(
            'mt-px inline-flex size-5 shrink-0 items-center justify-center rounded border bg-surface text-on-accent transition peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-accent lg:size-[18px] [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100',
            error ? 'border-accent' : 'border-line',
          )}
        >
          <Icon name="check" size={14} />
        </span>
        <span className="type-caption text-muted">{children}</span>
      </label>
      {error && <p className="type-caption text-accent-text">{error}</p>}
    </div>
  )
}
