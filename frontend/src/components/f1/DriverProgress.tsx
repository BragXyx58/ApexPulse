import type { ChartData, ChartOptions } from 'chart.js'
import { useMemo, useState } from 'react'
import { Chart } from 'react-chartjs-2'
import { useApi } from '../../hooks/useApi'
import { chartColors, MONO } from '../../lib/chart'
import { cx } from '../../lib/cx'
import { formatPoints, ordinal } from '../../lib/f1'
import { useTheme } from '../../theme/useTheme'
import type { DriverStats } from '../../types/api'
import Icon from '../ui/Icon'

type Props = { id: string; season: number; color: string }

const card = 'flex flex-col gap-4 rounded-[22px] border border-line bg-surface p-3.5 lg:p-[22px]'
const SEASONS = 6

function ProgressChart({ progress, color }: { progress: DriverStats['progress']; color: string }) {
  const { theme } = useTheme()

  const chart = useMemo(() => {
    const palette = chartColors()
    const ticks = { font: { family: MONO, size: 11 }, color: palette.muted }
    const data: ChartData<'bar' | 'line', number[], string> = {
      labels: progress.map((row) => String(row.round)),
      datasets: [
        {
          type: 'line',
          label: 'Total',
          data: progress.map((row) => row.total),
          borderColor: color,
          backgroundColor: color,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 4,
          yAxisID: 'total',
          order: 0,
        },
        {
          type: 'bar',
          label: 'Round',
          data: progress.map((row) => row.points),
          backgroundColor: palette.line,
          borderRadius: 3,
          barPercentage: 0.6,
          yAxisID: 'round',
          order: 1,
        },
      ],
    }
    const options: ChartOptions<'bar' | 'line'> = {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 250 },
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { ...ticks, maxRotation: 0 } },
        total: {
          position: 'left',
          beginAtZero: true,
          grid: { color: palette.line },
          border: { display: false },
          ticks,
        },
        round: {
          position: 'right',
          beginAtZero: true,
          suggestedMax: 60,
          grid: { display: false },
          border: { display: false },
          ticks,
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: palette.surface,
          borderColor: palette.line,
          borderWidth: 1,
          titleColor: palette.fg,
          bodyColor: palette.fg,
          bodyFont: { family: MONO },
          callbacks: {
            title: (items) => (items.length ? progress[items[0].dataIndex].event.name : ''),
            label: (item) => {
              const row = progress[item.dataIndex]
              return item.dataset.type === 'line'
                ? ` ${formatPoints(row.total)} pts, ${ordinal(row.position)}`
                : ` +${formatPoints(row.points)} this round`
            },
          },
        },
      },
    }
    return { data, options, key: theme }
  }, [progress, color, theme])

  return (
    <div className="relative h-[220px] lg:h-auto lg:min-h-[260px] lg:flex-1">
      <div className="absolute inset-0">
        <Chart key={chart.key} type="bar" data={chart.data} options={chart.options} />
      </div>
    </div>
  )
}

export default function DriverProgress({ id, season, color }: Props) {
  const { data, error } = useApi<DriverStats>(`/f1/drivers/${id}/stats/`, { season: String(season) })
  const [all, setAll] = useState(false)

  if (!data) {
    return (
      <section className={card}>
        <p className="py-6 text-center type-body-s text-muted">{error ? error.detail : 'Loading the season…'}</p>
      </section>
    )
  }

  const { progress, career } = data
  const seasons = all ? career.by_season : career.by_season.slice(0, SEASONS)

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr] lg:items-stretch">
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-1.5">
          <h2 className="type-heading-l text-fg">Points by round</h2>
          <div className="flex gap-4 type-caption text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[3px] w-3.5 rounded-sm" style={{ backgroundColor: color }} />
              Total
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] bg-line" />
              Scored in the round
            </span>
          </div>
        </div>
        {progress.length ? (
          <ProgressChart progress={progress} color={color} />
        ) : (
          <p className="py-10 text-center type-body-s text-muted">No points this season yet.</p>
        )}
      </section>

      <section className={card}>
        <div className="flex items-baseline justify-between gap-3 px-1.5">
          <h2 className="type-heading-l text-fg">Career</h2>
          <span className="type-caption text-muted">
            {career.seasons} {career.seasons === 1 ? 'season' : 'seasons'}, {career.wins} wins
            {career.titles > 0 && `, ${career.titles} ${career.titles === 1 ? 'title' : 'titles'}`}
          </span>
        </div>
        {career.by_season.length > 0 && (
          <table className="w-full border-separate border-spacing-0">
            <thead>
              <tr className="text-left type-caption-s text-muted">
                <th className="pb-2.5 pl-1.5 font-normal">Season</th>
                <th className="pb-2.5 font-normal">Team</th>
                <th className="w-12 pb-2.5 text-right font-normal">Pos</th>
                <th className="w-14 pb-2.5 text-right font-normal">Pts</th>
                <th className="w-12 pr-1.5 pb-2.5 text-right font-normal">Wins</th>
              </tr>
            </thead>
            <tbody>
              {seasons.map((row) => {
                const cell = 'border-t border-line py-2.5'
                const champion = row.position === 1
                return (
                  <tr key={row.season}>
                    <td className={cx(cell, 'pl-1.5 type-mono-s text-fg')}>{row.season}</td>
                    <td className={cx(cell, 'type-body-s text-muted')}>{row.team}</td>
                    <td className={cx(cell, 'text-right type-mono-s-bold', champion ? 'text-accent-text' : 'text-fg')}>
                      <span className="inline-flex items-center gap-1">
                        {champion && <Icon name="trophy" size={14} />}
                        {row.position ? `P${row.position}` : '–'}
                      </span>
                    </td>
                    <td className={cx(cell, 'text-right type-mono-s text-fg')}>{formatPoints(row.points)}</td>
                    <td className={cx(cell, 'pr-1.5 text-right type-mono-s text-fg')}>{row.wins}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        {career.by_season.length > SEASONS && (
          <button
            type="button"
            onClick={() => setAll(!all)}
            className="self-start px-1.5 type-caption-semibold text-accent-text transition hover:opacity-80"
          >
            {all ? 'Show fewer seasons' : `Show all ${career.by_season.length} seasons`}
          </button>
        )}
        {!career.by_season.length && (
          <p className="py-6 text-center type-body-s text-muted">Career history is not loaded for this driver.</p>
        )}
      </section>
    </div>
  )
}
