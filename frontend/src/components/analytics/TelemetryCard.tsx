import type { ChartOptions } from 'chart.js'
import { useMemo, useState } from 'react'
import { Line } from 'react-chartjs-2'
import { useAnalytics } from '../../hooks/useAnalytics'
import { chartColors, MONO, swatch } from '../../lib/chart'
import { formatLap, lineStyles } from '../../lib/f1'
import { useTheme } from '../../theme/useTheme'
import type { DriverLine, TelemetryData } from '../../types/api'
import Icon from '../ui/Icon'
import AnalyticsState from './AnalyticsState'

type Props = { sessionId: number; drivers: DriverLine[]; laps: number }

type Trace = TelemetryData['drivers'][number] & { lap: number }

function useTrace(sessionId: number, driver: string | undefined, lap: string) {
  return useAnalytics<TelemetryData>(driver ? `/f1/sessions/${sessionId}/telemetry/` : null, {
    drivers: driver,
    lap: lap === 'fastest' ? null : lap,
  })
}

export default function TelemetryCard({ sessionId, drivers, laps }: Props) {
  const { theme } = useTheme()
  const [lap, setLap] = useState('fastest')
  const [first, second] = drivers
  const a = useTrace(sessionId, first?.driver.id, lap)
  const b = useTrace(sessionId, second?.driver.id, lap)
  const loading = a.loading || b.loading
  const error = a.error ?? b.error

  const charts = useMemo(() => {
    const traces: Trace[] = [a.data, b.data].flatMap((data) =>
      data?.drivers[0] ? [{ ...data.drivers[0], lap: data.lap }] : [],
    )
    if (!traces.length || traces.every((trace) => !trace.points.length)) {
      return null
    }
    const colors = chartColors()
    const styles = lineStyles(traces)
    const end = Math.max(...traces.flatMap((trace) => trace.points.map((point) => point.t)))
    const font = { family: MONO, size: 11 }
    const line = (trace: Trace, index: number) => ({
      label: trace.driver.code,
      borderColor: styles[trace.driver.id].color,
      backgroundColor: styles[trace.driver.id].color,
      borderDash: index ? [5, 3] : [],
      borderWidth: 1.8,
      pointRadius: 0,
    })
    type Axis = { min?: number; max?: number; suggestedMin?: number; suggestedMax?: number; stepSize?: number }
    const options = ({ stepSize, ...range }: Axis, labels: boolean, xTicks: boolean): ChartOptions<'line'> => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'nearest', axis: 'x', intersect: false },
      scales: {
        x: {
          type: 'linear',
          min: 0,
          max: Math.ceil(end),
          grid: { display: false },
          border: { display: false },
          ticks: { display: xTicks, font, color: colors.muted, callback: (value) => `${value} s` },
        },
        y: {
          ...range,
          grid: { color: colors.line, display: labels },
          border: { display: false },
          ticks: { display: labels, font, color: colors.muted, stepSize },
          afterFit: (scale) => {
            scale.width = 44
          },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: labels,
          backgroundColor: colors.surface,
          borderColor: colors.line,
          borderWidth: 1,
          titleColor: colors.fg,
          bodyColor: colors.fg,
          bodyFont: { family: MONO },
          callbacks: {
            title: (items) => (items.length ? `${(items[0].parsed.x ?? 0).toFixed(1)} s into the lap` : ''),
          },
        },
      },
    })

    return {
      key: theme,
      traces,
      styles,
      speed: {
        options: options({ suggestedMin: 60, suggestedMax: 340 }, true, false),
        datasets: traces.map((trace, i) => ({
          ...line(trace, i),
          data: trace.points.map((p) => ({ x: p.t, y: p.speed })),
        })),
      },
      throttle: {
        options: options({ min: 0, max: 100, stepSize: 100 }, true, false),
        datasets: traces.map((trace, i) => ({
          ...line(trace, i),
          borderWidth: 1.5,
          data: trace.points.map((p) => ({ x: p.t, y: p.throttle })),
        })),
      },
      brake: {
        options: options({ min: 0, max: traces.length * 1.4 }, false, true),
        datasets: traces.map((trace, i) => {
          const floor = (traces.length - 1 - i) * 1.4
          return {
            ...line(trace, 0),
            borderWidth: 0,
            stepped: true as const,
            fill: { value: floor },
            backgroundColor: `${styles[trace.driver.id].color}cc`,
            data: trace.points.map((p) => ({ x: p.t, y: floor + (p.brake ? 1 : 0) })),
          }
        }),
      },
    }
  }, [a.data, b.data, theme])

  const codes = drivers.slice(0, 2).map((row) => row.driver.code)

  return (
    <section className="flex flex-col gap-3 rounded-[18px] border border-line bg-surface p-3.5 lg:rounded-[22px] lg:p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="type-heading-m text-fg lg:type-heading-l">Lap telemetry</h2>
          <p className="type-caption text-muted">
            Speed, throttle and brake along the lap for the first two selected drivers, {codes.join(' and ')}
          </p>
        </div>
        <label className="flex items-center gap-3">
          <span className="type-body-s text-muted">Lap</span>
          <span className="relative">
            <select
              value={lap}
              onChange={(event) => setLap(event.target.value)}
              className="h-11 appearance-none rounded-xl bg-surface-2 pr-10 pl-4 type-body-s-medium text-fg"
            >
              <option value="fastest">Fastest lap of each</option>
              {Array.from({ length: laps }, (_, index) => (
                <option key={index} value={String(index + 1)}>
                  Lap {index + 1}
                </option>
              ))}
            </select>
            <Icon
              name="chevron-down"
              size={16}
              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
            />
          </span>
        </label>
      </div>
      {charts ? (
        <>
          <span className="type-caption-semibold text-muted">Speed, km/h</span>
          <div className="relative h-[200px] lg:h-[240px]">
            <Line key={charts.key} data={{ datasets: charts.speed.datasets }} options={charts.speed.options} />
          </div>
          <span className="type-caption-semibold text-muted">Throttle, %</span>
          <div className="relative h-[90px]">
            <Line key={charts.key} data={{ datasets: charts.throttle.datasets }} options={charts.throttle.options} />
          </div>
          <span className="type-caption-semibold text-muted">Brake</span>
          <div className="relative h-[70px]">
            <Line key={charts.key} data={{ datasets: charts.brake.datasets }} options={charts.brake.options} />
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1.5">
            {charts.traces.map((trace, index) => (
              <span key={trace.driver.id} className="inline-flex items-center gap-2 type-caption text-muted">
                <span
                  className="h-[3px] w-3.5 rounded-sm"
                  style={{
                    background: swatch(charts.styles[trace.driver.id].color, index > 0),
                  }}
                />
                {trace.driver.code} lap {trace.lap}
                <b className="type-mono-xs-bold text-fg">{formatLap(trace.lap_time_ms)}</b>
                {!trace.points.length && 'no car data'}
              </span>
            ))}
          </div>
        </>
      ) : (
        <AnalyticsState
          loading={loading}
          error={error ?? (loading ? null : { code: 'empty', detail: 'No car data for this lap.' })}
          onRetry={() => {
            a.retry()
            b.retry()
          }}
          height="h-[320px]"
        />
      )}
    </section>
  )
}
