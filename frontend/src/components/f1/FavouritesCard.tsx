import { Link } from 'react-router-dom'
import { formatPoints, fullName, ordinal, positionLabel, teamName } from '../../lib/f1'
import type { ConstructorStanding, DriverStanding, Favorites, ResultRow } from '../../types/api'
import TeamMark from './TeamMark'

type Props = {
  favorites: Favorites
  results: ResultRow[]
  drivers: DriverStanding[]
  constructors: ConstructorStanding[]
  race: boolean
}

type Line = { key: string; to: string; name: string; color?: string; detail: string; value: string }

export default function FavouritesCard({ favorites, results, drivers, constructors, race }: Props) {
  const lines: Line[] = []
  const suffix = race ? 'this race' : 'this session'

  for (const id of favorites.drivers) {
    const standing = drivers.find((row) => row.driver.id === id)
    const result = results.find((row) => row.driver.id === id)
    const driver = standing?.driver ?? result?.driver
    if (!driver) {
      continue
    }
    lines.push({
      key: `driver-${id}`,
      to: `/drivers/${id}`,
      name: fullName(driver),
      color: (standing?.constructor ?? result?.constructor)?.color,
      detail: standing
        ? `${ordinal(standing.position)} in the championship, ${formatPoints(standing.points)} pts`
        : 'No points yet',
      value: result ? (result.position ? `P${result.position}` : positionLabel(result)) : '–',
    })
  }

  for (const id of favorites.constructors) {
    const standing = constructors.find((row) => row.constructor.id === id)
    const rows = results.filter((row) => row.constructor.id === id)
    const team = standing?.constructor ?? rows[0]?.constructor
    if (!team) {
      continue
    }
    const points = rows.reduce((sum, row) => sum + row.points, 0)
    lines.push({
      key: `team-${id}`,
      to: `/teams/${id}`,
      name: teamName(team),
      color: team.color,
      detail: standing
        ? `${ordinal(standing.position)} in constructors, ${formatPoints(standing.points)} pts`
        : 'No points yet',
      value: race ? `+${formatPoints(points)}` : '',
    })
  }

  return (
    <section className="flex flex-col gap-2 rounded-[22px] border border-line bg-surface p-[22px]">
      <div className="flex items-center justify-between">
        <h2 className="type-heading-m text-fg">Your favourites</h2>
        <Link to="/standings" className="type-body-s-semibold text-accent-text">
          Edit
        </Link>
      </div>
      {lines.length ? (
        <ul>
          {lines.map((line) => (
            <li key={line.key} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
              <TeamMark color={line.color} className="h-10" />
              <div className="flex min-w-0 flex-1 flex-col">
                <Link to={line.to} className="truncate type-body-semibold text-fg hover:underline">
                  {line.name}
                </Link>
                <span className="truncate type-caption text-muted">{line.detail}</span>
              </div>
              {line.value && (
                <div className="flex shrink-0 flex-col items-end">
                  <span className="type-mono-m text-fg">{line.value}</span>
                  <span className="type-caption-s text-muted">{suffix}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-body-s text-muted">
          Open a driver or team from the standings and add them to favourites. They will show up here after every
          race.
        </p>
      )}
    </section>
  )
}
