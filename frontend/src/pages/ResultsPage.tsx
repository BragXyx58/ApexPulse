import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import AnalyticsTeaser from '../components/f1/AnalyticsTeaser'
import FavouritesCard from '../components/f1/FavouritesCard'
import MembersOnly from '../components/f1/MembersOnly'
import RaceControlCard from '../components/f1/RaceControlCard'
import ResultsTable from '../components/f1/ResultsTable'
import RoundLink from '../components/f1/RoundLink'
import SeasonEventCard from '../components/f1/SeasonEventCard'
import SeasonPicker from '../components/f1/SeasonPicker'
import SessionTabs from '../components/f1/SessionTabs'
import { pageWidth } from '../components/layout/page'
import ReportSheet from '../components/reports/ReportSheet'
import Button, { ButtonLink } from '../components/ui/Button'
import Icon from '../components/ui/Icon'
import SegmentedControl from '../components/ui/SegmentedControl'
import { useApi } from '../hooks/useApi'
import { usePageTitle } from '../hooks/usePageTitle'
import { useTimezone } from '../hooks/useTimezone'
import { cx } from '../lib/cx'
import { formatLongDate } from '../lib/datetime'
import { isRace } from '../lib/f1'
import type {
  ConstructorStanding,
  DriverStanding,
  Favorites,
  Finisher,
  RaceControlResponse,
  RaceReport,
  ResultsResponse,
  SeasonEvent,
  SeasonEventsResponse,
  SeasonsResponse,
  StandingsResponse,
} from '../types/api'

const page = cx(pageWidth, 'flex flex-col gap-5 pt-5 pb-16 lg:pt-7')

function Message({ title, text }: { title: string; text: string }) {
  return (
    <section className={cx(pageWidth, 'flex flex-col items-start gap-4 py-24')}>
      <h1 className="type-display-l text-fg">{title}</h1>
      <p className="type-body text-muted">{text}</p>
      <ButtonLink to="/calendar" variant="secondary">
        Open calendar
      </ButtonLink>
    </section>
  )
}

type Stage = 'all' | 'finished' | 'ahead'

const stages: { value: Stage; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'finished', label: 'Finished' },
  { value: 'ahead', label: 'Ahead' },
]

const toggle = 'h-9 rounded-full border px-3 type-caption-semibold transition'

function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function matches(event: SeasonEvent, query: string) {
  const { circuit } = event
  const text = [event.name, circuit?.name, circuit?.locality, circuit?.country].filter(Boolean).join(' ')
  return normalize(text).includes(query)
}

function Season() {
  const [params] = useSearchParams()
  const asked = params.get('season')
  const seasons = useApi<SeasonsResponse>(asked ? null : '/f1/seasons/')
  const season = asked ?? (seasons.data?.seasons[0] ? String(seasons.data.seasons[0]) : null)

  if (seasons.error) {
    return <Message title="Results" text="Results are not available right now. Try again in a moment." />
  }
  if (seasons.data && !season) {
    return <Message title="No results yet" text="Results appear a few hours after each F1 race." />
  }
  if (!season) {
    return <div className={cx(pageWidth, 'py-16 type-body text-muted')}>Loading results…</div>
  }
  return <SeasonEvents key={season} season={season} />
}

