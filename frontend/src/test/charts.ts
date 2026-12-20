import type { ChartData, ChartOptions } from 'chart.js'
import { createElement } from 'react'

export type DrawnChart = { type?: string; data: ChartData; options?: ChartOptions }

export const drawn: DrawnChart[] = []

function Stub(props: DrawnChart) {
  drawn.push(props)
  return createElement('canvas', { role: 'img', 'aria-label': props.type ?? 'line' })
}

export const Chart = Stub
export const Line = Stub

export function lastChart() {
  const chart = drawn.at(-1)
  if (!chart) {
    throw new Error('No chart was drawn')
  }
  return chart
}
