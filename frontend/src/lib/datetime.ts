const formats = new Map<string, Intl.DateTimeFormat>()

function format(timeZone: string, options: Intl.DateTimeFormatOptions) {
  const key = `${timeZone}|${JSON.stringify(options)}`
  let formatter = formats.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', { timeZone, ...options })
    formats.set(key, formatter)
  }
  return formatter
}

export function formatTime(iso: string, timeZone: string) {
  return format(timeZone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))
}

export function formatDate(iso: string, timeZone: string) {
  return format(timeZone, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))
}

export function formatWeekday(iso: string, timeZone: string) {
  return format(timeZone, { weekday: 'short' }).format(new Date(iso))
}

export function formatDayNumber(iso: string, timeZone: string) {
  return format(timeZone, { day: '2-digit' }).format(new Date(iso))
}

export function formatSessionDay(iso: string, timeZone: string, long = false) {
  return format(
    timeZone,
    long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' },
  )
    .format(new Date(iso))
    .replace(',', '')
    .replace('Sept', 'Sep')
}

export function dayKey(date: Date | string, timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(date),
  )
}

function parseDay(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

export function addDays(value: string, days: number) {
  const date = parseDay(value)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function weekdayIndex(value: string) {
  return (parseDay(value).getUTCDay() + 6) % 7
}

const monthLong = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' })
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })
const monthShort = { format: (date: Date) => monthFormat.format(date).replace('Sept', 'Sep') }
const dayMonthFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const dayMonthShort = { format: (date: Date) => dayMonthFormat.format(date).replace('Sept', 'Sep') }

export function formatDateRange(start: string, end: string) {
  const from = parseDay(start)
  const to = parseDay(end)
  const days = start === end ? `${from.getUTCDate()}` : `${from.getUTCDate()}–${to.getUTCDate()}`
  const sameMonth = from.getUTCMonth() === to.getUTCMonth()
  return {
    days,
    month: sameMonth ? monthLong.format(from) : `${monthShort.format(from)} – ${monthShort.format(to)}`,
  }
}

export function formatShortRange(start: string, end: string) {
  const from = parseDay(start)
  const to = parseDay(end)
  if (start === end) {
    return dayMonthShort.format(from)
  }
  if (from.getUTCMonth() === to.getUTCMonth()) {
    return `${from.getUTCDate()}–${dayMonthShort.format(to)}`
  }
  return `${dayMonthShort.format(from)} – ${dayMonthShort.format(to)}`
}

export type Month = { year: number; month: number }

export function monthOf(value: string): Month {
  const [year, month] = value.split('-').map(Number)
  return { year, month }
}

export function shiftMonth({ year, month }: Month, step: number): Month {
  const index = year * 12 + month - 1 + step
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

export function monthKey({ year, month }: Month) {
  return `${year}-${String(month).padStart(2, '0')}`
}

export function monthBounds({ year, month }: Month) {
  const first = `${monthKey({ year, month })}-01`
  const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
  return { first, last }
}

export function monthTitle({ year, month }: Month, currentYear: number) {
  const name = monthLong.format(new Date(Date.UTC(year, month - 1, 1)))
  return year === currentYear ? name : `${name} ${year}`
}

export function countdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const pad = (value: number) => String(value).padStart(2, '0')
  return {
    days: pad(Math.floor(total / 86400)),
    hours: pad(Math.floor((total % 86400) / 3600)),
    minutes: pad(Math.floor((total % 3600) / 60)),
    seconds: pad(total % 60),
  }
}

const longDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export function formatLongDate(value: string) {
  return longDate.format(parseDay(value))
}
