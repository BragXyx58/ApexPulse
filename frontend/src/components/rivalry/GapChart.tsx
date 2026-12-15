import type { ChartData, ChartOptions } from 'chart.js'
import { useMemo } from 'react'
import { Chart } from 'react-chartjs-2'
import { chartColors, MONO } from '../../lib/chart'
import { formatPoints } from '../../lib/f1'
import { useTheme } from '../../theme/useTheme'
import type { Rivalry } from '../../types/api'

type Props = { rounds: Rivalry['by_round']; colors: [string, string]; names: [string, string] }

export default function GapChart({ rounds, colors, names }: Props) {
  const { theme } = useTheme()

  const chart = useMemo(() => {
    const palette = chartColors()
    const limit = Math.max(10, ...rounds.map((row) => Math.abs(row.gap)), ...rounds.map((row) => Math.abs(row.total)))
    const edge = Math.ceil(limit / 10) * 10
    const data: ChartData<'bar' | 'line', number[], string> = {
      labels: rounds.map((row) => String(row.round)),
      datasets: [
        {
          type: 'line',
          label: 'Running total',
          data: rounds.map((row) => row.total),
          borderColor: palette.fg,
          backgroundColor: palette.fg,
          borderWidth: 1.5,
          pointRadius: rounds.map((_, index) => (index === rounds.length - 1 ? 3.5 : 0)),
          tension: 0,
          order: 0,
        },
        {
          type: 'bar',
          label: 'Round',
          data: rounds.map((row) => row.gap),
          backgroundColor: rounds.map((row) => (row.gap >= 0 ? colors[0] : colors[1])),
          borderRadius: 3,
          barPercentage: 0.6,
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
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { font: { family: MONO, size: 11 }, color: palette.muted, autoSkip: true, maxRotation: 0 },
        },
        y: {
          min: -edge,
          max: edge,
          grid: { color: (context) => (context.tick.value === 0 ? palette.muted : palette.line) },
          border: { display: false },
          ticks: {
            font: { family: MONO, size: 11 },
            color: palette.muted,
            stepSize: edge,
            callback: (value) => (Number(value) > 0 ? `+${value}` : String(value)),
          },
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
            title: (items) => (items.length ? rounds[items[0].dataIndex].event.name : ''),
            label: (item) => {
              const row = rounds[item.dataIndex]
              if (item.dataset.type === 'line') {
                return ` Total ${row.total > 0 ? '+' : ''}${formatPoints(row.total)}`
              }
              return ` ${names[0]} ${formatPoints(row.a)}, ${names[1]} ${formatPoints(row.b)}`
            },
          },
        },
      },
    }
    return { data, options, key: theme }
  }, [rounds, colors, names, theme])

  return (
    <div className="relative h-[220px] lg:h-[260px]">
      <Chart key={chart.key} type="bar" data={chart.data} options={chart.options} />
    </div>
  )
}
