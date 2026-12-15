import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { roundsLabel, sideColors, sideName } from '../../lib/rivalry'
import type { ConstructorsResponse, DashboardData, Rivalry } from '../../types/api'
import HeadToHeadBar from '../rivalry/HeadToHeadBar'
import Button from '../ui/Button'
import SegmentedControl from '../ui/SegmentedControl'
import { bareBlock, blockLink, innerCard } from './block'

type Props = { data: DashboardData['RIVALRY']; favouriteTeam: string | null; onEditFavourites: () => void }

type Mode = 'drivers' | 'teams'

function hint(text: string, action: string, onClick: () => void) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="type-body-s text-muted">{text}</p>
      <Button variant="secondary" icon="star" onClick={onClick}>
        {action}
      </Button>
    </div>
  )
}

function TeamRivalry({ team, onEditFavourites }: { team: string | null; onEditFavourites: () => void }) {
  const { data: standings } = useApi<ConstructorsResponse>(team ? '/f1/constructors/' : null)
  const rows = standings?.constructors ?? []
  const index = rows.findIndex((row) => row.constructor.id === team)
  const rival = index >= 0 ? (rows[index - 1] ?? rows[index + 1])?.constructor.id : undefined
  const { data, error } = useApi<Rivalry>(team && rival ? '/f1/rivalry/' : null, { kind: 'teams', a: team, b: rival })

  if (!team) {
    return hint(
      'Star a team and see how it fights the nearest rival in the standings.',
      'Pick a team',
      onEditFavourites,
    )
  }
  if (!data) {
    return <p className="type-body-s text-muted">{error ? error.detail : 'Loading the team rivalry…'}</p>
  }
  return <RivalryNumbers data={data} />
}

export default function RivalryBlock({ data, favouriteTeam, onEditFavourites }: Props) {
  const [mode, setMode] = useState<Mode>('drivers')
  const link =
    mode === 'teams'
      ? `/rivalry?kind=teams${favouriteTeam ? `&a=${favouriteTeam}` : ''}`
      : data?.a.driver && data.b.driver
        ? `/rivalry?a=${data.a.driver.id}&b=${data.b.driver.id}`
        : '/rivalry'

  return (
    <section className={bareBlock}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="type-heading-s text-fg lg:type-heading-m">Rivalry</h2>
          <SegmentedControl
            label="Rivalry of"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'drivers', label: 'Drivers' },
              { value: 'teams', label: 'Teams' },
            ]}
          />
        </div>
        <Link to={link} className={blockLink}>
          Open<span className="hidden lg:inline"> Rivalry</span>
        </Link>
      </div>
      <div className={innerCard}>
        {mode === 'teams' ? (
          <TeamRivalry team={favouriteTeam} onEditFavourites={onEditFavourites} />
        ) : data ? (
          <RivalryNumbers data={data} />
        ) : (
          hint('Star a driver and see how they do against their team-mate.', 'Pick drivers', onEditFavourites)
        )}
      </div>
    </section>
  )
}

function RivalryNumbers({ data }: { data: Omit<Rivalry, 'by_round' | 'suggestions'> }) {
  const colors = sideColors(data)
  const { head_to_head: h2h } = data

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          {[data.a, data.b].map((side, index) => (
            <span key={index} className="inline-flex items-center gap-1.5 type-caption-semibold text-fg">
              <span className="size-[7px] rounded-full" style={{ backgroundColor: colors[index] }} />
              {sideName(side)}
            </span>
          ))}
        </div>
        <span className="type-caption text-muted">{roundsLabel(data.rounds)}</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
        <HeadToHeadBar label="Points" values={h2h.points} colors={colors} />
        <HeadToHeadBar label="Ahead in qualifying" values={h2h.qualifying} colors={colors} />
        <HeadToHeadBar label="Ahead at the finish" values={h2h.finish} colors={colors} />
      </div>
    </>
  )
}
