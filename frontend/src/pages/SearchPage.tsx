import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { pageWidth } from '../components/layout/page'
import Icon from '../components/ui/Icon'
import { usePageTitle } from '../hooks/usePageTitle'
import { useSeries } from '../hooks/useSeries'
import { cx } from '../lib/cx'
import { formatShortRange } from '../lib/datetime'
import { fullName } from '../lib/f1'
import { shortName } from '../lib/series'
import type { SearchResponse } from '../types/api'

const MIN_LENGTH = 2
const DELAY = 250

type State = { query: string; data: SearchResponse | null; failed: boolean }

type Person = { key: string; to: string; title: string; detail: string; color?: string }

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const { series } = useSeries()
  const [text, setText] = useState(() => params.get('q') ?? '')
  const [state, setState] = useState<State | null>(null)
  const query = text.trim()
  const byCode = Object.fromEntries(series.map((item) => [item.code, item]))
  usePageTitle('Search')

  useEffect(() => {
    if (query.length < MIN_LENGTH) {
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      api
        .get<SearchResponse>('/search/', { params: { q: query }, signal: controller.signal })
        .then(({ data }) => setState({ query, data, failed: false }))
        .catch(() => !controller.signal.aborted && setState({ query, data: null, failed: true }))
    }, DELAY)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  const current = state?.query === query ? state : null
  const found = current?.data
  const people: Person[] = [
    ...(found?.drivers ?? []).map((driver) => ({
      key: `driver-${driver.id}`,
      to: `/drivers/${driver.id}`,
      title: fullName(driver),
      detail: ['Driver', driver.code, driver.number && `#${driver.number}`].filter(Boolean).join(', '),
    })),
    ...(found?.constructors ?? []).map((team) => ({
      key: `team-${team.id}`,
      to: `/teams/${team.id}`,
      title: team.name,
      detail: 'Team',
      color: team.color,
    })),
  ]

  let content
  if (query.length < MIN_LENGTH) {
    content = <p className="py-6 text-center type-body-s text-muted">Type at least 2 characters.</p>
  } else if (!current) {
    content = <p className="py-6 text-center type-body-s text-muted">Searching…</p>
  } else if (current.failed || !found) {
    content = <p className="py-6 text-center type-body-s text-muted">Search is not available right now.</p>
  } else if (!found.events.length && !people.length) {
    content = <p className="py-6 text-center type-body-s text-muted">Nothing found for “{query}”.</p>
  } else {
    content = (
      <ul>
        {people.map((item) => (
          <li key={item.key} className="border-t border-line first:border-t-0">
            <Link
              to={item.to}
              className="flex items-center gap-3 py-3 transition hover:bg-surface-2/60 lg:gap-5 lg:px-[22px] lg:py-4"
            >
              <span className="w-[88px] shrink-0 type-caption-s text-muted lg:w-28">F1</span>
              <span
                className="h-8 w-[3px] shrink-0 rounded-sm lg:h-9 lg:w-1"
                style={{ backgroundColor: item.color ?? 'var(--color-series-f1)' }}
              />
              <div className="flex min-w-0 flex-col">
                <span className="truncate type-body-s-semibold text-fg lg:type-body-bold">{item.title}</span>
                <span className="truncate type-caption-s text-muted lg:type-caption">{item.detail}</span>
              </div>
            </Link>
          </li>
        ))}
        {found.events.map((result) => {
          const item = byCode[result.series]
          const place = [result.circuit?.name, result.circuit?.country].filter(Boolean).join(', ')
          return (
            <li key={result.id} className="border-t border-line first:border-t-0">
              <Link
                to={`/events/${result.id}`}
                className="flex items-center gap-3 py-3 transition hover:bg-surface-2/60 lg:gap-5 lg:px-[22px] lg:py-4"
              >
                <div className="flex w-[88px] shrink-0 flex-col lg:w-28">
                  <span className="type-mono-s-bold text-fg">
                    {formatShortRange(result.start_date, result.end_date)}
                  </span>
                  <span className="type-caption-s text-muted">{result.season}</span>
                </div>
                <span
                  className="h-8 w-[3px] shrink-0 rounded-sm lg:h-9 lg:w-1"
                  style={{ backgroundColor: item?.color ?? 'var(--color-muted)' }}
                />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate type-body-s-semibold text-fg lg:type-body-bold">{result.name}</span>
                  <span className="truncate type-caption-s text-muted lg:type-caption">
                    {item ? shortName(item) : result.series.toUpperCase()}
                    {place && `, ${place}`}
                  </span>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <div className={cx(pageWidth, 'flex flex-col gap-5 pt-5 pb-16 lg:pt-7')}>
      <h1 className="type-display-title text-fg">Search</h1>
      <label className="relative block">
        <span className="sr-only">Search events</span>
        <Icon
          name="search"
          size={18}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
        />
        <input
          type="search"
          autoFocus
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            const value = event.target.value.trim()
            setParams(value ? { q: value } : {}, { replace: true })
          }}
          placeholder="Event, circuit, country, driver or team"
          className="h-12 w-full rounded-xl border border-line bg-surface pr-3.5 pl-10 type-body text-fg placeholder:text-[#8a909b] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent"
        />
      </label>
      <div className="rounded-[18px] border border-line bg-surface px-3.5 lg:rounded-[22px] lg:px-0">{content}</div>
    </div>
  )
}
