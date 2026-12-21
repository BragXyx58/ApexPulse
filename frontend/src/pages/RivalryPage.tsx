import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import MembersOnly from '../components/f1/MembersOnly'
import PremiumLocked from '../components/f1/PremiumLocked'
import { pageWidth } from '../components/layout/page'
import GapChart from '../components/rivalry/GapChart'
import HeadToHeadBar from '../components/rivalry/HeadToHeadBar'
import RivalryHero, { type QuickPick } from '../components/rivalry/RivalryHero'
import type { Option } from '../components/rivalry/RivalryPicker'
import SegmentedControl from '../components/ui/SegmentedControl'
import { useApi } from '../hooks/useApi'
import { usePageTitle } from '../hooks/usePageTitle'
import { cx } from '../lib/cx'
import { formatPoints, fullName, teamName } from '../lib/f1'
import { roundsLabel, sideCode, sideColors } from '../lib/rivalry'
import { PREMIUM_PRICE } from '../lib/plans'
import type { ConstructorsResponse, DriverRow, DriversResponse, Favorites, Rivalry } from '../types/api'

type Kind = Rivalry['kind']

const page = cx(pageWidth, 'flex flex-col gap-4 pt-5 pb-16 lg:gap-5 lg:pt-7')
const card = 'flex flex-col gap-4 rounded-[18px] border border-line bg-surface p-4 lg:rounded-[22px] lg:p-[22px]'

const previewBars = [62, 48, 55, 70]
const FALLBACK = '#9aa1ad'

function groupByTeam(rows: DriverRow[]) {
  const order = new Map<string, number>()
  rows.forEach((row, index) => {
    const team = row.constructor?.id ?? ''
    if (!order.has(team)) {
      order.set(team, index)
    }
  })
  return [...rows].sort((x, y) => (order.get(x.constructor?.id ?? '') ?? 0) - (order.get(y.constructor?.id ?? '') ?? 0))
}

export default function RivalryPage() {
  const { user } = useAuth()
  usePageTitle('Rivalry')

  if (!user) {
    return <MembersOnly title="Rivalry" />
  }
  if (!user.is_premium) {
    return (
      <div className={page}>
        <h1 className="type-display-title text-fg lg:type-display-h1">Rivalry</h1>
        <PremiumLocked
          className="min-h-[480px]"
          title="Rivalry is part of Premium"
          text={`Put two drivers or two teams side by side: points, wins, who was ahead in qualifying and at the finish, and the gap round by round. ${PREMIUM_PRICE} a month, cancel any time.`}
          back={{ to: '/standings', label: 'Back to standings' }}
          preview={
            <div className="flex flex-col gap-6">
              <span className="h-40 rounded-[22px] bg-surface-2" />
              <div className="grid gap-4 lg:grid-cols-2">
                {previewBars.map((width, index) => (
                  <div key={index} className="flex h-1.5 gap-1">
                    <span className="rounded-full bg-[#e8002d]" style={{ width: `${width}%` }} />
                    <span className="flex-1 rounded-full bg-[#4781d7]" />
                  </div>
                ))}
              </div>
            </div>
          }
        />
      </div>
    )
  }
  return <Comparison />
}

