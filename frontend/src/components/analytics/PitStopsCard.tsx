import { useState } from 'react'
import { cx } from '../../lib/cx'
import type { StrategyData } from '../../types/api'

type Props = { strategy: StrategyData }

type Entry = { key: string; lap: number; code: string; seconds: number | null; note: string; counted: boolean }

const SHOWN = 8

function duration(seconds: number | null) {
  if (seconds === null) {
    return '–'
  }
  if (seconds < 60) {
    return `${seconds.toFixed(2)} s`
  }
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${(seconds - minutes * 60).toFixed(1).padStart(4, '0')}`
}

export default function PitStopsCard({ strategy }: Props) {
  const [all, setAll] = useState(false)
  const stops: Entry[] = strategy.drivers
    .flatMap((row) =>
      row.pit_stops.map((stop) => ({
        key: `${row.driver.id}-${stop.lap}`,
        lap: stop.lap,
        code: row.driver.code,
        seconds: stop.duration_s,
        note: stop.tyre_change ? '' : 'no tyre change',
        counted: true,
      })),
    )
    .sort((a, b) => (a.seconds ?? Infinity) - (b.seconds ?? Infinity))
  const halted: Entry[] = strategy.drivers
    .flatMap((row) =>
      row.red_flag_stops.map((stop) => ({
        key: `${row.driver.id}-red-${stop.lap}`,
        lap: stop.lap,
        code: row.driver.code,
        seconds: stop.duration_s,
        note: stop.parked ? 'red flag, not counted' : 'pit lane under red flag',
        counted: false,
      })),
    )
    .sort((a, b) => a.lap - b.lap)
  const shown = all ? [...stops, ...halted] : stops.slice(0, SHOWN)
  const more = stops.length + halted.length - shown.length

  return (
    <section className="flex flex-col gap-3 rounded-[18px] border border-line bg-surface p-3.5 lg:rounded-[22px] lg:p-6">
      <div className="flex items-center justify-between">
        <h2 className="type-heading-m text-fg lg:type-heading-l">Pit stops</h2>
        {(more > 0 || all) && (
          <button
            type="button"
            onClick={() => setAll(!all)}
            className="type-caption-semibold text-accent-text transition hover:opacity-80"
          >
            {all ? 'Fastest only' : `Show all ${stops.length + halted.length}`}
          </button>
        )}
      </div>
      {shown.length ? (
        <table className="w-full border-separate border-spacing-0">
          <thead>
            <tr className="text-left type-caption-s text-muted">
              <th className="w-14 pb-2 font-normal">Lap</th>
              <th className="pb-2 font-normal">Driver</th>
              <th className="pb-2 text-right font-normal">Pit lane</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((entry) => (
              <tr key={entry.key} className={cx(!entry.counted && 'text-muted')}>
                <td className="border-t border-line py-2.5 type-mono-s text-muted">{entry.lap}</td>
                <td className="border-t border-line py-2.5">
                  <span className={cx('type-body-s-semibold', entry.counted ? 'text-fg' : 'text-muted')}>
                    {entry.code}
                  </span>
                  {entry.note && <span className="ml-1.5 type-caption-s text-muted">{entry.note}</span>}
                </td>
                <td
                  className={cx(
                    'border-t border-line py-2.5 text-right type-mono-s',
                    entry.counted ? 'text-fg' : 'text-muted line-through',
                  )}
                >
                  {duration(entry.seconds)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="type-body-s text-muted">No pit stops in this race.</p>
      )}
    </section>
  )
}
