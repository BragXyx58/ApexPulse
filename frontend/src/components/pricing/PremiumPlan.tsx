import { useAuth } from '../../auth/useAuth'
import { useCheckout } from '../../hooks/useCheckout'
import { cx } from '../../lib/cx'
import Stripes from '../schedule/Stripes'
import Button, { ButtonLink } from '../ui/Button'
import FeatureList from './FeatureList'

const features = [
  'Unlimited favourite series',
  'Dashboard you arrange yourself',
  'Lap telemetry and pace comparison',
  'Rivalry: two drivers or two teams',
  'Extended driver stats and career',
  'Calendar sync for every series you follow',
  'PDF report after every F1 weekend',
  "Site theme in your team's colours",
]

const stripes = [
  { d: 'M250 0H330L170 564H90Z', opacity: 0.9 },
  { d: 'M350 0H375L215 564H190Z', opacity: 0.5 },
  { d: 'M390 0H400L240 564H230Z', opacity: 0.3 },
]

export default function PremiumPlan({ price, className }: { price: string; className?: string }) {
  const { user } = useAuth()
  const checkout = useCheckout()

  return (
    <section
      data-theme="dark"
      className={cx(
        'relative flex flex-col gap-[18px] overflow-hidden rounded-[24px] border border-white/10 bg-[#0b0c10] p-[22px] text-fg lg:p-[26px]',
        className,
      )}
    >
      <Stripes viewBox="0 0 361 564" stripes={stripes} className="inset-0 size-full" />
      <div className="relative flex flex-col">
        <h2 className="type-heading-m">Premium</h2>
        <p className="type-caption text-muted">Everything in Free, plus</p>
      </div>
      <div className="relative flex flex-1 flex-col gap-4 rounded-[20px] border border-white/16 bg-[#0b0c10]/38 p-5 backdrop-blur-[18px]">
        <span className="flex items-baseline gap-1.5">
          <span className="type-mono-display">{price}</span>
          <span className="type-caption text-muted">a month</span>
        </span>
        <FeatureList items={features} className="flex-1" />
        <div className="flex flex-col gap-2.5 pt-2">
          {user?.is_premium ? (
            <ButtonLink to="/settings" variant="secondary" size="l" block>
              Your plan · manage in settings
            </ButtonLink>
          ) : user ? (
            <Button variant="accent" size="l" block onClick={checkout.start} disabled={checkout.pending}>
              {checkout.pending ? 'Opening monobank…' : 'Get Premium'}
            </Button>
          ) : (
            <ButtonLink to="/sign-up" state={{ from: '/pricing' }} variant="accent" size="l" block>
              Get Premium
            </ButtonLink>
          )}
          <p role={checkout.error ? 'alert' : undefined} className="text-center type-caption-s text-muted">
            {checkout.error?.detail ?? 'You pay on the monobank page, card details never reach ApexPulse.'}
          </p>
        </div>
      </div>
    </section>
  )
}
