import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { formatLap, formatPoints, fullName, isRace, positionLabel, raceGap, teamName } from '../../lib/f1'
import type { ResultRow } from '../../types/api'
import TeamMark from './TeamMark'

type Props = { rows: ResultRow[]; sessionType: string }

export default function ResultsTable({ rows, sessionType }: Props) {
  const race = isRace(sessionType)
  const laps = Math.max(0, ...rows.map((row) => row.laps ?? 0))
  const head = 'pb-2.5 text-left type-caption-s font-normal text-muted'

  return (
    <table className="w-full border-separate border-spacing-0">
      <thead>
        <tr>
          <th className={cx(head, 'w-10 pl-1.5 lg:w-12')}>Pos</th>
          <th className={cx(head, 'hidden w-11 md:table-cell')}>No</th>
          <th className={head}>Driver</th>
          {race && <th className={cx(head, 'hidden w-14 text-right md:table-cell')}>Grid</th>}
          <th className={cx(head, 'hidden w-14 text-right md:table-cell')}>Laps</th>
          <th className={cx(head, 'w-28 text-right lg:w-32')}>{race ? 'Time' : 'Best lap'}</th>
          {race && <th className={cx(head, 'hidden w-28 text-right md:table-cell')}>Best lap</th>}
          {race && <th className={cx(head, 'w-11 pr-1.5 text-right')}>Pts</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const cell = cx('border-t border-line py-2.5 lg:py-3', row.favourite && 'bg-tint')
          return (
            <tr key={row.driver.id}>
              <td className={cx(cell, 'pl-1.5 type-mono-s-bold text-fg')}>{positionLabel(row)}</td>
              <td className={cx(cell, 'hidden type-mono-s text-muted md:table-cell')}>{row.driver.number ?? ''}</td>
              <td className={cell}>
                <div className="flex items-center gap-3">
                  <TeamMark color={row.constructor.color} className="h-8" />
                  <div className="flex min-w-0 flex-col">
                    <Link
                      to={`/drivers/${row.driver.id}`}
                      className="truncate type-body-s-semibold text-fg hover:underline lg:type-body-semibold"
                    >
                      {fullName(row.driver)}
                    </Link>
                    <Link to={`/teams/${row.constructor.id}`} className="truncate type-caption-s text-muted">
                      {teamName(row.constructor)}
                    </Link>
                  </div>
                </div>
              </td>
              {race && (
                <td className={cx(cell, 'hidden text-right type-mono-s text-muted md:table-cell')}>
                  {row.grid || 'PL'}
                </td>
              )}
              <td className={cx(cell, 'hidden text-right type-mono-s-medium text-fg md:table-cell')}>
                {row.laps ?? '–'}
              </td>
              <td className={cx(cell, 'text-right type-mono-s text-fg', !row.position && 'text-muted')}>
                {race
                  ? raceGap(row, laps)
                  : row.best_lap_ms
                    ? formatLap(row.best_lap_ms)
                    : row.time || '–'}
              </td>
              {race && (
                <td className={cx(cell, 'hidden text-right md:table-cell')}>
                  <span
                    className={cx(
                      'type-mono-s',
                      row.fastest_lap ? 'rounded-md bg-fastest-lap px-1.5 py-0.5 text-white' : 'text-fg',
                    )}
                  >
                    {formatLap(row.best_lap_ms)}
                  </span>
                </td>
              )}
              {race && (
                <td className={cx(cell, 'pr-1.5 text-right type-mono-s-bold text-fg')}>{formatPoints(row.points)}</td>
              )}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
