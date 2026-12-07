import type { ReactNode } from 'react'
import Stripes from '../schedule/Stripes'

type Props = {
  color: string
  label: string
  title: ReactNode
  meta: string
  mark?: string
  image?: ReactNode
  action: ReactNode
}

const stripes = [
  { d: 'M470 0H620L470 420H320Z' },
  { d: 'M650 0H696L546 420H500Z', opacity: 0.6 },
  { d: 'M716 0H732L582 420H566Z', opacity: 0.4 },
]

export default function ProfileHero({ color, label, title, meta, mark, image, action }: Props) {
  return (
    <section className="relative flex min-h-[300px] flex-col justify-end overflow-hidden rounded-[20px] bg-[#0b0c10] p-5 text-[#f4f5f7] lg:min-h-[340px] lg:rounded-[28px] lg:p-7">
      <Stripes viewBox="0 0 800 420" stripes={stripes} color={color} className="top-0 right-0 h-[420px] w-[800px]" />
      {mark && (
        <span
          aria-hidden="true"
          className="absolute top-6 right-6 font-display text-[120px] leading-none font-bold text-transparent select-none [-webkit-text-stroke:1.5px_rgb(255_255_255/0.2)] lg:top-8 lg:right-10 lg:text-[200px]"
        >
          {mark}
        </span>
      )}
      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-end gap-4 lg:gap-5">
          {image}
          <div className="flex flex-col gap-2">
            <span className="inline-flex h-6 items-center gap-1.5 self-start rounded-full bg-white/12 px-[9px] type-caption-semibold">
              <span className="size-[7px] rounded-full" style={{ backgroundColor: color }} />
              {label}
            </span>
            <h1 className="type-display-l lg:type-display-xl">{title}</h1>
            <p className="type-body-s text-[#d5d8de] lg:type-body">{meta}</p>
          </div>
        </div>
        <div className="shrink-0">{action}</div>
      </div>
    </section>
  )
}
