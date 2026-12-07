import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import AnalyticsTeaser from '../components/f1/AnalyticsTeaser'
import FavouritesCard from '../components/f1/FavouritesCard'
import MembersOnly from '../components/f1/MembersOnly'
import RaceControlCard from '../components/f1/RaceControlCard'
import ResultsTable from '../components/f1/ResultsTable'
import SessionTabs from '../components/f1/SessionTabs'
import { pageWidth } from '../components/layout/page'
import { ButtonLink } from '../components/ui/Button'
import { useApi } from '../hooks/useApi'
import { useTimezone } from '../hooks/useTimezone'
import { cx } from '../lib/cx'
import { formatLongDate } from '../lib/datetime'
import { isRace, placeName } from '../lib/f1'
import type {
  ConstructorStanding,
  DriverStanding,
  EventHeader,
  Favorites,
  RaceControlResponse,
  ResultsResponse,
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

function Latest() {
  const { data, error } = useApi<StandingsResponse<DriverStanding>>('/f1/standings/drivers/')
  if (error) {
    return <Message title="Results" text="Results are not available right now. Try again in a moment." />
  }
  if (!data) {
    return <div className={cx(pageWidth, 'py-16 type-body text-muted')}>Loading results…</div>
  }
  if (!data.event) {
    return <Message title="No results yet" text="Results appear a few hours after each F1 race." />
  }
  return <Navigate to={`/results/${data.event.id}`} replace />
}

function Neighbour({ event, side }: { event: EventHeader | null; side: 'previous' | 'next' }) {
  if (!event) {
    return null
  }
  const label = event.circuit?.country ?? placeName(event.name)
  return (
    <ButtonLink to={`/results/${event.id}`} variant="secondary" size="l" className="bg-surface">
      {side === 'previous' ? `‹ ${label}` : `${label} ›`}
    </ButtonLink>
  )
}

export default function ResultsPage() {
  const { id } = useParams()
  const { user } = useAuth()

  if (!user) {
    return <MembersOnly title="Results" />
  }
  if (!id) {
    return <Latest />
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

  return (
    <div className={page}>
      <nav aria-label="Breadcrumbs" className="flex items-center gap-2 type-body-s text-muted">
        <Link to="/results" className="hover:text-fg">
          Results
        </Link>
        <span>/</span>
        <span>{event.season}</span>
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
        <div className="flex gap-2">
          <Neighbour event={data.previous} side="previous" />
          <Neighbour event={data.next} side="next" />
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
          {race && <AnalyticsTeaser to={analytics} />}
        </div>
      </div>
    </div>
  )
}
