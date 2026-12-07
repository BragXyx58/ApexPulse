import type { OverviewData } from '../../types/api'

type Props = { weather: OverviewData['weather'] }

function range(value: { min: number; max: number } | null, unit: string) {
  if (!value) {
    return '–'
  }
  const low = Math.round(value.min)
  const high = Math.round(value.max)
  return low === high ? `${low} ${unit}` : `${low}–${high} ${unit}`
}

export default function WeatherCard({ weather }: Props) {
  const items = [
    { label: 'Air', value: range(weather.air, '°C') },
    { label: 'Track', value: range(weather.track, '°C') },
    { label: 'Humidity', value: weather.humidity === null ? '–' : `${Math.round(weather.humidity)} %` },
    { label: 'Rain', value: weather.rain ? 'Yes' : 'None' },
  ]

  return (
    <section className="flex flex-col gap-3 rounded-[18px] border border-line bg-surface p-3.5 lg:rounded-[22px] lg:p-6">
      <h2 className="type-heading-m text-fg lg:type-heading-l">Weather during the race</h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
        {items.map((item) => (
          <div key={item.label} className="flex flex-col">
            <dt className="type-caption-s text-muted">{item.label}</dt>
            <dd className="type-mono-l text-fg">{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
