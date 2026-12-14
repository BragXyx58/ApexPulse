import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'
import FeatureList from './FeatureList'

type Props = {
  name: string
  subtitle: string
  features: string[]
  action: ReactNode
  className?: string
}

export default function PlanCard({ name, subtitle, features, action, className }: Props) {
  return (
    <section
      className={cx(
        'flex flex-col gap-[18px] rounded-[24px] border border-line bg-surface p-[22px] lg:p-[26px]',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3 lg:flex-col lg:gap-[18px]">
        <div className="flex flex-col">
          <h2 className="type-heading-m text-fg">{name}</h2>
          <p className="type-caption text-muted">{subtitle}</p>
        </div>
        <span className="type-mono-l text-fg lg:type-mono-display">$0</span>
      </div>
      <FeatureList items={features} className="flex-1" />
      <div className="pt-2">{action}</div>
    </section>
  )
}
