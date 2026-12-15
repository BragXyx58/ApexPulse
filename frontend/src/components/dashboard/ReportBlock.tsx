import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { formatLongDate } from '../../lib/datetime'
import { placeName } from '../../lib/f1'
import { loadReportStyle, REPORT_ACCENT } from '../../lib/reports'
import { useTheme } from '../../theme/useTheme'
import type { DashboardData } from '../../types/api'
import ReportPreview from '../reports/ReportPreview'
import ReportSheet from '../reports/ReportSheet'
import Button, { ButtonLink } from '../ui/Button'
import Icon from '../ui/Icon'
import { block } from './block'

type Props = { data: DashboardData['LATEST_REPORT'] }

const button =
  'flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-on-accent transition hover:brightness-105'

export default function ReportBlock({ data }: Props) {
  const { user } = useAuth()
  const { theme } = useTheme()
  const [open, setOpen] = useState(false)

  if (!data) {
    return (
      <section className={block}>
        <p className="type-body-s text-muted">Race reports appear after the first race of the season.</p>
      </section>
    )
  }

  const { event, pdf_url: pdf } = data

  if (!pdf) {
    return (
      <section className="flex items-center gap-3.5 rounded-[18px] border border-line bg-surface p-4 lg:rounded-[22px] lg:p-5">
        <span className="flex h-[54px] w-11 shrink-0 items-center justify-center rounded-lg bg-tint type-label text-accent-text">
          PDF
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate type-body-s-semibold text-fg">{placeName(event.name)} GP report</span>
          <span className="type-caption text-muted">Race analytics, the PDF is on its way</span>
        </div>
        <Link to={`/analytics/${event.id}`} className={button} aria-label="Open race analytics">
          <Icon name="chevron-right" size={18} />
        </Link>
      </section>
    )
  }

  const saved = user ? loadReportStyle(user.id) : null

  return (
    <section className="flex h-full items-center gap-4 rounded-[18px] border border-line bg-surface p-4 lg:gap-5 lg:rounded-[22px] lg:p-5">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Choose the report style"
        className="w-[96px] shrink-0 transition hover:-translate-y-0.5 lg:w-[132px]"
      >
        <ReportPreview
          name={event.name}
          theme={saved?.theme ?? theme}
          accent={(saved ? saved.color : user?.theme?.color) ?? REPORT_ACCENT}
          marked={Boolean(saved?.drivers.length)}
          dated={saved?.date ?? true}
        />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="type-caption-semibold text-muted uppercase">Latest race report</span>
        <span className="type-body-semibold text-fg">{placeName(event.name)} GP report</span>
        <span className="type-caption text-muted">Ready since {formatLongDate(event.end_date)}</span>
        <div className="flex flex-wrap gap-2 pt-3">
          <Button variant="accent" icon="download" onClick={() => setOpen(true)}>
            Download
          </Button>
          <ButtonLink variant="secondary" to="/reports">
            All reports
          </ButtonLink>
        </div>
      </div>
      {open && <ReportSheet report={{ event, pdf_url: pdf }} onClose={() => setOpen(false)} />}
    </section>
  )
}