function SeasonEvents({ season }: { season: string }) {
  const { user } = useAuth()
  const timeZone = useTimezone()
  const { data, error } = useApi<SeasonEventsResponse>(`/f1/seasons/${season}/events/`)
  const favorites = useApi<Favorites>('/me/favorites/')
  const [query, setQuery] = useState('')
  const [stage, setStage] = useState<Stage>('all')
  const [sprints, setSprints] = useState(false)
  const [mine, setMine] = useState(false)

  const isFavourite = useMemo(() => {
    const drivers = new Set(favorites.data?.drivers)
    const teams = new Set(favorites.data?.constructors)
    return (row: Finisher) => drivers.has(row.driver.id) || teams.has(row.constructor.id)
  }, [favorites.data])

  if (error) {
    return error.code === 'not_found' ? (
      <Message title="Season not found" text={`There is no F1 calendar for ${season} yet.`} />
    ) : (
      <Message title="Results" text="Results are not available right now. Try again in a moment." />
    )
  }
  if (!data) {
    return <div className={cx(pageWidth, 'py-16 type-body text-muted')}>Loading results…</div>
  }

  const search = normalize(query.trim())
  const events = data.events.filter(
    (event) =>
      (stage === 'all' || (stage === 'finished') === (event.status === 'finished')) &&
      (!sprints || event.sprint) &&
      (!mine || event.podium.some(isFavourite)) &&
      (!search || matches(event, search)),
  )
  const finished = data.events.filter((event) => event.status === 'finished').length
  const rounds = data.events.filter((event) => event.status !== 'cancelled').length
  const hasFavourites = Boolean(favorites.data?.drivers.length || favorites.data?.constructors.length)

  return (
    <div className={page}>
      <nav aria-label="Breadcrumbs" className="flex items-center gap-2 type-body-s text-muted">
        <span>Results</span>
        <span>/</span>
        <SeasonPicker season={data.season} to={(year) => `/results?season=${year}`} className="text-fg" />
      </nav>

      <div className="flex flex-col gap-1 lg:flex-row lg:items-end lg:justify-between">
        <h1 className="type-display-title text-fg lg:type-display-h1">{data.season} season</h1>
        <p className="type-body text-muted">
          {finished === rounds ? `All ${rounds} rounds finished` : `${finished} of ${rounds} rounds finished`}
        </p>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="relative block lg:w-80">
          <span className="sr-only">Search rounds</span>
          <Icon
            name="search"
            size={18}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Grand Prix, circuit or country"
            className="h-11 w-full rounded-xl border border-line bg-surface pr-3.5 pl-10 type-body text-fg placeholder:text-[#8a909b] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl options={stages} value={stage} onChange={setStage} label="Rounds" />
          <button
            type="button"
            aria-pressed={sprints}
            onClick={() => setSprints((value) => !value)}
            className={cx(toggle, sprints ? 'border-accent bg-tint text-fg' : 'border-line text-muted hover:text-fg')}
          >
            Sprint weekends
          </button>
          {hasFavourites && (
            <button
              type="button"
              aria-pressed={mine}
              onClick={() => setMine((value) => !value)}
              className={cx(toggle, mine ? 'border-accent bg-tint text-fg' : 'border-line text-muted hover:text-fg')}
            >
              Favourites on podium
            </button>
          )}
        </div>
      </div>

      {events.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4 xl:grid-cols-4">
          {events.map((event) => (
            <SeasonEventCard
              key={event.id}
              event={event}
              timeZone={timeZone}
              isFavourite={isFavourite}
              analytics={Boolean(user?.is_premium && event.telemetry)}
            />
          ))}
        </div>
      ) : (
        <p className="rounded-[22px] border border-line bg-surface py-10 text-center type-body-s text-muted">
          No rounds match these filters.
        </p>
      )}
    </div>
  )
}

export default function ResultsPage() {
  const { id } = useParams()
  const { user } = useAuth()
  usePageTitle(user && id ? null : 'Results')

  if (!user) {
    return <MembersOnly title="Results" />
  }
  if (!id) {
    return <Season />
  }
  return <EventResults id={id} />
}

