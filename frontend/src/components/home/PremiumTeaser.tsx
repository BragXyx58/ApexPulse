import { PREMIUM_PRICE } from '../../lib/plans'
import Stripes from '../schedule/Stripes'
import { ButtonLink } from '../ui/Button'

const stripes = [
  { d: 'M840 0H960L860 222H740Z' },
  { d: 'M980 0H1030L930 222H880Z', opacity: 0.6 },
  { d: 'M1050 0H1075L975 222H950Z', opacity: 0.35 },
]

export default function PremiumTeaser() {
  return (
    <section className="relative hidden overflow-hidden rounded-[28px] bg-surface-2 lg:block">
      <Stripes viewBox="0 0 1288 222" stripes={stripes} className="inset-0 size-full" />
      <div className="relative flex items-center justify-between gap-8 p-8">
        <div className="flex max-w-[560px] flex-col gap-2">
          <h2 className="type-display-m text-fg">See how the race was won</h2>
          <p className="type-body text-muted">
            Premium adds lap telemetry and pace comparison, Rivalry, your own dashboard, a PDF report after every F1
            weekend, calendar sync and the site in your team's colours.
          </p>
        </div>
        <div className="flex w-[316px] shrink-0 flex-col gap-3 rounded-[20px] border border-line-glass bg-glass p-6 backdrop-blur-[14px]">
          <span className="type-caption text-muted">Premium</span>
          <span className="flex items-baseline gap-1.5">
            <span className="type-mono-price text-fg">{PREMIUM_PRICE}</span>
            <span className="type-caption text-muted">a month</span>
          </span>
          <ButtonLink to="/pricing" size="l" block>
            Compare plans
          </ButtonLink>
        </div>
      </div>
    </section>
  )
}