function Comparison() {
  const [params, setParams] = useSearchParams()
  const kind: Kind = params.get('kind') === 'teams' ? 'teams' : 'drivers'
  const drivers = useApi<DriversResponse>(kind === 'drivers' ? '/f1/drivers/' : null)
  const teams = useApi<ConstructorsResponse>(kind === 'teams' ? '/f1/constructors/' : null)
  const favourites = useApi<Favorites>('/me/favorites/')

  const liked = (kind === 'drivers' ? favourites.data?.drivers : favourites.data?.constructors) ?? []
  const driverRows = drivers.data?.drivers ?? []
  const teamRows = teams.data?.constructors ?? []
  const options: Option[] =
    kind === 'drivers'
      ? groupByTeam(driverRows).map((row) => ({
          id: row.driver.id,
          label: fullName(row.driver),
          code: row.driver.code,
          color: row.constructor?.color || FALLBACK,
          group: row.constructor ? teamName(row.constructor) : 'Other',
          note: row.position ? `P${row.position}` : undefined,
          favourite: liked.includes(row.driver.id),
        }))
      : teamRows.map((row) => ({
          id: row.constructor.id,
          label: teamName(row.constructor),
          color: row.constructor.color || FALLBACK,
          note: row.position ? `P${row.position}` : undefined,
          favourite: liked.includes(row.constructor.id),
        }))
  const listed = new Set(options.map((option) => option.id))
  const likedListed = liked.filter((id) => listed.has(id))
  const ready = options.length > 0 && !favourites.loading
  const fromFavourites = !params.get('a') && likedListed.length > 0
  const a = params.get('a') || (ready ? (likedListed[0] ?? options[0]?.id) : undefined)
  const teamIndex = teamRows.findIndex((row) => row.constructor.id === a)
  const ahead = teamIndex > 0 ? teamRows[teamIndex - 1].constructor : null
  const behind = teamIndex >= 0 ? (teamRows[teamIndex + 1]?.constructor ?? null) : null
  const b =
    params.get('b') ||
    (fromFavourites && kind === 'drivers' ? likedListed[1] : undefined) ||
    (kind === 'teams' ? (ahead ?? behind)?.id : undefined) ||
    null

  const rivalry = useApi<Rivalry>(a ? '/f1/rivalry/' : null, { kind, a, b })
  const data = rivalry.data
  const colors = data ? sideColors(data) : (['#9aa1ad', '#f5c518'] as [string, string])

  const pick = (side: 'a' | 'b', id: string) => {
    const next = { kind, a: a ?? '', b: b ?? '', [side]: id }
    if (side === 'a' && next.b === id) {
      next.b = ''
    }
    setParams(Object.fromEntries(Object.entries(next).filter(([, value]) => value)), { replace: true })
  }

  const switchKind = (value: Kind) => setParams(value === 'teams' ? { kind: value } : {}, { replace: true })

  const quickPicks: QuickPick[] = []
  const add = (id: string | undefined, label: string) => {
    if (id && id !== a && !quickPicks.some((pick) => pick.id === id)) {
      quickPicks.push({ id, label })
    }
  }
  if (kind === 'drivers' && data?.suggestions) {
    const { teammate, leader } = data.suggestions
    const favourite = driverRows.find((row) => row.driver.id !== a && likedListed.includes(row.driver.id))
    add(teammate?.id, `Team-mate: ${teammate?.code}`)
    add(favourite?.driver.id, `Favourite: ${favourite?.driver.code}`)
    add(leader?.id, `Leader: ${leader?.code}`)
  }
  if (kind === 'teams' && teamRows.length) {
    const favourite = teamRows.find((row) => row.constructor.id !== a && likedListed.includes(row.constructor.id))
    add(ahead?.id, `Ahead: ${ahead && teamName(ahead)}`)
    add(behind?.id, `Behind: ${behind && teamName(behind)}`)
    add(favourite?.constructor.id, `Favourite: ${favourite && teamName(favourite.constructor)}`)
    add(teamRows[0].constructor.id, `Leader: ${teamName(teamRows[0].constructor)}`)
  }

  const names: [string, string] = data ? [sideCode(data.a), sideCode(data.b)] : ['A', 'B']
  const error = rivalry.error ?? drivers.error ?? teams.error

  return (
    <div className={page}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="type-display-title text-fg lg:type-display-h1">Rivalry</h1>
        <SegmentedControl
          label="Compare"
          tone="accent"
          value={kind}
          onChange={switchKind}
          options={[
            { value: 'drivers', label: 'Two drivers' },
            { value: 'teams', label: 'Two teams' },
          ]}
        />
      </div>

      {a ? (
        <RivalryHero
          rivalry={data}
          kind={kind}
          options={options}
          a={a}
          b={b ?? (data?.b.driver?.id || null)}
          colors={colors}
          quickPicks={quickPicks}
          onPick={pick}
        />
      ) : (
        <p className="py-10 type-body text-muted">{error ? error.detail : 'Loading the grid…'}</p>
      )}

      {a && error && (
        <p role="alert" className="rounded-[18px] border border-line bg-surface p-4 type-body-s text-muted">
          {error.fields ? Object.values(error.fields).flat()[0] : error.detail}
        </p>
      )}

      {data && (
        <div className="grid items-start gap-4 lg:grid-cols-[2fr_3fr] lg:gap-5">
          <section className={card}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="type-heading-m text-fg">Head to head</h2>
              <span className="type-caption text-muted">{roundsLabel(data.rounds)}</span>
            </div>
            <div className="flex flex-col">
              {(
                [
                  ['Points', data.head_to_head.points],
                  ['Wins', data.head_to_head.wins],
                  ['Ahead in qualifying', data.head_to_head.qualifying],
                  ['Ahead at the finish', data.head_to_head.finish],
                ] as const
              ).map(([label, values]) => (
                <div key={label} className="border-t border-line py-3.5 first:border-t-0 first:pt-0 last:pb-0">
                  <HeadToHeadBar label={label} values={values} colors={colors} />
                </div>
              ))}
            </div>
          </section>

          <section className={card}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="type-heading-m text-fg">Points gap by round</h2>
              <div className="flex gap-4">
                {names.map((name, index) => (
                  <span key={index} className="inline-flex items-center gap-1.5 type-caption text-muted">
                    <span className="size-2.5 rounded-[3px]" style={{ backgroundColor: colors[index] }} />
                    {name} scored more
                  </span>
                ))}
              </div>
            </div>
            {data.by_round.length ? (
              <>
                <GapChart rounds={data.by_round} colors={colors} names={names} />
                <p className="type-caption text-muted">
                  Bars show the difference in each round, the line is the running total
                  <RunningTotal total={data.by_round[data.by_round.length - 1].total} names={names} />
                </p>
              </>
            ) : (
              <p className="py-10 text-center type-body-s text-muted">No rounds raced this season yet.</p>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function RunningTotal({ total, names }: { total: number; names: [string, string] }) {
  if (!total) {
    return <>, level on points.</>
  }
  return (
    <>
      : <b className="type-mono-xs-bold text-fg">+{formatPoints(Math.abs(total))}</b> {total > 0 ? names[0] : names[1]}.
    </>
  )
}
