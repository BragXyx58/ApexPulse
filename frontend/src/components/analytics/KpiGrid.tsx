import { formatLap, fullName, ordinal } from '../../lib/f1'
import type { Interruption, OverviewData } from '../../types/api'

type Props = { overview: OverviewData; interruptions: Interruption[]; redFlagEntries: number }

const short: Record<Interruption['kind'], string> = { SAFETY_CAR: 'SC', VSC: 'VSC', RED_FLAG: 'RF' }
const long: Record<Interruption['kind'], string> = {
  SAFETY_CAR: 'Safety car',
  VSC: 'Virtual safety car',
  RED_FLAG: 'Red flag',
}

function neutralised(interruptions: Interruption[]) {
  const seen = new Map<Interruption['kind'], number | null>()
  for (const item of interruptions) {
    if (!seen.has(item.kind)) {
      seen.set(item.kind, item.lap)
    }
  }
  if (!seen.size) {
    return { value: 'None', detail: 'No safety car or red flag' }
  }
  const kinds = [...seen.keys()]
  const detail = kinds
    .map((kind, index) => {
      const name = index === 0 ? long[kind] : long[kind].toLowerCase()
      const lap = seen.get(kind)
      return lap ? `${name} lap ${lap}` : name
    })
    .join(', ')
  return { value: kinds.map((kind) => short[kind]).join(', '), detail }
}

export default function KpiGrid({ overview, interruptions, redFlagEntries }: Props) {
  const { numbers, start_finish: rows } = overview
  const winner = rows.find((row) => row.position === 1)
  const fastest = numbers.fastest_lap
  const calm = neutralised(interruptions)

  const items = [
    {
      label: 'Winner',
      value: numbers.winner?.code ?? '–',
      detail: winner
        ? `${fullName(winner.driver)}${winner.grid ? `, started ${ordinal(winner.grid)}` : ''}`
        : 'No result yet',
    },
    {
      label: 'Fastest lap',
      value: fastest ? formatLap(fastest.ms) : '–',
      detail: fastest ? `${fastest.driver.last_name}${fastest.lap ? `, lap ${fastest.lap}` : ''}` : 'No lap times yet',
    },
    {
      label: 'Pit stops',
      value: String(numbers.pit_stops),
      detail: redFlagEntries
        ? `${redFlagEntries} red-flag entries filtered out`
        : `${numbers.retirements} ${numbers.retirements === 1 ? 'retirement' : 'retirements'}`,
    },
    { label: 'Neutralised', value: calm.value, detail: calm.detail },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex min-w-0 flex-col gap-1 rounded-[18px] border border-line bg-surface p-3.5 lg:rounded-[20px] lg:p-5"
        >
          <span className="type-caption text-muted">{item.label}</span>
          <span className="truncate type-mono-l text-fg lg:type-mono-countdown">{item.value}</span>
          <span title={item.detail} className="truncate type-caption-s text-muted lg:type-caption">
            {item.detail}
          </span>
        </div>
      ))}
    </div>
  )
}
