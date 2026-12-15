import { useState } from 'react'
import { useApi } from '../../hooks/useApi'
import { cx } from '../../lib/cx'
import { addFavourite, removeFavourite, type FavouriteKind } from '../../lib/favourites'
import { fullName, teamName } from '../../lib/f1'
import type { ConstructorsResponse, Favorites } from '../../types/api'
import Button from '../ui/Button'
import Icon from '../ui/Icon'
import Sheet from '../ui/Sheet'

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export type Picked = Record<FavouriteKind, string[]>

type Props = { onClose: (changed: Picked | null) => void }

function Star({ on, label, pending, onClick }: { on: boolean; label: string; pending: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      disabled={pending}
      onClick={onClick}
      className={cx(
        'flex size-9 shrink-0 items-center justify-center rounded-full transition disabled:opacity-60',
        on ? 'bg-tint text-accent-text' : 'text-muted hover:bg-surface-2 hover:text-fg',
      )}
    >
      <Icon name="star" size={17} className={on ? undefined : 'opacity-40'} />
    </button>
  )
}

export default function FavouritesPicker({ onClose }: Props) {
  const { data: grid } = useApi<ConstructorsResponse>('/f1/constructors/')
  const { data: saved } = useApi<Favorites>('/me/favorites/')
  const [edited, setPicked] = useState<Picked | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [changed, setChanged] = useState(false)
  const picked = edited ?? (saved ? { drivers: saved.drivers, constructors: saved.constructors } : null)

  const toggle = async (kind: FavouriteKind, id: string) => {
    if (!picked) {
      return
    }
    const on = picked[kind].includes(id)
    setPending(`${kind}:${id}`)
    try {
      await (on ? removeFavourite(kind, id) : addFavourite(kind, id))
      setPicked({ ...picked, [kind]: on ? picked[kind].filter((item) => item !== id) : [...picked[kind], id] })
      setChanged(true)
    } finally {
      setPending(null)
    }
  }

  const close = () => onClose(changed ? picked : null)
  const count = picked ? picked.drivers.length + picked.constructors.length : 0

  return (
    <Sheet
      title="Favourite drivers and teams"
      description="Tap a star. The first two drivers meet in Rivalry on your dashboard, the first team gets its own rivalry."
      onClose={close}
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="type-caption text-muted">
            {picked
              ? `${plural(picked.drivers.length, 'driver')}, ${plural(picked.constructors.length, 'team')}`
              : 'Loading…'}
          </span>
          <Button variant="accent" onClick={close}>
            {count ? 'Done' : 'Close'}
          </Button>
        </div>
      }
    >
      {grid && picked ? (
        <div className="grid gap-3 md:grid-cols-2">
          {grid.constructors.map((row) => {
            const team = row.constructor
            const color = team.color || '#9aa1ad'
            const teamOn = picked.constructors.includes(team.id)
            return (
              <section
                key={team.id}
                className={cx(
                  'flex flex-col rounded-[18px] border p-1.5 transition',
                  teamOn ? 'border-accent/50 bg-tint/40' : 'border-line',
                )}
              >
                <div className="flex items-center gap-3 py-1 pr-0.5 pl-3">
                  <span className="h-6 w-1 rounded-full" style={{ backgroundColor: color }} />
                  <span className="flex-1 truncate type-body-s-semibold text-fg">{teamName(team)}</span>
                  <span className="type-mono-xs text-muted">{row.position ? `P${row.position}` : ''}</span>
                  <Star
                    on={teamOn}
                    label={`${teamOn ? 'Remove' : 'Add'} ${teamName(team)} ${teamOn ? 'from' : 'to'} favourites`}
                    pending={pending === `constructors:${team.id}`}
                    onClick={() => toggle('constructors', team.id)}
                  />
                </div>
                {row.drivers.map((driver) => {
                  const on = picked.drivers.includes(driver.id)
                  return (
                    <div
                      key={driver.id}
                      className="flex items-center gap-3 rounded-xl py-0.5 pr-0.5 pl-3 hover:bg-surface-2"
                    >
                      <span className="w-9 type-mono-s-bold" style={{ color }}>
                        {driver.code}
                      </span>
                      <span className="flex-1 truncate type-body-s text-fg">{fullName(driver)}</span>
                      <Star
                        on={on}
                        label={`${on ? 'Remove' : 'Add'} ${fullName(driver)} ${on ? 'from' : 'to'} favourites`}
                        pending={pending === `drivers:${driver.id}`}
                        onClick={() => toggle('drivers', driver.id)}
                      />
                    </div>
                  )
                })}
              </section>
            )
          })}
        </div>
      ) : (
        <p className="py-10 text-center type-body-s text-muted">Loading the grid…</p>
      )}
    </Sheet>
  )
}
