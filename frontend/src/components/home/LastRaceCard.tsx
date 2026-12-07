import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { formatSessionDay } from '../../lib/datetime'
import { formatPoints, fullName, positionLabel, raceGap } from '../../lib/f1'
import { shortEventName } from '../../lib/sessions'
import type { ResultsResponse } from '../../types/api'
import TeamMark from '../f1/TeamMark'
import Badge from '../ui/Badge'
import { ButtonLink } from '../ui/Button'

type Props = { race: ResultsResponse; timeZone: string }

export default function LastRaceCard({ race, timeZone }: Props) {
  const { event, session, results } = race
  const laps = results[0]?.laps
  const day = session?.start_time ? formatSessionDay(session.start_time, timeZone, true).replace(/^\w+ /, '') : ''
  const link = `/results/${event.id}`

  return (
    <section className="flex flex-col gap-2 rounded-[18px] border border-line bg-surface px-3.5 py-3 lg:gap-3 lg:rounded-[22px] lg:p-[22px]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col">
          <h2 className="type-heading-s text-fg lg:type-heading-l">
            <span className="lg:hidden">{shortEventName(event.name)}</span>
            <span className="hidden lg:inline">{event.name}</span>
          </h2>
          <p className="type-caption-s text-muted lg:type-caption">
            <span className="lg:hidden">Race{day && `, ${day}`}</span>
            <span className="hidden lg:inline">
              Race{day && ` on ${day}`}
              {laps ? `, ${laps} laps` : ''}
            </span>
          </p>
        </div>
        <ButtonLink to={link} variant="secondary" className="hidden lg:inline-flex">
          Full results
        </ButtonLink>
      </div>
      <table className="w-full border-separate border-spacing-0">
        <thead className="hidden lg:table-header-group">
          <tr className="text-left type-caption-s text-muted">
            <th className="w-12 pb-2 font-normal">Pos</th>
            <th className="pb-2 font-normal">Driver</th>
            <th className="pb-2 text-right font-normal">Gap</th>
            <th className="w-12 pb-2 text-right font-normal">Pts</th>
          </tr>
        </thead>
        <tbody>
          {results.slice(0, 10).map((row, index) => {
            const cell = cx('border-t border-line py-2', row.favourite && 'lg:bg-tint')
            return (
              <tr key={row.driver.id} className={cx(index >= 5 && 'hidden lg:table-row')}>
                <td className={cx(cell, 'w-8 pl-1 type-mono-s-bold text-fg lg:w-12 lg:pl-1.5')}>
                  {positionLabel(row)}
                </td>
                <td className={cell}>
                  <Link to={`/drivers/${row.driver.id}`} className="flex items-center gap-2.5">
                    <TeamMark color={row.constructor.color} className="h-4 lg:h-5" />
                    <span className="truncate type-body-s-semibold text-fg">
                      <span className="lg:hidden">{row.driver.last_name}</span>
                      <span className="hidden lg:inline">{fullName(row.driver)}</span>
                    </span>
                    {row.fastest_lap && <Badge kind="fastest-lap" className="hidden lg:inline-flex" />}
                  </Link>
                </td>
                <td className={cx(cell, 'text-right type-mono-s text-muted lg:text-fg')}>
                  {raceGap(row, laps ?? 0)}
                </td>
                <td className={cx(cell, 'hidden pr-1.5 text-right type-mono-s-bold text-fg lg:table-cell')}>
                  {formatPoints(row.points)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <ButtonLink to={link} variant="ghost" className="bg-surface-2 lg:hidden">
        Full results
      </ButtonLink>
    </section>
  )
}
