import { cx } from '../../lib/cx'
import { fullName } from '../../lib/f1'
import type { DriverLine } from '../../types/api'
import Icon from '../ui/Icon'

type Props = {
  drivers: DriverLine[]
  favourites: string[]
  selected: string[]
  limit: number
  onChange: (selected: string[]) => void
}

const QUICK = 5

export default function DriverPicker({ drivers, favourites, selected, limit, onChange }: Props) {
  const quick = drivers.filter(
    (row, index) => index < QUICK || favourites.includes(row.driver.id) || selected.includes(row.driver.id),
  )
  const others = drivers.filter((row) => !quick.includes(row))
  const full = selected.length >= limit

  const toggle = (id: string) => {
    if (selected.includes(id)) {
      if (selected.length > 1) {
        onChange(selected.filter((item) => item !== id))
      }
    } else if (!full) {
      onChange([...selected, id])
    }
  }

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Drivers">
      {quick.map(({ driver, constructor }) => {
        const on = selected.includes(driver.id)
        const favourite = favourites.includes(driver.id)
        return (
          <button
            key={driver.id}
            type="button"
            aria-pressed={on}
            aria-label={`${fullName(driver)}${favourite ? ', favourite' : ''}`}
            onClick={() => toggle(driver.id)}
            className={cx(
              'inline-flex h-9 items-center gap-2 rounded-full border px-3.5 type-caption-semibold transition',
              on ? 'border-fg bg-surface-2 text-fg' : 'border-line text-muted hover:text-fg',
              !on && full && 'opacity-45',
            )}
          >
            <span className="h-[3px] w-3.5 rounded-sm" style={{ backgroundColor: constructor?.color || '#9aa1ad' }} />
            {driver.code}
            {favourite && <Icon name="star" size={11} className="text-accent-text" />}
          </button>
        )
      })}
      {others.length > 0 && (
        <label className="relative inline-flex">
          <span className="sr-only">Other driver</span>
          <select
            value=""
            disabled={full}
            onChange={(event) => toggle(event.target.value)}
            className="h-9 appearance-none rounded-full border border-dashed border-line bg-transparent pr-8 pl-3.5 type-caption-semibold text-muted transition hover:text-fg disabled:opacity-45"
          >
            <option value="">Other driver</option>
            {others.map(({ driver }) => (
              <option key={driver.id} value={driver.id}>
                {driver.code}, {fullName(driver)}
              </option>
            ))}
          </select>
          <Icon
            name="chevron-down"
            size={14}
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
          />
        </label>
      )}
    </div>
  )
}
