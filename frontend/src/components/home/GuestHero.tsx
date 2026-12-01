import { formatSessionDay, formatTime } from '../../lib/datetime'
import { shortName } from '../../lib/series'
import { shortEventName, type UpcomingSession } from '../../lib/sessions'
import type { Series } from '../../types/api'
import Countdown from '../schedule/Countdown'
import Stripes from '../schedule/Stripes'

type CardProps = {
  next: UpcomingSession | null
  series?: Series
  timeZone: string
  now: number
  loading: boolean
}

type Props = CardProps & { layout: 'mobile' | 'desktop' }

const desktopStripes = [
  { d: 'M769.6 0H972.3L769.6 445.8H567Z' },
  { d: 'M1013.6 0H1074.4L871.8 445.8H811Z', opacity: 0.6 },
  { d: 'M1114.6 0H1136.9L934.2 445.8H912Z', opacity: 0.4 },
]

const mobileStripes = [
  { d: 'M240 0H350L260 260H150Z', opacity: 0.9 },
  { d: 'M370 0H400L310 260H280Z', opacity: 0.5 },
]

const title = 'Every session from F1 to IMSA, in your time zone.'

function NextCard({ next, series, timeZone, now, loading, className }: CardProps & { className?: string }) {
  if (!next) {
    return (
      <div className={className}>
        <p className="type-display-s text-[#f4f5f7]">
          {loading ? 'Looking for the next session…' : 'No sessions announced yet'}
        </p>
        {!loading && (
          <p className="pt-1 type-body-s text-[#d5d8de]">The calendar fills up as series publish their schedules.</p>
        )}
      </div>
    )
  }
  const start = next.session.start_time
  const seriesName = series ? shortName(series) : next.event.series.toUpperCase()

  return (
    <div className={className}>
      <p className="type-caption text-[#c9cdd5]">
        Next session, {seriesName} round {next.event.round}
      </p>
      <div className="flex flex-col gap-0.5 pt-1">
        <p className="type-display-s text-[#f4f5f7]">
          <span className="lg:hidden">{next.event.name}</span>
          <span className="hidden lg:inline">{shortEventName(next.event.name)}</span>
        </p>
        <p className="type-body-s text-[#d5d8de]">
          {next.session.name}, {formatSessionDay(start, timeZone)} at {formatTime(start, timeZone)}
        </p>
      </div>
      <Countdown target={start} now={now} className="pt-3 lg:pt-3.5" />
    </div>
  )
}

export default function GuestHero({ layout, ...props }: Props) {
  if (layout === 'mobile') {
    return (
      <section className="relative flex min-h-[500px] flex-col justify-between overflow-hidden bg-[#0b0c10] px-4 pt-24 pb-4">
        <Stripes viewBox="0 0 390 500" stripes={mobileStripes} className="inset-0 size-full" />
        <h1 className="relative type-display-title text-[#f4f5f7]">{title}</h1>
        <NextCard
          {...props}
          className="relative mt-10 rounded-[20px] border border-white/16 bg-white/8 p-4 backdrop-blur-[16px]"
        />
      </section>
    )
  }

  return (
    <section className="relative flex h-[440px] items-end justify-between gap-8 overflow-hidden rounded-[28px] bg-[#0b0c10] p-12">
      <Stripes viewBox="0 0 1216 446" stripes={desktopStripes} className="-top-[3px] right-0 h-[446px] w-[1216px]" />
      <div className="relative flex max-w-[600px] flex-col gap-[18px]">
        <h1 className="type-display-2xl text-[#f4f5f7]">{title}</h1>
        <p className="max-w-[480px] type-body text-[#c9cdd5]">
          Eight series in one calendar. Create a free account to see F1 results, standings and driver pages.
        </p>
      </div>
      <NextCard
        {...props}
        className="relative w-[340px] shrink-0 rounded-[22px] border border-white/16 bg-white/8 p-5 backdrop-blur-[16px]"
      />
    </section>
  )
}
