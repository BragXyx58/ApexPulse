import type { Series } from '../types/api'

export const FREE_SERIES_LIMIT = 3

const order = ['f1', 'motogp', 'wec', 'wsbk', 'dtm', 'imsa', 'indycar', 'gtwc']

const shortNames: Record<string, string> = {
  f1: 'F1',
  motogp: 'MotoGP',
  wec: 'WEC',
  wsbk: 'WSBK',
  dtm: 'DTM',
  imsa: 'IMSA',
  indycar: 'IndyCar',
  gtwc: 'GTWC',
}

export function shortName(series: Series) {
  return shortNames[series.code] ?? series.name
}

export function sortSeries(list: Series[]) {
  const rank = (code: string) => {
    const index = order.indexOf(code)
    return index === -1 ? order.length : index
  }
  return [...list].sort((a, b) => rank(a.code) - rank(b.code))
}
