import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'

type Props = {
  title: string
  description?: ReactNode
  className?: string
  children: ReactNode
}

export default function Card({ title, description, className, children }: Props) {
  return (
    <section className={cx('flex flex-col gap-4 rounded-[22px] border border-line bg-surface p-[22px]', className)}>
      <div className="flex flex-col gap-1">
        <h2 className="type-heading-m text-fg">{title}</h2>
        {description && <p className="type-caption text-muted">{description}</p>}
      </div>
      {children}
    </section>
  )
}
