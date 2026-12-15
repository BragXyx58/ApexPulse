import type { Rivalry, RivalrySide } from '../types/api'
import { teamName } from './f1'

const FALLBACK = '#9aa1ad'
const SECOND = '#f5c518'

export function sideColors(rivalry: Pick<Rivalry, 'a' | 'b'>): [string, string] {
  const a = rivalry.a.constructor?.color || FALLBACK
  const b = rivalry.b.constructor?.color || FALLBACK
  return [a, a.toLowerCase() === b.toLowerCase() ? SECOND : b]
}

export function sideName(side: RivalrySide) {
  if (side.driver) {
    return side.driver.last_name
  }
  return side.constructor ? teamName(side.constructor) : '–'
}

export function sideCode(side: RivalrySide) {
  if (side.driver) {
    return side.driver.code || side.driver.last_name.slice(0, 3).toUpperCase()
  }
  return side.constructor ? teamName(side.constructor) : '–'
}

export function roundsLabel(rounds: Rivalry['rounds']) {
  return rounds ? `Rounds ${rounds.from} to ${rounds.to}` : 'No rounds yet'
}
