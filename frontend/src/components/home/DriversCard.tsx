import { Link } from 'react-router-dom'
import { fullName } from '../../lib/f1'
import type { DriverStanding, StandingsResponse } from '../../types/api'
import StandingBars from '../f1/StandingBars'

type Props = { standings: StandingsResponse<DriverStanding> }

export default function DriversCard({ standings }: Props) {
  const rows = standings.standings.slice(0, 10).map((row) => ({
    key: row.driver.id,
    to: `/drivers/${row.driver.id}`,
    position: row.position,
    name: fullName(row.driver),
    points: row.points,
    color: row.constructor?.color,
    favourite: row.favourite,
  }))

  return (
    <section className="flex flex-col gap-2 rounded-[18px] border border-line bg-surface px-3.5 py-3 lg:gap-3 lg:rounded-[22px] lg:p-[22px]">
      <div className="flex items-center justify-between">
        <h2 className="type-heading-s text-fg lg:type-heading-l">
          Drivers<span className="hidden lg:inline"> after round {standings.event?.round}</span>
        </h2>
        <Link to="/standings" className="type-caption-semibold text-accent-text lg:type-body-s-semibold">
          All standings
        </Link>
      </div>
      <div className="lg:hidden">
        <StandingBars rows={rows.slice(0, 6)} size="s" />
      </div>
      <div className="hidden lg:block">
        <StandingBars rows={rows} />
      </div>
    </section>
  )
}
