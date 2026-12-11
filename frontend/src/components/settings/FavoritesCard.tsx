import { useEffect, useState } from 'react'
import { api, apiError } from '../../api/client'
import { useAuth } from '../../auth/useAuth'
import { useSeries } from '../../hooks/useSeries'
import { formError } from '../../lib/errors'
import { FREE_SERIES_LIMIT } from '../../lib/series'
import type { ApiError } from '../../types/api'
import Button from '../ui/Button'
import Card from '../ui/Card'
import SeriesPicker from '../ui/SeriesPicker'

type Favorites = { series: string[] }

export default function FavoritesCard() {
  const { user } = useAuth()
  const { series } = useSeries()
  const [saved, setSaved] = useState<string[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let active = true
    api
      .get<Favorites>('/me/favorites/')
      .then(({ data }) => {
        if (active) {
          setSaved(data.series)
          setPicked(data.series)
        }
      })
      .catch((err) => active && setError(apiError(err)))
    return () => {
      active = false
    }
  }, [])

  const changed = saved !== null && (saved.length !== picked.length || saved.some((code, i) => code !== picked[i]))

  const save = async () => {
    setPending(true)
    setError(null)
    try {
      const { data } = await api.put<Favorites>('/me/favorites/series/', { series: picked })
      setSaved(data.series)
      setPicked(data.series)
    } catch (err) {
      setError(apiError(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <Card
      title="Favourite series"
      description="The calendar opens with these series. Free accounts can follow up to 3, Premium has no limit."
    >
      <SeriesPicker
        series={series}
        value={picked}
        onChange={setPicked}
        label="Following"
        limit={user?.is_premium ? undefined : FREE_SERIES_LIMIT}
        error={formError(error) ?? error?.fields?.series?.[0]}
      />
      <div className="flex items-center gap-3">
        <Button size="l" onClick={save} disabled={pending || !changed}>
          Save
        </Button>
        {saved !== null && !changed && <span className="type-caption text-muted">Up to date</span>}
      </div>
    </Card>
  )
}
