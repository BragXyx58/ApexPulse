import type { ConstructorBrief, DriverBrief, EventSession, RaceControlMessage } from '../types/api'

const RESULTS_DELAY_MS = 3 * 60 * 60 * 1000

export function fullName(driver: DriverBrief) {
  return `${driver.first_name} ${driver.last_name}`
}

export function teamName(team: ConstructorBrief) {
  return team.name.replace(/ F1 Team$/, '')
}

export function placeName(eventName: string) {
  return eventName.replace(/ Grand Prix$/, '')
}

const outcomes: Record<string, string> = { R: 'NC', N: 'NC', D: 'DQ', W: 'WD', E: 'EX', F: 'DNQ' }

export function positionLabel(row: { position: number | null; position_text: string }) {
  return row.position ? String(row.position) : (outcomes[row.position_text] ?? row.position_text)
}

export function formatLap(ms: number | null) {
  if (!ms) {
    return '–'
  }
  const minutes = Math.floor(ms / 60000)
  const seconds = ((ms % 60000) / 1000).toFixed(3).padStart(6, '0')
  return `${minutes}:${seconds}`
}

type Finish = { position: number | null; laps: number | null; time: string; status: string }

export function raceGap(row: Finish, laps: number) {
  if (!row.position) {
    return row.status
  }
  const behind = row.laps !== null ? laps - row.laps : 0
  if (behind > 0) {
    return `+${behind} ${behind === 1 ? 'lap' : 'laps'}`
  }
  return row.time || row.status
}

export function formatPoints(points: number) {
  return Number.isInteger(points) ? String(points) : points.toFixed(1)
}

export function ordinal(value: number) {
  const tail = value % 100
  if (tail >= 11 && tail <= 13) {
    return `${value}th`
  }
  return `${value}${['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'}`
}

export function numberWord(value: number) {
  return ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][value] ?? String(value)
}

export function isRace(sessionType: string) {
  return sessionType === 'RACE' || sessionType === 'SPRINT'
}

const PENALTY = /TIME PENALTY|DRIVE THROUGH|STOP AND GO|DISQUALIFIED|GRID PENALTY/

export function isKeyMessage(message: RaceControlMessage) {
  const text = message.message
  if (message.category === 'SafetyCar') {
    return true
  }
  if (message.category === 'SessionStatus') {
    return !text.includes('ABORTED')
  }
  if (message.flag === 'RED' || message.flag === 'CHEQUERED' || text.startsWith('RED FLAG')) {
    return true
  }
  return text.startsWith('FIA STEWARDS') && PENALTY.test(text) && !text.includes('SERVED')
}

export function messageColor(message: RaceControlMessage) {
  const text = message.message
  if (message.flag === 'RED' || text.startsWith('RED FLAG') || text.includes('ABORTED')) {
    return '#e5484d'
  }
  if (message.category === 'SafetyCar') {
    return text.includes('ENDING') || text.includes('IN THIS LAP') ? '#30a46c' : '#f5c518'
  }
  if (message.category === 'SessionStatus' || message.flag === 'CHEQUERED') {
    return text.includes('ABORTED') ? '#e5484d' : '#30a46c'
  }
  return '#8b919c'
}

export function resultsReady(event: { is_cancelled: boolean; sessions: EventSession[] }, now: number) {
  const race = event.sessions.find((session) => session.type === 'RACE')
  return !event.is_cancelled && Boolean(race?.start_time && Date.parse(race.start_time) + RESULTS_DELAY_MS < now)
}

export const COMPOUNDS: Record<string, { label: string; color: string; text: string }> = {
  SOFT: { label: 'Soft', color: '#da291c', text: '#ffffff' },
  MEDIUM: { label: 'Medium', color: '#f5c518', text: '#1a1300' },
  HARD: { label: 'Hard', color: '#eceef2', text: '#111317' },
  INTERMEDIATE: { label: 'Intermediate', color: '#2fa84f', text: '#ffffff' },
  WET: { label: 'Wet', color: '#2f6fd6', text: '#ffffff' },
}

export function compound(name: string) {
  return COMPOUNDS[name] ?? { label: 'Unknown', color: '#5a616e', text: '#ffffff' }
}

export function lineStyles(lines: { driver: { id: string }; constructor: { color: string } | null }[]) {
  const seen = new Set<string>()
  return Object.fromEntries(
    lines.map(({ driver, constructor }) => {
      const color = constructor?.color || '#9aa1ad'
      const dashed = seen.has(color)
      seen.add(color)
      return [driver.id, { color, dashed }]
    }),
  )
}
