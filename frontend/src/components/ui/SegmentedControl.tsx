import { cx } from '../../lib/cx'

type Option<T extends string> = { value: T; label: string }

type Props<T extends string> = {
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  tone?: 'surface' | 'accent'
  block?: boolean
}

export default function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  tone = 'surface',
  block = false,
}: Props<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx('rounded-xl bg-surface-2 p-[3px]', block ? 'flex' : 'inline-flex')}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cx(
              'h-8 rounded-[9px] px-3.5 transition',
              block && 'flex-1',
              active && tone === 'accent' && 'bg-accent type-caption-semibold text-on-accent',
              active && tone === 'surface' && 'bg-surface type-caption-semibold text-fg',
              !active && 'type-caption text-muted hover:text-fg',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
