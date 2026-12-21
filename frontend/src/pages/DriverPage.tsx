import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import DriverProgress from '../components/f1/DriverProgress'
import DriverProgressLocked from '../components/f1/DriverProgressLocked'
import FavouriteButton from '../components/f1/FavouriteButton'
import MembersOnly from '../components/f1/MembersOnly'
import ProfileHero from '../components/f1/ProfileHero'
import { BackLink, Missing } from '../components/f1/ProfileParts'
import StatTile from '../components/f1/StatTile'
import { pageWidth } from '../components/layout/page'
import { useApi } from '../hooks/useApi'
import { usePageTitle } from '../hooks/usePageTitle'
import { cx } from '../lib/cx'
import { formatLongDate } from '../lib/datetime'
import { formatPoints, fullName, ordinal, positionLabel, teamName } from '../lib/f1'
import type { DriverPage as DriverData } from '../types/api'

const page = cx(pageWidth, 'flex flex-col gap-5 pt-4 pb-16 lg:pt-7')

export default function DriverPage() {
  const { user } = useAuth()
  const { id } = useParams()
  usePageTitle(user ? null : 'Driver')
  if (!user) {
    return <MembersOnly title="Driver" />
  }
  return <Driver id={id ?? ''} premium={user.is_premium} />
}

function Driver({ id, premium }: { id: string; premium: boolean }) {
  const { data, error } = useApi<DriverData>(`/f1/drivers/${id}/`)
  usePageTitle(data ? fullName(data.driver) : 'Driver')

  if (error) {
    return <Missing title={error.code === 'not_found' ? 'Driver not found' : 'Driver page is not available'} />
  }
  if (!data) {
    return <div className={cx(pageWidth, 'py-16 type-body text-muted')}>Loading the driver…</div>
  }

  const { driver, constructor: team, stats } = data
  const color = team?.color || '#ff4d1f'
  const meta = [driver.nationality, driver.date_of_birth && `born ${formatLongDate(driver.date_of_birth)}`]
    .filter(Boolean)
    .join(', ')

  return (
    <div className={page}>
      <BackLink />
      <ProfileHero
        color={color}
        label={team ? teamName(team) : 'F1'}
        title={
          <>
            <span className="block type-display-xs text-[#d5d8de] lg:type-display-s">{driver.first_name}</span>
            {driver.last_name}
          </>
        }
        meta={meta}
        mark={driver.number ? String(driver.number) : undefined}
        image={
          <span
            className="flex size-20 shrink-0 items-center justify-center rounded-[20px] type-mono-l text-[#0b0c10] lg:size-28 lg:rounded-3xl lg:type-mono-countdown"
            style={{ backgroundColor: color }}
          >
            {driver.code}
          </span>
        }
        action={<FavouriteButton kind="drivers" id={driver.id} initial={data.favourite} />}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Championship" value={stats.position ? `P${stats.position}` : '–'} />
        <StatTile label="Points" value={formatPoints(stats.points)} />
        <StatTile label="Wins" value={String(stats.wins)} />
        <StatTile label="Podiums" value={String(stats.podiums)} />
        <StatTile label="Poles" value={String(stats.poles)} />
        <StatTile label="Best finish" value={stats.best_finish ? `P${stats.best_finish}` : '–'} />
        <StatTile label="Races" value={String(stats.races)} />
        <StatTile label="Retirements" value={String(stats.dnfs)} />
      </div>

      {premium ? (
        <DriverProgress id={driver.id} season={data.season} color={color} />
      ) : (
        <DriverProgressLocked color={color} />
      )}

      <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-3.5 lg:p-[22px]">
        <div className="flex items-baseline justify-between px-1.5">
          <h2 className="type-heading-l text-fg">{data.season} season</h2>
          {stats.position && (
            <span className="type-caption text-muted">
              {ordinal(stats.position)} with {formatPoints(stats.points)} pts
            </span>
          )}
        </div>
        {data.results.length ? (
          <table className="w-full border-separate border-spacing-0">
            <thead>
              <tr className="text-left type-caption-s text-muted">
                <th className="w-12 pb-2.5 pl-1.5 font-normal">Rnd</th>
                <th className="pb-2.5 font-normal">Grand Prix</th>
                <th className="hidden pb-2.5 font-normal md:table-cell">Session</th>
                <th className="hidden w-14 pb-2.5 text-right font-normal md:table-cell">Grid</th>
                <th className="w-16 pb-2.5 text-right font-normal">Finish</th>
                <th className="w-14 pr-1.5 pb-2.5 text-right font-normal">Pts</th>
              </tr>
            </thead>
            <tbody>
              {data.results.map((row) => {
                const cell = 'border-t border-line py-2.5'
                const sprint = row.session_type === 'SPRINT'
                return (
                  <tr key={`${row.event.id}-${row.session_type}`}>
                    <td className={cx(cell, 'pl-1.5 type-mono-s text-muted')}>{row.event.round}</td>
                    <td className={cell}>
                      <Link
                        to={`/results/${row.event.id}${sprint ? '?session=SPRINT' : ''}`}
                        className="type-body-s-semibold text-fg hover:underline"
                      >
                        {row.event.name}
                      </Link>
                      {sprint && <span className="ml-2 type-caption-s text-muted md:hidden">Sprint</span>}
                    </td>
                    <td className={cx(cell, 'hidden type-body-s text-muted md:table-cell')}>
                      {sprint ? 'Sprint' : 'Race'}
                    </td>
                    <td className={cx(cell, 'hidden text-right type-mono-s text-muted md:table-cell')}>
                      {row.grid || 'PL'}
                    </td>
                    <td className={cx(cell, 'text-right type-mono-s-bold text-fg')}>{positionLabel(row)}</td>
                    <td className={cx(cell, 'pr-1.5 text-right type-mono-s text-fg')}>{formatPoints(row.points)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <p className="py-6 text-center type-body-s text-muted">No races this season yet.</p>
        )}
      </section>
    </div>
  )
}
