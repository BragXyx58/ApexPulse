import { cx } from '../../lib/cx'
import type { OverviewData } from '../../types/api'

type Props = { overview: OverviewData }

const ROWS = 10

export default function GridCard({ overview }: Props) {
  const rows = overview.start_finish.filter((row) => row.position).slice(0, ROWS)

  return (
    <section className="flex flex-col gap-3 rounded-[18px] border border-line bg-surface p-3.5 lg:rounded-[22px] lg:p-6">
      <h2 className="type-heading-m text-fg lg:type-heading-l">Grid to finish</h2>
      <ul className="grid gap-x-8 sm:grid-cols-2">
        {rows.map((row) => {
          const gained = row.gained ?? 0
          return (
            <li key={row.driver.id} className="flex items-center gap-3 border-t border-line py-2.5">
              <span className="w-10 type-mono-s-bold text-fg">{row.driver.code}</span>
              <span className="flex-1 type-mono-s text-muted">
                {row.grid ? `P${row.grid}` : 'Pit lane'} to <b className="text-fg">P{row.position}</b>
              </span>
              <span
                className={cx(
                  'type-mono-s-bold',
                  gained > 0 ? 'text-[#30a46c]' : gained < 0 ? 'text-[#e5484d]' : 'text-muted',
                )}
              >
                {gained > 0 ? `+${gained}` : gained}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
