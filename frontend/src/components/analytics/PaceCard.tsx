import type { ChartOptions } from 'chart.js'
import { useMemo } from 'react'
import { Line } from 'react-chartjs-2'
import { useAnalytics } from '../../hooks/useAnalytics'
import { chartColors, MONO, swatch, zonesPlugin, type Zone } from '../../lib/chart'
import { formatLap, lineStyles } from '../../lib/f1'
import type { DriverLine, PaceData } from '../../types/api'
import { useTheme } from '../../theme/useTheme'
import AnalyticsState from './AnalyticsState'
import DriverPicker from './DriverPicker'

type Props = {
  sessionId: number
  drivers: DriverLine[]
  favourites: string[]
  selected: string[]
  onSelect: (selected: string[]) => void
}

const LIMIT = 3
const SLOW = 1.07

const zoneStyle = {
  SAFETY_CAR: { color: 'rgba(245, 197, 24, 0.16)', label: 'SC' },
  VSC: { color: 'rgba(245, 197, 24, 0.1)', label: 'VSC' },
  RED_FLAG: { color: 'rgba(229, 72, 77, 0.2)', label: 'Red flag' },
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

function minutes(seconds: number) {
  const whole = Math.floor(seconds / 60)
  return `${whole}:${String(Math.round(seconds - whole * 60)).padStart(2, '0')}`
}

export default function PaceCard({ sessionId, drivers, favourites, selected, onSelect }: Props) {
  const { theme } = useTheme()
  const { data, error, loading, retry } = useAnalytics<PaceData>(`/f1/sessions/${sessionId}/pace/`, {
    drivers: [...selected].sort().join(','),
  })

  const chart = useMemo(() => {
    if (!data) {
      return null
    }
    const colors = chartColors()
    const ordered = selected
      .map((id) => data.drivers.find((row) => row.driver.id === id))
      .filter((row): row is PaceData['drivers'][number] => Boolean(row))
    const styles = lineStyles(ordered)
    const hidden = new Set<number>([1])
    for (const zone of data.zones) {
      for (let lap = zone.from_lap ?? 1; lap <= zone.to_lap + 1; lap++) {
        hidden.add(lap)
      }
    }
    const best = ordered.map((row) => {
      const laps = row.times.flatMap((ms, index) => (ms ? [{ lap: index + 1, ms }] : []))
      return laps.reduce<(typeof laps)[number] | undefined>(
        (min, item) => (!min || item.ms < min.ms ? item : min),
        undefined,
      )
    })
    const datasets = ordered.map((row, index) => {
      const skip = new Set([...hidden, ...row.pit_laps])
      const clean = row.times.filter((ms, lap): ms is number => Boolean(ms) && !skip.has(lap + 1))
      const limit = median(clean) * SLOW
      const points = row.times.map((ms, lap) => ({
        x: lap + 1,
        y: ms && !skip.has(lap + 1) && ms <= limit ? ms / 1000 : null,
      }))
      const style = styles[row.driver.id]
      const bestLap = best[index]?.lap
      return {
        label: row.driver.code,
        data: points,
        borderColor: style.color,
        backgroundColor: style.color,
        borderDash: style.dashed ? [5, 3] : [],
        borderWidth: 2,
        spanGaps: false,
        pointRadius: points.map((point) => (point.x === bestLap && point.y ? 4.5 : 0)),
        pointHoverRadius: 4,
      }
    })
    const values = datasets.flatMap((set) => set.data.map((point) => point.y)).filter((y): y is number => y !== null)
    const low = values.length ? Math.floor(Math.min(...values) - 0.3) : undefined
    const high = values.length ? Math.ceil(Math.max(...values) + 0.3) : undefined
    const zones: Zone[] = data.zones.map((zone) => ({
      from: (zone.from_lap ?? 1) - 0.5,
      to: zone.to_lap + 0.5,
      ...zoneStyle[zone.kind],
    }))
    const options: ChartOptions<'line'> = {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 250 },
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          type: 'linear',
          min: 1,
          max: data.laps.length,
          grid: { display: false },
          border: { display: false },
          ticks: { font: { family: MONO, size: 11 }, color: colors.muted, stepSize: 10 },
        },
        y: {
          min: low,
          max: high,
          grid: { color: colors.line },
          border: { display: false },
          ticks: {
            font: { family: MONO, size: 11 },
            color: colors.muted,
            stepSize: 1,
            callback: (value) => minutes(Number(value)),
          },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: colors.surface,
          borderColor: colors.line,
          borderWidth: 1,
          titleColor: colors.fg,
          bodyColor: colors.fg,
          bodyFont: { family: MONO },
          callbacks: {
            title: (items) => (items.length ? `Lap ${items[0].parsed.x}` : ''),
            label: (item) => ` ${item.dataset.label}  ${formatLap(Math.round((item.parsed.y ?? 0) * 1000))}`,
          },
        },
      },
    }
    return {
      datasets,
      options,
      zones,
      labelColor: colors.muted,
      legend: ordered.map((row, index) => ({ row, style: styles[row.driver.id], best: best[index] })),
      key: theme,
    }
  }, [data, selected, theme])

  return (
    <section className="flex flex-col gap-4 rounded-[18px] border border-line bg-surface p-3.5 lg:rounded-[22px] lg:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="type-heading-m text-fg lg:type-heading-l">Race pace</h2>
          <p className="type-caption text-muted">
            Lap times, up to three drivers. Lap 1, in-laps and laps under the safety car or red flag are left out.
          </p>
        </div>
        <span className="hidden shrink-0 type-caption text-muted md:block">
          {selected.length} of {LIMIT} selected
        </span>
      </div>
      <DriverPicker drivers={drivers} favourites={favourites} selected={selected} limit={LIMIT} onChange={onSelect} />
      {chart ? (
        <>
          <div className="relative h-[240px] lg:h-[320px]">
            <Line
              key={chart.key}
              data={{ datasets: chart.datasets }}
              options={chart.options}
              plugins={[zonesPlugin(chart.zones, chart.labelColor)]}
            />
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1.5">
            {chart.legend.map(({ row, style, best }) => (
              <span key={row.driver.id} className="inline-flex items-center gap-2 type-caption text-muted">
                <span
                  className="h-[3px] w-3.5 rounded-sm"
                  style={{ background: swatch(style.color, style.dashed) }}
                />
                {row.driver.code} best
                <b className="type-mono-xs-bold text-fg">{best ? formatLap(best.ms) : '–'}</b>
                {best && `on lap ${best.lap}`}
              </span>
            ))}
          </div>
        </>
      ) : (
        <AnalyticsState loading={loading} error={error} onRetry={retry} height="h-[240px] lg:h-[320px]" />
      )}
    </section>
  )
}
