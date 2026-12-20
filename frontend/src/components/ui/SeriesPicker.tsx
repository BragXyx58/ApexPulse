import { cx } from '../../lib/cx'
import { shortName } from '../../lib/series'
import type { Series } from '../../types/api'
import SeriesChip from './SeriesChip'

type Props = {
  series: Series[]
  value: string[]
  onChange: (value: string[]) => void
  label?: string
  limit?: number
  error?: string
  className?: string
}

export default function SeriesPicker({
  series,
  value,
  onChange,
  label = 'Favourite series',
  limit,
  error,
  className,
}: Props) {
  const full = limit !== undefined && value.length >= limit

  const toggle = (code: string) => {
    if (value.includes(code)) {
      onChange(value.filter((item) => item !== code))
    } else if (!full) {
      onChange([...value, code])
    }
  }

  return (
    <fieldset className={cx('flex flex-col gap-2', className)}>
      <legend className="mb-2 flex items-baseline gap-1">
        <span className="type-body-s-semibold text-fg">{label}</span>
        {limit !== undefined && (
          <span className="type-body-s-medium text-muted">
            {value.length} of {limit}
          </span>
        )}
      </legend>
      <div className="flex flex-wrap gap-2">
        {series.map((item) => {
          const picked = value.includes(item.code)
          return (
            <SeriesChip
              key={item.code}
              label={shortName(item)}
              color={item.color}
              state={picked ? 'picked' : 'selected'}
              aria-pressed={picked}
              disabled={!picked && full}
              onClick={() => toggle(item.code)}
              className="h-11 disabled:cursor-not-allowed disabled:opacity-50 lg:h-9"
            />
          )
        })}
      </div>
      {error && <p className="type-caption text-accent-text">{error}</p>}
    </fieldset>
  )
}
