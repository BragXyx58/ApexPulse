type Props = { label: string; color: string }

export default function SeriesTag({ label, color }: Props) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-white/12 px-[9px] type-caption-semibold text-[#f4f5f7]">
      <span className="size-[7px] rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  )
}
