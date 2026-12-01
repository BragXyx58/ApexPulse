import { shortName } from '../../lib/series'
import type { Series } from '../../types/api'
import SeriesChip from '../ui/SeriesChip'

type Props = {
  series: Series[]
  visible: string[]
  onChange: (visible: string[]) => void
}

export default function SeriesFilter({ series, visible, onChange }: Props) {
  const toggle = (code: string) =>
    onChange(visible.includes(code) ? visible.filter((item) => item !== code) : [...visible, code])

  return (
    <div
      role="group"
      aria-label="Series"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0 lg:justify-end"
    >
      {series.map((item) => (
        <SeriesChip
          key={item.code}
          label={shortName(item)}
          color={item.color}
          state={visible.includes(item.code) ? 'selected' : 'default'}
          onClick={() => toggle(item.code)}
        />
      ))}
    </div>
  )
}
