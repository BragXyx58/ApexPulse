import type { CalendarEvent, EventSession } from '../types/api'

const shortNames: Record<string, string> = {
  FP1: 'FP1',
  FP2: 'FP2',
  FP3: 'FP3',
  SPRINT_QUALI: 'SQ',
  SPRINT: 'Sprint',
}

const classes = ['Hypercar', 'LMGT3', 'LMP2']

function withClass(label: string, name: string) {
  const found = classes.find((item) => name.includes(item))
  return found ? `${label} ${found}` : label
}

export function shortSessionName(session: EventSession) {
  const { type, name } = session
  if (type === 'QUALIFYING') {
    const part = name.match(/^Qualifying (\d)$/)
    if (part) {
      return `Q${part[1]}`
    }
    const pole = name.match(/(Hyperpole|Superpole)/)
    return withClass(pole ? pole[1] : 'Quali', name)
  }
  if (type === 'RACE') {
    const part = name.match(/^Race (\d)$/)
    return part ? `Race ${part[1]}` : 'Race'
  }
  if (type === 'OTHER') {
    if (/warm ?up/i.test(name)) {
      return 'Warm-up'
    }
    if (/practice/i.test(name)) {
      return 'Practice'
    }
    return name
  }
  return shortNames[type] ?? name
}

export function shortEventName(name: string) {
  return name.replace(/Grand Prix$/, 'GP')
}

export function mainSession(event: CalendarEvent) {
  const timed = event.sessions.filter((session) => session.start_time)
  return timed.findLast((session) => session.type === 'RACE') ?? timed.at(-1) ?? event.sessions.at(-1)
}

export type UpcomingSession = { event: CalendarEvent; session: EventSession & { start_time: string } }

export function upcomingSessions(events: CalendarEvent[], now: number): UpcomingSession[] {
  return events
    .filter((event) => !event.is_cancelled)
    .flatMap((event) =>
      event.sessions
        .filter((session): session is EventSession & { start_time: string } =>
          Boolean(session.start_time && Date.parse(session.start_time) > now),
        )
        .map((session) => ({ event, session })),
    )
    .sort((a, b) => Date.parse(a.session.start_time) - Date.parse(b.session.start_time))
}
