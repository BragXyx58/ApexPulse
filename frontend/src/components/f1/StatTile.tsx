type Props = { label: string; value: string }

export default function StatTile({ label, value }: Props) {
  return (
    <div className="flex flex-col gap-1 rounded-[18px] border border-line bg-surface px-4 py-3.5 lg:px-5 lg:py-4">
      <span className="type-caption text-muted">{label}</span>
      <span className="type-mono-l text-fg lg:type-mono-countdown">{value}</span>
    </div>
  )
}
