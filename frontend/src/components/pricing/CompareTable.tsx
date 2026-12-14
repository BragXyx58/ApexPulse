import { cx } from '../../lib/cx'
import Icon from '../ui/Icon'

type Cell = boolean | string

const rows: [string, Cell, Cell, Cell][] = [
  ['Calendar, 8 series', true, true, true],
  ['Favourite series', false, 'Up to 3', 'Unlimited'],
  ['F1 results', false, true, true],
  ['Standings', false, true, true],
  ['Driver and team pages', false, true, true],
  ['Favourite drivers and teams', false, true, true],
  ['Dashboard', false, false, true],
  ['Lap telemetry, pace comparison', false, false, true],
  ['Rivalry', false, false, true],
  ['Extended driver stats', false, false, true],
  ['Calendar sync (.ics)', false, 'Up to 3 series', 'All series'],
  ['PDF race reports', false, false, true],
  ['Team colour theme', false, false, true],
]

function Value({ value }: { value: Cell }) {
  if (value === true) {
    return <Icon name="check" size={18} className="mx-auto text-fg" aria-label="Included" />
  }
  if (value === false) {
    return <span className="text-muted">—</span>
  }
  return <span className="type-body-s-semibold text-fg">{value}</span>
}

export default function CompareTable({ className }: { className?: string }) {
  return (
    <section className={cx('flex-col gap-4 rounded-[24px] border border-line bg-surface p-[22px]', className)}>
      <h2 className="type-heading-m text-fg">Side by side</h2>
      <table className="w-full border-collapse">
        <thead>
          <tr className="type-caption text-muted">
            <th className="py-2.5 text-left font-normal">Feature</th>
            {['Guest', 'Free', 'Premium'].map((plan) => (
              <th key={plan} className="w-[120px] py-2.5 text-center font-normal">
                {plan}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([feature, ...plans]) => (
            <tr key={feature} className="border-t border-line">
              <td className="py-3 type-body-s text-fg">{feature}</td>
              {plans.map((value, index) => (
                <td key={index} className="py-3 text-center type-body-s">
                  <Value value={value} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
