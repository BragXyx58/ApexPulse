import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cx } from '../../lib/cx'

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  aside?: ReactNode
  error?: string
}

export default function TextField({ label, aside, error, className, id, ...props }: Props) {
  const generated = useId()
  const inputId = id ?? generated
  const errorId = `${inputId}-error`

  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <div className="flex items-center justify-between">
        <label htmlFor={inputId} className="type-body-s-semibold text-fg">
          {label}
        </label>
        {aside}
      </div>
      <input
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={cx(
          'h-12 w-full rounded-xl border bg-surface px-3.5 type-body text-fg placeholder:text-[#8a909b] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent',
          error ? 'border-accent' : 'border-line',
        )}
        {...props}
      />
      {error && (
        <p id={errorId} className="type-caption text-accent-text">
          {error}
        </p>
      )}
    </div>
  )
}
