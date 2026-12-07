import { COMPOUNDS, compound } from '../../lib/f1'
import type { StrategyData } from '../../types/api'

type Props = { strategy: StrategyData; laps: number }

export default function StintsCard({ strategy, laps }: Props) {
  const rows = strategy.drivers.filter((row) => row.stints.length)
  const total = Math.max(laps, ...rows.flatMap((row) => row.stints.map((stint) => stint.lap_end ?? 0)), 1)
  const ticks = [1, ...[20, 40, 60].filter((tick) => tick < total - 5), total]
  const legend = Object.entries(COMPOUNDS)
  if (rows.some((row) => row.stints.some((stint) => !COMPOUNDS[stint.compound]))) {
    legend.push(['UNKNOWN', compound('')])
  }

  return (
    <section className="flex flex-col gap-4 rounded-[18px] border border-line bg-surface p-3.5 lg:rounded-[22px] lg:p-6">
      <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
        <h2 className="type-heading-m text-fg lg:type-heading-l">Tyre stints</h2>
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {legend.map(([key, item]) => (
            <span key={key} className="inline-flex items-center gap-1.5 type-caption-s text-muted">
              <span
                className="flex size-4 items-center justify-center rounded type-label"
                style={{ backgroundColor: item.color, color: item.text }}
              >
                {item.label[0]}
              </span>
              {item.label}
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <div className="scroll-area flex max-h-[352px] flex-col gap-2 pr-2">
          {rows.map((row) => (
            <div key={row.driver.id} className="flex items-center gap-3">
              <span className="w-10 shrink-0 type-mono-xs-bold text-fg">{row.driver.code}</span>
              <div className="relative h-7 flex-1">
                {row.stints.map((stint) => {
                  const end = stint.lap_end ?? total
                  const length = end - stint.lap_start + 1
                  const tyre = compound(stint.compound)
                  return (
                    <span
                      key={stint.number}
                      title={`${tyre.label}, laps ${stint.lap_start}–${end}`}
                      className="absolute inset-y-0 flex items-center overflow-hidden rounded-md px-1.5 type-mono-xs-bold whitespace-nowrap"
                      style={{
                        left: `calc(${((stint.lap_start - 1) / total) * 100}% + 1px)`,
                        width: `calc(${(length / total) * 100}% - 2px)`,
                        backgroundColor: tyre.color,
                        color: tyre.text,
                      }}
                    >
                      {length > 2 && `${tyre.label[0]} ${length > 3 ? length : ''}`}
                    </span>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="relative mr-[14px] ml-[52px] h-4">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute -translate-x-1/2 type-mono-xs text-muted first:translate-x-0 last:-translate-x-full"
              style={{ left: `${((tick - 1) / (total - 1 || 1)) * 100}%` }}
            >
              {tick}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
