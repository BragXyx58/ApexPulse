import { useEffect, useState } from 'react'
import { api, apiError } from '../../api/client'
import { useTimezone } from '../../hooks/useTimezone'
import { cx } from '../../lib/cx'
import type { DashboardBlock, Favorites } from '../../types/api'
import FavouritesPicker from '../f1/FavouritesPicker'
import Button from '../ui/Button'
import ArrangePanel from './ArrangePanel'
import type { LayoutItem } from './block'
import DriversBlock from './DriversBlock'
import NextSessionBlock from './NextSessionBlock'
import ReportBlock from './ReportBlock'
import RivalryBlock from './RivalryBlock'

type Response = { blocks: DashboardBlock[] }

type BlockProps = {
  block: DashboardBlock
  timeZone: string
  favouriteTeam: string | null
  onEditFavourites: () => void
}

function Block({ block, timeZone, favouriteTeam, onEditFavourites }: BlockProps) {
  switch (block.kind) {
    case 'NEXT_SESSION':
      return <NextSessionBlock data={block.data} timeZone={timeZone} />
    case 'LATEST_REPORT':
      return <ReportBlock data={block.data} />
    case 'FAV_DRIVERS':
      return <DriversBlock data={block.data} onEditFavourites={onEditFavourites} />
    case 'RIVALRY':
      return <RivalryBlock data={block.data} favouriteTeam={favouriteTeam} onEditFavourites={onEditFavourites} />
  }
}

function placement(block: DashboardBlock, visible: DashboardBlock[]) {
  const drivers = visible.some((item) => item.kind === 'FAV_DRIVERS')
  const small = visible.filter((item) => item.kind === 'NEXT_SESSION' || item.kind === 'LATEST_REPORT').length
  if (block.kind === 'RIVALRY') {
    return 'lg:col-span-2'
  }
  if (block.kind === 'FAV_DRIVERS') {
    return cx('lg:col-start-2', small === 2 && 'lg:row-span-2', small === 0 && 'lg:col-span-2 lg:col-start-1')
  }
  return drivers ? 'lg:col-start-1' : undefined
}

export default function Dashboard() {
  const timeZone = useTimezone()
  const [version, setVersion] = useState(0)
  const [loaded, setLoaded] = useState<{ blocks: DashboardBlock[]; team: string | null } | null>(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<DashboardBlock[] | null>(null)
  const [arranging, setArranging] = useState(false)
  const [picking, setPicking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([api.get<Response>('/me/dashboard/'), api.get<Favorites>('/me/favorites/')])
      .then(([dashboard, favourites]) => {
        if (active) {
          setLoaded({ blocks: dashboard.data.blocks, team: favourites.data.constructors[0] ?? null })
          setSaved(null)
        }
      })
      .catch((err) => active && setError(apiError(err).detail))
    return () => {
      active = false
    }
  }, [version])

  const blocks = saved ?? loaded?.blocks ?? null
  const visible = blocks?.filter((block) => block.is_visible) ?? []

  const save = async (layout: LayoutItem[]) => {
    setSaving(true)
    setSaveError('')
    try {
      const response = await api.put<Response>('/me/dashboard/', { blocks: layout })
      setSaved(response.data.blocks)
      setArranging(false)
    } catch (err) {
      setSaveError(apiError(err).detail)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="type-display-m text-fg lg:type-display-l">Dashboard</h2>
        {blocks && !arranging && (
          <Button variant="secondary" icon="menu" onClick={() => setArranging(true)}>
            Arrange blocks
          </Button>
        )}
      </div>
      {arranging && blocks && (
        <ArrangePanel
          layout={blocks.map(({ kind, is_visible }) => ({ kind, is_visible }))}
          saving={saving}
          error={saveError}
          onSave={save}
          onCancel={() => {
            setArranging(false)
            setSaveError('')
          }}
        />
      )}
      {!blocks ? (
        <p className="py-10 type-body text-muted">{error || 'Loading your dashboard…'}</p>
      ) : visible.length ? (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-flow-row-dense lg:grid-cols-[405fr_791fr] lg:items-stretch lg:gap-5">
          {visible.map((block) => (
            <div key={block.kind} className={cx('flex flex-col [&>section]:flex-1', placement(block, visible))}>
              <Block
                block={block}
                timeZone={timeZone}
                favouriteTeam={loaded?.team ?? null}
                onEditFavourites={() => setPicking(true)}
              />
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-[22px] border border-dashed border-line p-6 text-center type-body-s text-muted">
          All blocks are hidden. Use Arrange blocks to bring some back.
        </p>
      )}
      {picking && (
        <FavouritesPicker
          onClose={(changed) => {
            setPicking(false)
            if (changed) {
              setVersion(version + 1)
            }
          }}
        />
      )}
    </section>
  )
}