function EventResults({ id }: { id: string }) {
  const { user } = useAuth()
  const timeZone = useTimezone()
  const [params] = useSearchParams()
  const { data, error, loading } = useApi<ResultsResponse>(`/f1/events/${id}/results/`, {
    session: params.get('session'),
  })
  usePageTitle(data ? `${data.event.name} results` : 'Results')
  const session = data?.session ?? null
  const race = session ? isRace(session.type) : false
  const control = useApi<RaceControlResponse>(race ? `/f1/events/${id}/race-control/` : null, {
    session: session ? String(session.id) : null,
  })
  const season = data ? String(data.event.season) : null
  const favorites = useApi<Favorites>('/me/favorites/')
  const drivers = useApi<StandingsResponse<DriverStanding>>(season && '/f1/standings/drivers/', { season })
  const constructors = useApi<StandingsResponse<ConstructorStanding>>(season && '/f1/standings/constructors/', {
    season,
  })
  const reports = useApi<RaceReport[]>(user?.is_premium && season ? '/reports/' : null, { season })
  const [reportOpen, setReportOpen] = useState(false)

  if (error) {
    return error.code === 'not_found' ? (
      <Message title="Results not found" text="This round is not in the F1 calendar." />
    ) : (
      <Message title="Results" text="Results are not available right now. Try again in a moment." />
    )
  }
  if (loading || !data) {
    return <div className={cx(pageWidth, 'py-16 type-body text-muted')}>Loading results…</div>
  }

  const { event } = data
  const where = event.circuit?.name
  const sprint = session?.type === 'SPRINT' ? '?session=SPRINT' : ''
  const analytics = user?.is_premium ? `/analytics/${id}${sprint}` : undefined
  const report = reports.data?.find((item) => item.event.id === event.id)

  return (
    <div className={page}>
      <nav aria-label="Breadcrumbs" className="flex items-center gap-2 type-body-s text-muted">
        <Link to={`/results?season=${event.season}`} className="hover:text-fg">
          Results
        </Link>
        <span>/</span>
        <SeasonPicker season={event.season} to={(year) => `/results?season=${year}`} />
        <span>/</span>
        <span className="text-fg">Round {event.round}</span>
      </nav>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="type-display-title text-fg lg:type-display-2xl">{event.name}</h1>
          <p className="type-body text-muted">
            {where ? `${where}, ` : ''}
            {formatLongDate(event.end_date)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {report && (
            <Button
              variant="secondary"
              size="l"
              icon="download"
              className="bg-surface"
              onClick={() => setReportOpen(true)}
            >
              Race report
            </Button>
          )}
          <RoundLink event={data.previous} side="previous" to={(item) => `/results/${item.id}`} />
          <RoundLink event={data.next} side="next" to={(item) => `/results/${item.id}`} />
        </div>
      </div>

      {data.sessions.length > 0 && (
        <SessionTabs
          sessions={data.sessions}
          active={session?.id}
          to={(item) => (item.id === data.sessions[0].id ? `/results/${id}` : `/results/${id}?session=${item.type}`)}
        />
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_400px]">
        <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-3.5 lg:p-[22px]">
          {session && data.results.length ? (
            <>
              <ResultsTable rows={data.results} sessionType={session.type} />
              {race && (
                <p className="px-1.5 type-caption-s text-muted">
                  Purple marks the fastest lap of the race. Your favourite drivers are highlighted.
                </p>
              )}
            </>
          ) : (
            <p className="py-6 text-center type-body-s text-muted">
              No results yet. They appear a few hours after each session.
            </p>
          )}
        </section>

        <div className="flex flex-col gap-5">
          {favorites.data && (
            <FavouritesCard
              favorites={favorites.data}
              results={data.results}
              drivers={drivers.data?.standings ?? []}
              constructors={constructors.data?.standings ?? []}
              race={race}
            />
          )}
          {control.data && (
            <RaceControlCard
              messages={control.data.messages}
              start={control.data.session?.start_time ?? null}
              timeZone={timeZone}
            />
          )}
          {race && data.telemetry !== 'missing' && <AnalyticsTeaser to={analytics} />}
        </div>
      </div>
      {report && reportOpen && <ReportSheet report={report} onClose={() => setReportOpen(false)} />}
    </div>
  )
}
