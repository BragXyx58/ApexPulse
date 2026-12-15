import { Link } from 'react-router-dom'
import { formatPoints, fullName, positionLabel } from '../../lib/f1'
import type { DashboardData, FavouriteDriverBlock } from '../../types/api'
import Button from '../ui/Button'
import { bareBlock, blockLink } from './block'
import Sparkline from './Sparkline'

type Props = { data: DashboardData['FAV_DRIVERS']; onEditFavourites: () => void }

const ROUNDS = 6

function roundPoints(progress: FavouriteDriverBlock['progress']) {
  const rows = progress.map((row, index) => ({
    round: row.round,
    points: index ? row.total - progress[index - 1].total : row.round === 1 ? row.total : null,
  }))
  return rows.filter((row): row is { round: number; points: number } => row.points !== null).slice(-ROUNDS)
}

function DriverCard({ row }: { row: FavouriteDriverBlock }) {
  const color = row.constructor?.color || '#9aa1ad'
  const rounds = roundPoints(row.progress)
  const first = rounds[0]?.round
  const last = rounds[rounds.length - 1]?.round

  return (
    <Link
      to={`/drivers/${row.driver.id}`}
      className="flex w-[190px] shrink-0 snap-start flex-col gap-2.5 rounded-[18px] border border-line bg-surface p-3.5 transition hover:brightness-[1.03] lg:w-auto lg:border-0 lg:bg-surface-2 lg:p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="type-mono-m" style={{ color }}>
            {row.driver.code}
          </span>
          <span className="truncate type-caption-semibold text-fg lg:type-body-s-semibold">{fullName(row.driver)}</span>
        </div>
        <div className="flex flex-col items-end">
          <span className="type-mono-m text-fg">{row.position ? `P${row.position}` : '–'}</span>
          <span className="hidden type-caption-s text-muted lg:block">{formatPoints(row.points)} pts</span>
        </div>
      </div>
      <Sparkline
        values={rounds.map((item) => item.points)}
        color={color}
        label={`Points of ${fullName(row.driver)} in the last rounds`}
      />
      <div className="flex items-center justify-between gap-2 type-caption-s text-muted">
        <span className="lg:hidden">{formatPoints(row.points)} pts</span>
        <span className="hidden lg:inline">{first ? `Rounds ${first} to ${last}` : 'No rounds yet'}</span>
        <span>
          Last race <b className="type-caption-s-bold text-fg">{row.last_race ? positionLabel(row.last_race) : '–'}</b>
        </span>
      </div>
    </Link>
  )
}

export default function DriversBlock({ data, onEditFavourites }: Props) {
  const drivers = data?.drivers ?? []

  return (
    <section className={bareBlock}>
      <div className="flex items-center justify-between">
        <h2 className="type-heading-s text-fg lg:type-heading-m">My drivers</h2>
        <button type="button" onClick={onEditFavourites} className={blockLink}>
          {drivers.length ? (
            <>
              Edit<span className="hidden lg:inline"> favourites</span>
            </>
          ) : (
            'Pick drivers'
          )}
        </button>
      </div>
      {drivers.length ? (
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0 lg:pb-0">
          {drivers.map((row) => (
            <DriverCard key={row.driver.id} row={row} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-[18px] border border-line bg-surface p-4 lg:border-0 lg:p-0">
          <p className="type-body-s text-muted">Star a few drivers and their points will show up here.</p>
          <Button variant="secondary" icon="star" onClick={onEditFavourites}>
            Pick drivers
          </Button>
        </div>
      )}
    </section>
  )
}
