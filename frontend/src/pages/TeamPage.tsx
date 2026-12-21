import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import FavouriteButton from '../components/f1/FavouriteButton'
import MembersOnly from '../components/f1/MembersOnly'
import ProfileHero from '../components/f1/ProfileHero'
import { BackLink, Missing } from '../components/f1/ProfileParts'
import StandingBars from '../components/f1/StandingBars'
import StatTile from '../components/f1/StatTile'
import { pageWidth } from '../components/layout/page'
import { useApi } from '../hooks/useApi'
import { usePageTitle } from '../hooks/usePageTitle'
import { cx } from '../lib/cx'
import { formatPoints, fullName, ordinal, teamName } from '../lib/f1'
import type { ConstructorPage } from '../types/api'

export default function TeamPage() {
  const { user } = useAuth()
  const { id } = useParams()
  usePageTitle(user ? null : 'Team')
  if (!user) {
    return <MembersOnly title="Team" />
  }
  return <Team id={id ?? ''} />
}

function Team({ id }: { id: string }) {
  const { data, error } = useApi<ConstructorPage>(`/f1/constructors/${id}/`)
  usePageTitle(data ? teamName(data.constructor) : 'Team')

  if (error) {
    return <Missing title={error.code === 'not_found' ? 'Team not found' : 'Team page is not available'} />
  }
  if (!data) {
    return <div className={cx(pageWidth, 'py-16 type-body text-muted')}>Loading the team…</div>
  }

  const { constructor: team, stats } = data
  const meta = stats.position
    ? `${ordinal(stats.position)} in constructors, ${formatPoints(stats.points)} pts`
    : 'No points yet this season'

  return (
    <div className={cx(pageWidth, 'flex flex-col gap-5 pt-4 pb-16 lg:pt-7')}>
      <BackLink />
      <ProfileHero
        color={team.color || '#ff4d1f'}
        label={team.nationality || 'F1'}
        title={teamName(team)}
        meta={meta}
        action={<FavouriteButton kind="constructors" id={team.id} initial={data.favourite} />}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Championship" value={stats.position ? `P${stats.position}` : '–'} />
        <StatTile label="Points" value={formatPoints(stats.points)} />
        <StatTile label="Wins" value={String(stats.wins)} />
        <StatTile label="Podiums" value={String(stats.podiums)} />
        <StatTile label="Poles" value={String(stats.poles)} />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[400px_1fr]">
        <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-[22px]">
          <h2 className="type-heading-l text-fg">Drivers</h2>
          {data.drivers.length ? (
            <StandingBars
              rows={data.drivers.map((row, index) => ({
                key: row.driver.id,
                to: `/drivers/${row.driver.id}`,
                position: index + 1,
                name: fullName(row.driver),
                points: row.points,
                color: team.color,
              }))}
            />
          ) : (
            <p className="type-body-s text-muted">No races this season yet.</p>
          )}
        </section>

        <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-3.5 lg:p-[22px]">
          <h2 className="px-1.5 type-heading-l text-fg">{data.season} season</h2>
          {data.results.length ? (
            <table className="w-full border-separate border-spacing-0">
              <thead>
                <tr className="text-left type-caption-s text-muted">
                  <th className="w-12 pb-2.5 pl-1.5 font-normal">Rnd</th>
                  <th className="pb-2.5 font-normal">Grand Prix</th>
                  <th className="w-24 pb-2.5 text-right font-normal">Best finish</th>
                  <th className="w-14 pr-1.5 pb-2.5 text-right font-normal">Pts</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((row) => (
                  <tr key={row.event.id}>
                    <td className="border-t border-line py-2.5 pl-1.5 type-mono-s text-muted">{row.event.round}</td>
                    <td className="border-t border-line py-2.5">
                      <Link to={`/results/${row.event.id}`} className="type-body-s-semibold text-fg hover:underline">
                        {row.event.name}
                      </Link>
                    </td>
                    <td className="border-t border-line py-2.5 text-right type-mono-s-bold text-fg">
                      {row.best_position ? `P${row.best_position}` : 'NC'}
                    </td>
                    <td className="border-t border-line py-2.5 pr-1.5 text-right type-mono-s text-fg">
                      +{formatPoints(row.points)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="py-6 text-center type-body-s text-muted">No races this season yet.</p>
          )}
        </section>
      </div>
    </div>
  )
}
