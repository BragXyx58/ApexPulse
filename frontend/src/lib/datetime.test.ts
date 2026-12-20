import { describe, expect, it } from 'vitest'
import {
  addDays,
  countdown,
  dayKey,
  formatDateRange,
  formatShortRange,
  formatTime,
  monthBounds,
  monthTitle,
  shiftMonth,
  weekdayIndex,
} from './datetime'

describe('Dates', () => {
  it('formats session times in the given time zone', () => {
    expect(formatTime('2026-03-29T00:30:00Z', 'Europe/Prague')).toBe('01:30')
    expect(formatTime('2026-03-29T01:30:00Z', 'Europe/Prague')).toBe('03:30')
    expect(formatTime('2026-03-15T07:00:00Z', 'America/New_York')).toBe('03:00')
  })

  it('takes the calendar day where the user is', () => {
    expect(dayKey('2026-03-14T23:30:00Z', 'UTC')).toBe('2026-03-14')
    expect(dayKey('2026-03-14T23:30:00Z', 'Asia/Tokyo')).toBe('2026-03-15')
    expect(dayKey('2026-03-14T23:30:00Z', 'America/Los_Angeles')).toBe('2026-03-14')
  })

  it('crosses month and year edges', () => {
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 })
    expect(monthBounds({ year: 2026, month: 2 })).toEqual({ first: '2026-02-01', last: '2026-02-28' })
    expect(weekdayIndex('2026-03-16')).toBe(0)
    expect(weekdayIndex('2026-03-15')).toBe(6)
  })

  it('writes the year only when it is not the current one', () => {
    expect(monthTitle({ year: 2026, month: 3 }, 2026)).toBe('March')
    expect(monthTitle({ year: 2027, month: 1 }, 2026)).toBe('January 2027')
  })

  it('shortens date ranges of a race weekend', () => {
    expect(formatDateRange('2026-03-13', '2026-03-15')).toEqual({ days: '13–15', month: 'March' })
    expect(formatDateRange('2026-08-30', '2026-09-01')).toEqual({ days: '30–1', month: 'Aug – Sep' })
    expect(formatShortRange('2026-03-13', '2026-03-15')).toBe('13–15 Mar')
    expect(formatShortRange('2026-03-15', '2026-03-15')).toBe('15 Mar')
    expect(formatShortRange('2026-09-30', '2026-10-02')).toBe('30 Sep – 2 Oct')
  })

  it('counts down to the next session', () => {
    expect(countdown(((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000)).toEqual({
      days: '02',
      hours: '03',
      minutes: '04',
      seconds: '05',
    })
    expect(countdown(-5000)).toEqual({ days: '00', hours: '00', minutes: '00', seconds: '00' })
  })
})
