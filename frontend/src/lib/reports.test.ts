import { describe, expect, it } from 'vitest'
import { freeUser, premiumUser } from '../test/data'
import {
  defaultReportStyle,
  loadReportStyle,
  mixColor,
  reportFileName,
  reportSize,
  saveReportStyle,
  styledReportUrl,
  type ReportStyle,
} from './reports'

const plain: ReportStyle = {
  theme: 'light',
  accent: null,
  color: null,
  drivers: [],
  teams: [],
  analytics: true,
  date: true,
}

describe('Report style', () => {
  it('adds only what differs from the default PDF to the address', () => {
    expect(styledReportUrl('/reports/24/pdf/', plain)).toBe('/reports/24/pdf/')
    expect(
      styledReportUrl('/reports/24/pdf/', {
        ...plain,
        theme: 'dark',
        accent: 'ferrari',
        drivers: ['leclerc', 'hamilton'],
        date: false,
      }),
    ).toBe('/reports/24/pdf/?theme=dark&accent=ferrari&drivers=leclerc%2Chamilton&date=0')
  })

  it('starts from the site theme, the team theme and the favourites', () => {
    expect(
      defaultReportStyle('dark', premiumUser, { series: [], drivers: ['leclerc'], constructors: ['ferrari'] }),
    ).toEqual({
      theme: 'dark',
      accent: 'ferrari',
      color: '#e8002d',
      drivers: ['leclerc'],
      teams: ['ferrari'],
      analytics: true,
      date: true,
    })
    expect(defaultReportStyle('light', freeUser, null)).toEqual(plain)
  })

  it('keeps the style per account and ignores a broken one', () => {
    saveReportStyle(2, { ...plain, theme: 'dark' })

    expect(loadReportStyle(2)).toEqual({ ...plain, theme: 'dark' })
    expect(loadReportStyle(1)).toBeNull()

    localStorage.setItem('apexpulse-report-style-1', '{"theme":"blue"}')
    expect(loadReportStyle(1)).toBeNull()

    localStorage.setItem('apexpulse-report-style-1', '{"theme":"light","color":"red","drivers":["leclerc",4]}')
    expect(loadReportStyle(1)).toEqual({ ...plain, drivers: ['leclerc'] })

    localStorage.setItem('apexpulse-report-style-1', 'not json')
    expect(loadReportStyle(1)).toBeNull()
  })

  it('names and sizes the file', () => {
    const event = { id: 24, name: 'São Paulo Grand Prix', season: 2026, round: 7, start_date: '', end_date: '' }
    expect(reportFileName(event)).toBe('apexpulse-2026-r07-s-o-paulo-grand-prix.pdf')
    expect(reportSize(300)).toBe('1 KB')
    expect(reportSize(412_000)).toBe('402 KB')
    expect(reportSize(3_500_000)).toBe('3.3 MB')
    expect(mixColor('#ff0000', '#000000', 0.5)).toBe('#800000')
  })
})
