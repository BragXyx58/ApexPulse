import { useReportDownload } from '../../hooks/useReportDownload'
import { useReportStyle } from '../../hooks/useReportStyle'
import { placeName } from '../../lib/f1'
import { REPORT_ACCENT } from '../../lib/reports'
import type { EventBrief } from '../../types/api'
import Button from '../ui/Button'
import Sheet from '../ui/Sheet'
import ReportPreview from './ReportPreview'
import ReportStylePanel from './ReportStylePanel'

type Props = {
  report: { event: EventBrief; pdf_url: string }
  onClose: () => void
}

export default function ReportSheet({ report, onClose }: Props) {
  const { style, update, ready, accents, favouriteDrivers, favouriteTeams } = useReportStyle()
  const { download, pending, error } = useReportDownload()
  const name = placeName(report.event.name)

  const save = async () => {
    if (style && (await download(report.pdf_url, report.event, style))) {
      onClose()
    }
  }

  return (
    <Sheet
      title={`${name} GP report`}
      description="Pick the look of the PDF. Your choice stays for the next reports."
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-end lg:gap-4">
          {error && (
            <p role="alert" className="type-caption text-accent-text lg:mr-auto">
              {error}
            </p>
          )}
          <Button
            variant="accent"
            size="l"
            icon="download"
            disabled={!style || !ready || pending !== null}
            onClick={() => void save()}
          >
            {pending === null ? 'Download PDF' : 'Preparing PDF…'}
          </Button>
        </div>
      }
    >
      {style && (
        <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
          <ReportPreview
            name={report.event.name}
            theme={style.theme}
            accent={style.color ?? REPORT_ACCENT}
            marked={style.drivers.length > 0}
            dated={style.date}
            className="mx-auto w-[160px] lg:w-full"
          />
          <ReportStylePanel
            style={style}
            onChange={update}
            accents={accents}
            drivers={favouriteDrivers}
            teams={favouriteTeams}
          />
        </div>
      )}
    </Sheet>
  )
}
