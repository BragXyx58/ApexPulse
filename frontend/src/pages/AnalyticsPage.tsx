import { useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import AnalyticsLocked from '../components/analytics/AnalyticsLocked'
import AnalyticsState from '../components/analytics/AnalyticsState'
import GridCard from '../components/analytics/GridCard'
import KpiGrid from '../components/analytics/KpiGrid'
import PaceCard from '../components/analytics/PaceCard'
import PitStopsCard from '../components/analytics/PitStopsCard'
import StintsCard from '../components/analytics/StintsCard'
import TelemetryCard from '../components/analytics/TelemetryCard'
import WeatherCard from '../components/analytics/WeatherCard'
import MembersOnly from '../components/f1/MembersOnly'
import RaceControlCard from '../components/f1/RaceControlCard'
import RoundLink from '../components/f1/RoundLink'
import SeasonPicker from '../components/f1/SeasonPicker'
import SessionTabs from '../components/f1/SessionTabs'
import { pageWidth } from '../components/layout/page'
import { ButtonLink } from '../components/ui/Button'
import { useAnalytics } from '../hooks/useAnalytics'
import { useApi } from '../hooks/useApi'
import { usePageTitle } from '../hooks/usePageTitle'
import { useTimezone } from '../hooks/useTimezone'
import { cx } from '../lib/cx'
import { formatLongDate } from '../lib/datetime'
import { isRace } from '../lib/f1'
import type {
  DriverStanding,
  Favorites,
  OverviewData,
  RaceControlResponse,
  ResultsResponse,
  StandingsResponse,
  StrategyData,
} from '../types/api'

const page = cx(pageWidth, 'flex flex-col gap-4 pt-5 pb-16 lg:gap-5 lg:pt-7')

export default function AnalyticsPage() {
  const { user } = useAuth()
  const { id } = useParams()
  usePageTitle(user?.is_premium ? null : 'Race analytics')

  if (!user) {
    return <MembersOnly title="Race analytics" />
  }
  if (!user.is_premium) {
    return (
      <div className={page}>
        <h1 className="type-display-title text-fg lg:type-display-h1">Race analytics</h1>
        <AnalyticsLocked />
      </div>
    )
  }
  return id ? <EventAnalytics key={id} id={id} /> : <Latest />
}

function Latest() {
  const { data, error } = useApi<StandingsResponse<DriverStanding>>('/f1/standings/drivers/')
  usePageTitle('Race analytics')
  if (data?.event) {
    return <Navigate to={`/analytics/${data.event.id}`} replace />
  }
  return (
    <div className={cx(pageWidth, 'py-16 type-body text-muted')}>
      {error || data ? 'No races to analyse yet.' : 'Loading the last race…'}
    </div>
  )
}

function EventAnalytics({ id }: { id: string }) {
  const timeZone = useTimezone()
  const [params] = useSearchParams()
  const [picked, setPicked] = useState<string[] | null>(null)
  const results = useApi<ResultsResponse>(`/f1/events/${id}/results/`, { session: params.get('session') ?? 'RACE' })
  usePageTitle(results.data ? `${results.data.event.name} analytics` : 'Race analytics')
  const session = results.data?.session
  const missing = results.data?.telemetry === 'missing'
  const sid = session && isRace(session.type) && !missing ? session.id : null
  const overview = useAnalytics<OverviewData>(sid ? `/f1/sessions/${sid}/overview/` : null)
  const strategy = useAnalytics<StrategyData>(sid ? `/f1/sessions/${sid}/strategy/` : null)
  const control = useApi<RaceControlResponse>(sid ? `/f1/events/${id}/race-control/` : null, {
    session: sid ? String(sid) : null,
  })
  const favourites = useApi<Favorites>('/me/favorites/')

  if (results.error) {
    return (
      <section className={cx(pageWidth, 'flex flex-col items-start gap-4 py-24')}>
        <h1 className="type-display-l text-fg">Race not found</h1>
        <p className="type-body text-muted">Analytics is available for F1 races and sprints.</p>
        <ButtonLink to="/analytics" variant="secondary">
          Last race
        </ButtonLink>
      </section>
    )
  }
  if (!results.data || !session) {
    return <div className={cx(pageWidth, 'py-16 type-body text-muted')}>Loading the race…</div>
  }

  const { event } = results.data
  const drivers = results.data.results
    .filter((row) => row.position)
    .map(({ driver, constructor }) => ({ driver, constructor }))
  const selected = picked ?? drivers.slice(0, 3).map((row) => row.driver.id)
  const chosen = selected.flatMap((driverId) => drivers.filter((row) => row.driver.id === driverId))
  const laps = overview.data?.numbers.laps ?? results.data.results[0]?.laps ?? 0
  const races = results.data.sessions.filter((item) => isRace(item.type))
  const redFlagEntries = strategy.data?.drivers.reduce((sum, row) => sum + row.red_flag_stops.length, 0) ?? 0
  const notReady = overview.error?.code === 'not_found' || strategy.error?.code === 'not_found'
  const sprint = session.type === 'SPRINT'

  return (
    <div className={page}>
      <nav aria-label="Breadcrumbs" className="flex items-center gap-2 type-body-s text-muted">
        <Link to={`/results?season=${event.season}`} className="hover:text-fg">
          Results
        </Link>
        <span>/</span>
        <SeasonPicker season={event.season} to={(year) => `/results?season=${year}`} />
        <span>/</span>
        <Link to={sprint ? `/results/${id}?session=SPRINT` : `/results/${id}`} className="hover:text-fg">
          Round {event.round}
        </Link>
        <span>/</span>
        <span className="text-fg">{sprint ? 'Sprint analytics' : 'Analytics'}</span>
      </nav>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="type-display-title text-fg lg:type-display-2xl">{event.name}</h1>
          <p className="type-body text-muted">
            {laps ? `${laps} laps, ` : ''}
            {formatLongDate(event.end_date)}
          </p>
        </div>
        <div className="flex gap-2">
          <RoundLink event={results.data.previous} side="previous" to={(item) => `/analytics/${item.id}`} />
          <RoundLink event={results.data.next} side="next" to={(item) => `/analytics/${item.id}`} />
        </div>
      </div>

      {races.length > 1 && (
        <SessionTabs
          sessions={races}
          active={session.id}
          to={(item) => (item.type === 'RACE' ? `/analytics/${id}` : `/analytics/${id}?session=${item.type}`)}
        />
      )}

      {missing ? (
        <section className="flex flex-col items-start gap-3 rounded-[22px] border border-line bg-surface p-6 lg:p-8">
          <h2 className="type-heading-m text-fg lg:type-heading-l">No analytics for this race</h2>
          <p className="max-w-[560px] type-body text-muted">
            Lap data for this race is not loaded, so there are no pace, telemetry or tyre charts. The results are
            there.
          </p>
          <ButtonLink
            to={session.type === 'SPRINT' ? `/results/${id}?session=SPRINT` : `/results/${id}`}
            variant="secondary"
          >
            Open results
          </ButtonLink>
        </section>
      ) : notReady ? (
        <AnalyticsState loading={false} error={{ code: 'not_found', detail: '' }} onRetry={() => undefined} />
      ) : (
        <>
          {overview.data ? (
            <KpiGrid
              overview={overview.data}
              interruptions={control.data?.interruptions ?? []}
              redFlagEntries={redFlagEntries}
            />
          ) : (
            <AnalyticsState
              loading={overview.loading}
              error={overview.error}
              onRetry={overview.retry}
              height="h-[120px]"
            />
          )}

          <PaceCard
            key={session.id}
            sessionId={session.id}
            drivers={drivers}
            favourites={favourites.data?.drivers ?? []}
            selected={selected}
            onSelect={setPicked}
          />

          {control.data && (
            <RaceControlCard
              messages={control.data.messages}
              start={control.data.session?.start_time ?? null}
              timeZone={timeZone}
              wide
            />
          )}

          <TelemetryCard
            key={`${session.id}-${chosen[0]?.driver.id}`}
            sessionId={session.id}
            drivers={chosen}
            laps={laps}
          />

          {strategy.data && (
            <div className="grid items-start gap-4 lg:grid-cols-[1fr_500px] lg:gap-5">
              <StintsCard strategy={strategy.data} laps={laps} />
              <PitStopsCard strategy={strategy.data} />
            </div>
          )}

          {overview.data && (
            <div className="grid items-start gap-4 lg:grid-cols-[1fr_500px] lg:gap-5">
              <GridCard overview={overview.data} />
              <WeatherCard weather={overview.data.weather} />
            </div>
          )}
        </>
      )}
    </div>
  )
}
