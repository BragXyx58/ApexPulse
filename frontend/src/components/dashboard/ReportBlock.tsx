import { Link } from 'react-router-dom'
import { formatLongDate } from '../../lib/datetime'
import { placeName } from '../../lib/f1'
import type { DashboardData } from '../../types/api'
import Icon from '../ui/Icon'
import { block } from './block'

type Props = { data: DashboardData['LATEST_REPORT'] }

const button =
  'flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-on-accent transition hover:brightness-105'

export default function ReportBlock({ data }: Props) {
  if (!data) {
    return (
      <section className={block}>
        <p className="type-body-s text-muted">Race reports appear after the first race of the season.</p>
      </section>
    )
  }

  const { event, pdf_url: pdf } = data

  return (
    <section className="flex items-center gap-3.5 rounded-[18px] border border-line bg-surface p-4 lg:rounded-[22px] lg:p-5">
      <span className="flex h-[54px] w-11 shrink-0 items-center justify-center rounded-lg bg-tint type-label text-accent-text">
        PDF
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate type-body-s-semibold text-fg">{placeName(event.name)} GP report</span>
        <span className="type-caption text-muted">
          {pdf ? `Ready since ${formatLongDate(event.end_date)}` : 'Race analytics, the PDF is on its way'}
        </span>
      </div>
      {pdf ? (
        <a href={pdf} className={button} aria-label="Download the report">
          <Icon name="download" size={18} />
        </a>
      ) : (
        <Link to={`/analytics/${event.id}`} className={button} aria-label="Open race analytics">
          <Icon name="chevron-right" size={18} />
        </Link>
      )}
    </section>
  )
}
