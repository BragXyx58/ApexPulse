import { cx } from '../../lib/cx'
import { positionLabel } from '../../lib/f1'
import type { OverviewData } from '../../types/api'

type Props = { overview: OverviewData }

export default function GridCard({ overview }: Props) {
  return (
    <section className="flex flex-col gap-3 rounded-[18px] border border-line bg-surface p-3.5 lg:rounded-[22px] lg:p-6">
      <h2 className="type-heading-m text-fg lg:type-heading-l">Grid to finish</h2>
      <ul className="scroll-area grid max-h-[352px] content-start gap-x-8 pr-2 sm:grid-cols-2">
        {overview.start_finish.map((row) => {
          const { gained } = row
          return (
            <li key={row.driver.id} className="flex items-center gap-3 border-t border-line py-2.5">
              <span className="w-10 type-mono-s-bold text-fg">{row.driver.code}</span>
              <span className="flex-1 type-mono-s text-muted">
                {row.grid ? `P${row.grid}` : 'Pit lane'} to{' '}
                <b className="text-fg">{row.position ? `P${row.position}` : positionLabel(row)}</b>
              </span>
              <span
                className={cx(
                  'type-mono-s-bold',
                  gained && gained > 0 ? 'text-[#30a46c]' : gained && gained < 0 ? 'text-[#e5484d]' : 'text-muted',
                )}
              >
                {gained === null ? '–' : gained > 0 ? `+${gained}` : gained}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
