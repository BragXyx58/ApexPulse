import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import ChampionHero from '../components/f1/ChampionHero'
import MembersOnly from '../components/f1/MembersOnly'
import SeasonPicker from '../components/f1/SeasonPicker'
import StandingBars from '../components/f1/StandingBars'
import TeamMark from '../components/f1/TeamMark'
import TitleFightCard from '../components/f1/TitleFightCard'
import { pageWidth } from '../components/layout/page'
import { useApi } from '../hooks/useApi'
import { usePageTitle } from '../hooks/usePageTitle'
import { cx } from '../lib/cx'
import { formatPoints, fullName, placeName, teamName } from '../lib/f1'
import type { ConstructorStanding, DriverStanding, StandingsResponse } from '../types/api'

export default function StandingsPage() {
  const { user } = useAuth()
  usePageTitle('Standings')
  if (!user) {
    return <MembersOnly title="Standings" />
  }
  return <Standings />
}

function Standings() {
  const [params] = useSearchParams()
  const season = params.get('season')
  const drivers = useApi<StandingsResponse<DriverStanding>>('/f1/standings/drivers/', { season })
  const constructors = useApi<StandingsResponse<ConstructorStanding>>('/f1/standings/constructors/', { season })
  const data = drivers.data

  if (drivers.error || constructors.error) {
    return (
      <p className={cx(pageWidth, 'py-16 type-body text-muted')}>
        Standings are not available right now. Try again in a moment.
      </p>
    )
  }
  if (!data || !constructors.data) {
    return <div className={cx(pageWidth, 'py-16 type-body text-muted')}>Loading standings…</div>
  }

  const champion = data.champion
  const championRow = data.standings.find((row) => row.driver.id === champion?.driver?.id)
  const rivalRow = data.standings.find((row) => row.driver.id === champion?.runner_up?.driver?.id)
  const teams = constructors.data.standings

  return (
    <div className={cx(pageWidth, 'flex flex-col gap-5 pt-5 pb-16 lg:gap-7 lg:pt-7')}>
      <nav aria-label="Breadcrumbs" className="-mb-2 flex items-center gap-2 type-body-s text-muted lg:-mb-4">
        <span>Standings</span>
        <span>/</span>
        <SeasonPicker season={data.season} to={(year) => `/standings?season=${year}`} className="text-fg" />
      </nav>
      <div className="flex flex-col gap-1 lg:flex-row lg:items-end lg:justify-between">
        <h1 className="type-display-title text-fg lg:type-display-h1">{data.season} standings</h1>
        {data.event && (
          <p className="type-body text-muted">
            After round {data.event.round} of {data.rounds}, {placeName(data.event.name)}
          </p>
        )}
      </div>

      {champion && (
        <ChampionHero
          champion={champion}
          team={championRow?.constructor ?? null}
          rivalColor={rivalRow?.constructor?.color}
        />
      )}

      {data.standings.length ? (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_480px]">
          <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-3.5 lg:p-[22px]">
            <h2 className="px-1.5 type-heading-l text-fg">Drivers</h2>
            <table className="w-full border-separate border-spacing-0">
              <thead>
                <tr className="text-left type-caption-s text-muted">
                  <th className="w-10 pb-2.5 pl-1.5 font-normal">Pos</th>
                  <th className="pb-2.5 font-normal">Driver</th>
                  <th className="hidden pb-2.5 font-normal md:table-cell">Team</th>
                  <th className="w-14 pb-2.5 text-right font-normal">Wins</th>
                  <th className="w-14 pr-1.5 pb-2.5 text-right font-normal">Pts</th>
                </tr>
              </thead>
              <tbody>
                {data.standings.map((row) => {
                  const cell = cx('border-t border-line py-2.5', row.favourite && 'bg-tint')
                  return (
                    <tr key={row.driver.id}>
                      <td className={cx(cell, 'pl-1.5 type-mono-s-bold text-fg')}>{row.position}</td>
                      <td className={cell}>
                        <Link to={`/drivers/${row.driver.id}`} className="flex items-center gap-3 hover:underline">
                          <TeamMark color={row.constructor?.color} />
                          <span className="truncate type-body-s-semibold text-fg">{fullName(row.driver)}</span>
                        </Link>
                      </td>
                      <td className={cx(cell, 'hidden type-body-s text-muted md:table-cell')}>
                        {row.constructor && (
                          <Link to={`/teams/${row.constructor.id}`} className="hover:text-fg">
                            {teamName(row.constructor)}
                          </Link>
                        )}
                      </td>
                      <td className={cx(cell, 'text-right type-mono-s text-muted')}>{row.wins}</td>
                      <td className={cx(cell, 'pr-1.5 text-right type-mono-s-bold text-fg')}>
                        {formatPoints(row.points)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>

          <div className="flex flex-col gap-5">
            <TitleFightCard standings={teams} decided={Boolean(constructors.data.champion)} />
            <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-[22px]">
              <h2 className="type-heading-l text-fg">Constructors</h2>
              <StandingBars
                rows={teams.map((row) => ({
                  key: row.constructor.id,
                  to: `/teams/${row.constructor.id}`,
                  position: row.position,
                  name: teamName(row.constructor),
                  points: row.points,
                  color: row.constructor.color,
                  favourite: row.favourite,
                }))}
              />
            </section>
          </div>
        </div>
      ) : (
        <p className="rounded-[22px] border border-line bg-surface py-10 text-center type-body-s text-muted">
          The championship starts after the first race of the season.
        </p>
      )}
    </div>
  )
}
