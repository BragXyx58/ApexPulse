type Props = { label: string; time: string }

export default function SessionPill({ label, time }: Props) {
  return (
    <span className="inline-flex h-7 shrink-0 items-baseline gap-1.5 rounded-[10px] bg-surface-2 px-2.5 py-[5px]">
      <span className="type-caption-s text-muted">{label}</span>
      <span className="type-mono-xs-bold text-fg">{time}</span>
    </span>
  )
}
