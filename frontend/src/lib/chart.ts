import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type Plugin,
} from 'chart.js'

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  Tooltip,
  Filler,
  BarController,
  BarElement,
  CategoryScale,
)

export const MONO = "'JetBrains Mono', ui-monospace, monospace"

export function chartColors() {
  const css = getComputedStyle(document.documentElement)
  const read = (name: string) => css.getPropertyValue(name).trim()
  return {
    fg: read('--text-primary'),
    muted: read('--text-muted'),
    line: read('--border-default'),
    surface: read('--bg-surface-2'),
  }
}

export type Zone = { from: number; to: number; color: string; label: string }

export function zonesPlugin(zones: Zone[], labelColor: string): Plugin<'line'> {
  return {
    id: 'zones',
    beforeDatasetsDraw(chart) {
      const { ctx, chartArea: area, scales } = chart
      let taken = -Infinity
      let row = 0
      ctx.save()
      ctx.font = '11px Onest, sans-serif'
      ctx.textBaseline = 'top'
      for (const zone of zones) {
        const left = scales.x.getPixelForValue(zone.from)
        const right = scales.x.getPixelForValue(zone.to)
        ctx.fillStyle = zone.color
        ctx.fillRect(left, area.top, Math.max(2, right - left), area.bottom - area.top)
        row = left + 4 < taken ? row + 1 : 0
        ctx.fillStyle = labelColor
        ctx.fillText(zone.label, left + 4, area.top + 4 + row * 14)
        taken = Math.max(taken, left + 8 + ctx.measureText(zone.label).width)
      }
      ctx.restore()
    },
  }
}

export function swatch(color: string, dashed: boolean) {
  return dashed ? `repeating-linear-gradient(90deg, ${color} 0 4px, transparent 4px 6px)` : color
}
