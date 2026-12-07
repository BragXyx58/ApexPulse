import { ButtonLink } from '../ui/Button'
import Icon from '../ui/Icon'

const blue = 'M0 150 L40 142 L80 146 L120 120 L160 126 L200 104 L240 112 L280 84 L320 92 L360 70'
const red = 'M0 168 L40 160 L80 164 L120 140 L160 146 L200 122 L240 130 L280 104 L320 110 L360 92'

type Props = { to?: string }

export default function AnalyticsTeaser({ to }: Props) {
  if (to) {
    return (
      <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-[22px]">
        <h2 className="type-heading-m text-fg">Race analytics</h2>
        <p className="type-body-s text-muted">Pace, lap telemetry, tyre stints and pit stops of this race.</p>
        <ButtonLink to={to} size="l" block>
          Open analytics
        </ButtonLink>
      </section>
    )
  }
  return (
    <section className="relative h-[338px] overflow-hidden rounded-[22px] border border-line bg-surface">
      <svg viewBox="0 0 360 300" className="absolute inset-0 size-full" preserveAspectRatio="none" aria-hidden="true">
        <rect x="244" y="20" width="22" height="300" fill="#e5484d" opacity="0.12" />
        <path d={blue} fill="none" stroke="#4781d7" strokeWidth="3" opacity="0.65" />
        <path d={red} fill="none" stroke="#e8002d" strokeWidth="3" opacity="0.65" />
      </svg>
      <div className="absolute inset-x-4 bottom-4 flex flex-col gap-2 rounded-[18px] border border-line-glass bg-glass p-5 backdrop-blur-[14px]">
        <div className="flex items-center gap-2 text-fg">
          <Icon name="lock" size={16} />
          <h2 className="type-body-bold">Race analytics</h2>
        </div>
        <p className="type-body-s text-muted">
          Compare the pace of up to three drivers lap by lap and see speed, throttle and brake on any lap.
        </p>
        <ButtonLink to="/pricing" variant="accent" size="l" block className="mt-2">
          Get Premium
        </ButtonLink>
      </div>
    </section>
  )
}
