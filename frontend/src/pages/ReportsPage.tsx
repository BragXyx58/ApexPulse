import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import MembersOnly from '../components/f1/MembersOnly'
import PremiumLocked from '../components/f1/PremiumLocked'
import { pageWidth } from '../components/layout/page'
import Icon from '../components/ui/Icon'
import ReportSheet from '../components/reports/ReportSheet'
import { useApi } from '../hooks/useApi'
import { usePageTitle } from '../hooks/usePageTitle'
import { cx } from '../lib/cx'
import { formatLongDate } from '../lib/datetime'
import { placeName } from '../lib/f1'
import { PREMIUM_PRICE } from '../lib/plans'
import { reportSize } from '../lib/reports'
import type { RaceReport } from '../types/api'

const page = cx(pageWidth, 'flex flex-col gap-4 pt-5 pb-16 lg:gap-5 lg:pt-7')
const card = 'flex flex-col rounded-[18px] border border-line bg-surface lg:rounded-[22px]'
const button =
  'flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-on-accent transition hover:brightness-105 disabled:opacity-50'

function Heading() {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="type-display-title text-fg lg:type-display-h1">Race reports</h1>
      <p className="type-body-s text-muted lg:type-body">
        A PDF after every Formula 1 race: the classification, places gained from the grid and the championship after the
        round.
      </p>
    </div>
  )
}

export default function ReportsPage() {
  const { user } = useAuth()
  usePageTitle('Race reports')

  if (!user) {
    return <MembersOnly title="Race reports" />
  }
  if (!user.is_premium) {
    return (
      <div className={page}>
        <Heading />
        <PremiumLocked
          className="min-h-[420px]"
          title="Race reports are part of Premium"
          text={`Download a PDF report after every race weekend, ready to read offline or share. ${PREMIUM_PRICE} a month, cancel any time.`}
          back={{ to: '/results', label: 'Back to results' }}
          preview={
            <div className="flex flex-col gap-3">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="flex items-center gap-3.5 rounded-[18px] bg-surface-2 p-4">
                  <span className="h-[54px] w-11 rounded-lg bg-tint" />
                  <span className="h-3 flex-1 rounded-full bg-line" />
                  <span className="size-11 rounded-xl bg-accent" />
                </div>
              ))}
            </div>
          }
        />
      </div>
    )
  }
  return <ReportList />
}

function ReportList() {
  const { data, error, loading } = useApi<RaceReport[]>('/reports/')
  const [open, setOpen] = useState<RaceReport | null>(null)
  const seasons = [...new Set((data ?? []).map((report) => report.event.season))]

  return (
    <div className={page}>
      <Heading />
      {loading && <p className="type-body-s text-muted">Loading…</p>}
      {error && <p className="type-body-s text-muted">{error.detail}</p>}
      {data && !data.length && (
        <section className={cx(card, 'items-start gap-3 p-5 lg:p-6')}>
          <p className="type-body-s text-muted">
            Reports appear a few hours after each race, once the results and standings are in.
          </p>
          <Link to="/results" className="type-body-s-semibold text-accent-text">
            See the latest results
          </Link>
        </section>
      )}
      {seasons.map((season) => (
        <section key={season} className="flex flex-col gap-2.5">
          <h2 className="type-display-s text-fg">{season} season</h2>
          <ul className={cx(card, 'divide-y divide-line')}>
            {data
              ?.filter((report) => report.event.season === season)
              .map((report) => (
                <li key={report.event.id} className="flex items-center gap-3.5 p-4 lg:px-5">
                  <span className="flex h-[54px] w-11 shrink-0 items-center justify-center rounded-lg bg-tint type-label text-accent-text">
                    PDF
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Link
                      to={`/results/${report.event.id}`}
                      className="truncate type-body-s-semibold text-fg hover:text-accent-text"
                    >
                      {placeName(report.event.name)} GP report
                    </Link>
                    <span className="type-caption text-muted">
                      Round {report.event.round} · {formatLongDate(report.event.end_date)} · {reportSize(report.size)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={button}
                    aria-label={`Download the ${placeName(report.event.name)} report`}
                    onClick={() => setOpen(report)}
                  >
                    <Icon name="download" size={18} />
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}
      {open && <ReportSheet report={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
