import { formatSessionDay, formatTime } from '../../lib/datetime'
import { shortName } from '../../lib/series'
import type { UpcomingSession } from '../../lib/sessions'
import type { Series } from '../../types/api'
import Countdown from '../schedule/Countdown'
import Stripes from '../schedule/Stripes'
import { ButtonLink } from '../ui/Button'
import SeriesTag from '../ui/SeriesTag'

type Props = {
  next: UpcomingSession | null
  series?: Series
  timeZone: string
  now: number
  loading: boolean
  layout: 'mobile' | 'desktop'
}

const desktopStripes = [
  { d: 'M470 0H620L470 420H320Z' },
  { d: 'M650 0H696L546 420H500Z', opacity: 0.6 },
  { d: 'M716 0H732L582 420H566Z', opacity: 0.4 },
]

const mobileStripes = [{ d: 'M220 0H320L230 200H130Z' }, { d: 'M340 0H370L280 200H250Z', opacity: 0.6 }]

const roundOutline = 'font-display font-bold leading-none text-transparent select-none'

function Empty({ loading }: { loading: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="type-display-s text-[#f4f5f7] lg:type-display-l">
        {loading ? 'Looking for the next session…' : 'No sessions announced yet'}
      </p>
      {!loading && (
        <p className="type-body-s text-[#d5d8de] lg:type-body">
          The calendar fills up as series publish their schedules.
        </p>
      )}
    </div>
  )
}

export default function NextSessionHero({ next, series, timeZone, now, loading, layout }: Props) {
  const seriesName = series ? shortName(series) : next?.event.series.toUpperCase()
  const start = next?.session.start_time

  if (layout === 'mobile') {
    return (
      <section className="relative h-[400px] overflow-hidden bg-[#0b0c10] text-[#f4f5f7]">
        <Stripes viewBox="0 0 390 400" stripes={mobileStripes} className="inset-0 size-full" />
        {next && (
          <span
            aria-hidden="true"
            className={`absolute top-[45px] right-2.5 text-[150px] [-webkit-text-stroke:1.5px_rgb(255_255_255/0.16)] ${roundOutline}`}
          >
            {next.event.round}
          </span>
        )}
        <div className="absolute inset-x-4 bottom-4 flex flex-col rounded-[20px] border border-white/16 bg-white/8 p-4 backdrop-blur-[16px]">
          {next && start ? (
            <>
              <p className="type-caption text-[#c9cdd5]">
                Next session, {seriesName} round {next.event.round}
              </p>
              <div className="flex flex-col gap-0.5 pt-1">
                <h1 className="type-display-s">{next.event.name}</h1>
                <p className="type-body-s text-[#d5d8de]">
                  {next.session.name}, {formatSessionDay(start, timeZone)} at {formatTime(start, timeZone)}
                </p>
              </div>
              <Countdown target={start} now={now} className="py-3" />
              <ButtonLink to={`/events/${next.event.id}`} variant="on-dark" size="l" block>
                Weekend schedule
              </ButtonLink>
            </>
          ) : (
            <Empty loading={loading} />
          )}
        </div>
      </section>
    )
  }

  return (
    <section className="relative flex h-[476px] flex-col justify-end overflow-hidden rounded-[28px] bg-[#0b0c10] p-7 text-[#f4f5f7]">
      <Stripes viewBox="0 0 800 420" stripes={desktopStripes} className="top-0 right-0 h-[420px] w-[800px]" />
      {next && (
        <span
          aria-hidden="true"
          className={`absolute -top-8 right-5 text-[250px] [-webkit-text-stroke:2px_rgb(255_255_255/0.16)] ${roundOutline}`}
        >
          {next.event.round}
        </span>
      )}
      <div className="relative flex max-w-[500px] flex-col gap-[18px] rounded-[22px] border border-white/16 bg-white/8 px-6 py-[22px] backdrop-blur-[16px]">
        {next && start ? (
          <>
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                {series && <SeriesTag label={shortName(series)} color={series.color} />}
                <span className="type-caption text-[#c9cdd5]">Next session, round {next.event.round}</span>
              </div>
              <div className="flex flex-col gap-1">
                <h1 className="type-display-xl">{next.event.name}</h1>
                <p className="type-body text-[#d5d8de]">
                  {next.session.name}, {formatSessionDay(start, timeZone, true)} at {formatTime(start, timeZone)}
                </p>
              </div>
            </div>
            <Countdown target={start} now={now} size="l" />
            <ButtonLink to={`/events/${next.event.id}`} variant="on-dark" size="l" className="self-start">
              Weekend schedule
            </ButtonLink>
          </>
        ) : (
          <Empty loading={loading} />
        )}
      </div>
    </section>
  )
}
