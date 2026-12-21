import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { pageWidth } from '../components/layout/page'
import Countdown from '../components/schedule/Countdown'
import SessionRow from '../components/schedule/SessionRow'
import Stripes from '../components/schedule/Stripes'
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import Icon from '../components/ui/Icon'
import SeriesTag from '../components/ui/SeriesTag'
import { useEvent } from '../hooks/useEvent'
import { useNow } from '../hooks/useNow'
import { usePageTitle } from '../hooks/usePageTitle'
import { useTimezone } from '../hooks/useTimezone'
import { cx } from '../lib/cx'
import { formatDateRange, formatSessionDay, formatTime } from '../lib/datetime'
import { resultsReady } from '../lib/f1'
import { shortName } from '../lib/series'

const stripes = [
  { d: 'M470 0H620L470 420H320Z' },
  { d: 'M650 0H696L546 420H500Z', opacity: 0.6 },
  { d: 'M716 0H732L582 420H566Z', opacity: 0.4 },
]

export default function EventPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const timeZone = useTimezone()
  const now = useNow()
  const { event, missing, broken, loading } = useEvent(id)
  usePageTitle(event?.name ?? 'Event')

  if (loading) {
    return <div className={cx(pageWidth, 'py-16 type-body text-muted')}>Loading the event…</div>
  }

  if (missing || !event) {
    return (
      <section className={cx(pageWidth, 'flex flex-col items-start gap-4 py-24')}>
        <h1 className="type-display-l">{broken ? 'Event is not available' : 'Event not found'}</h1>
        <p className="type-body text-muted">
          {broken
            ? 'The calendar could not be loaded. Try again in a moment.'
            : 'It may have been removed from the calendar.'}
        </p>
        <ButtonLink to="/calendar" variant="secondary">
          Open calendar
        </ButtonLink>
      </section>
    )
  }

  const dates = formatDateRange(event.start_date, event.end_date)
  const seriesName = shortName(event.series)
  const next = event.is_cancelled
    ? undefined
    : event.sessions.find((session) => session.start_time && Date.parse(session.start_time) > now)
  const place = [event.circuit?.name, event.circuit?.locality, event.circuit?.country].filter(Boolean).join(', ')
  const results = Boolean(user) && event.series.code === 'f1' && resultsReady(event, now)

  return (
    <div className={cx(pageWidth, 'flex flex-col gap-5 pt-4 pb-16 lg:pt-7')}>
      <Link
        to={`/calendar?month=${event.start_date.slice(0, 7)}`}
        className="inline-flex items-center gap-1 self-start type-caption-semibold text-muted transition hover:text-fg"
      >
        <Icon name="chevron-left" size={16} />
        Calendar
      </Link>

      <section className="relative flex min-h-[300px] flex-col justify-end gap-5 overflow-hidden rounded-[20px] bg-[#0b0c10] p-5 text-[#f4f5f7] lg:min-h-[340px] lg:rounded-[28px] lg:p-7">
        <Stripes viewBox="0 0 800 420" stripes={stripes} className="top-0 right-0 h-[420px] w-[800px]" />
        <div className="relative flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <SeriesTag label={seriesName} color={event.series.color} />
            <span className="type-caption text-[#c9cdd5]">
              {event.season}, round {event.round}
            </span>
            {event.is_cancelled && (
              <span className="rounded-full bg-accent px-2.5 py-0.5 type-caption-semibold text-on-accent">
                Cancelled
              </span>
            )}
          </div>
          <h1 className="max-w-[720px] type-display-m lg:type-display-xl">{event.name}</h1>
          <p className="type-body-s text-[#d5d8de] lg:type-body">
            {dates.days} {dates.month}
            {place && ` · ${place}`}
          </p>
        </div>
        {next?.start_time && (
          <div className="relative flex flex-col gap-2 lg:flex-row lg:items-end lg:gap-6">
            <Countdown target={next.start_time} now={now} className="lg:w-[298px]" />
            <p className="type-body-s text-[#d5d8de]">
              {next.name}, {formatSessionDay(next.start_time, timeZone)} at {formatTime(next.start_time, timeZone)}
            </p>
          </div>
        )}
        {results && (
          <ButtonLink to={`/results/${event.id}`} variant="on-dark" size="l" className="relative self-start">
            Results
          </ButtonLink>
        )}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[2fr_1fr]">
        <Card title="Schedule" description={`Times in ${timeZone}.`}>
          {event.sessions.length ? (
            <ul>
              {event.sessions.map((session) => (
                <SessionRow
                  key={session.id}
                  session={session}
                  detail={
                    session.start_time ? formatSessionDay(session.start_time, timeZone, true) : 'Time to be announced'
                  }
                  color={event.series.color}
                  timeZone={timeZone}
                  past={Boolean(session.start_time && Date.parse(session.start_time) <= now)}
                />
              ))}
            </ul>
          ) : (
            <p className="type-body-s text-muted">The series has not published the session times yet.</p>
          )}
        </Card>
        {user ? (
          <Card
            title="In your calendar"
            description="Your .ics link adds sessions of your first 3 favourite series to Google Calendar, Apple Calendar or Outlook."
          >
            <ButtonLink to="/settings" variant="secondary" size="l" className="self-start">
              Calendar feed settings
            </ButtonLink>
          </Card>
        ) : (
          <Card
            title={`Follow ${seriesName}`}
            description="A free account keeps your series first in the calendar and adds their sessions to your own calendar app."
          >
            <ButtonLink to="/sign-up" variant="accent" size="l" className="self-start">
              Create free account
            </ButtonLink>
          </Card>
        )}
      </div>
    </div>
  )
}
