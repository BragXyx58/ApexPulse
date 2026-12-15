import { useState } from 'react'
import { useApi } from '../../hooks/useApi'
import { teamName } from '../../lib/f1'
import type { ConstructorsResponse, Favorites } from '../../types/api'
import FavouritesPicker, { type Picked } from '../f1/FavouritesPicker'
import Button from '../ui/Button'
import Card from '../ui/Card'

export default function TeamFavouritesCard() {
  const [picking, setPicking] = useState(false)
  const [edited, setEdited] = useState<Picked | null>(null)
  const { data: saved } = useApi<Favorites>('/me/favorites/')
  const favourites = edited ?? saved
  const { data: grid } = useApi<ConstructorsResponse>('/f1/constructors/')

  const teams = grid?.constructors ?? []
  const drivers = teams.flatMap((row) => row.drivers.map((driver) => ({ driver, color: row.constructor.color })))
  const chips = [
    ...(favourites?.drivers ?? []).map((id) => {
      const found = drivers.find((item) => item.driver.id === id)
      return { id, label: found?.driver.code || id, color: found?.color }
    }),
    ...(favourites?.constructors ?? []).map((id) => {
      const found = teams.find((row) => row.constructor.id === id)
      return { id, label: found ? teamName(found.constructor) : id, color: found?.constructor.color }
    }),
  ]

  return (
    <Card
      title="F1 drivers and teams"
      description="Your favourites fill My drivers and Rivalry on the dashboard and are marked in results."
    >
      {favourites ? (
        chips.length ? (
          <div className="flex flex-wrap gap-2">
            {chips.map((chip) => (
              <span
                key={chip.id}
                className="inline-flex h-8 items-center gap-2 rounded-full border border-line px-3 type-caption-semibold text-fg"
              >
                <span className="h-3 w-1 rounded-full" style={{ backgroundColor: chip.color || '#9aa1ad' }} />
                {chip.label}
              </span>
            ))}
          </div>
        ) : (
          <p className="type-caption text-muted">No favourites yet.</p>
        )
      ) : (
        <p className="type-caption text-muted">Loading…</p>
      )}
      <div>
        <Button variant="secondary" icon="star" onClick={() => setPicking(true)}>
          Edit favourites
        </Button>
      </div>
      {picking && (
        <FavouritesPicker
          onClose={(changed) => {
            setPicking(false)
            if (changed) {
              setEdited(changed)
            }
          }}
        />
      )}
    </Card>
  )
}
