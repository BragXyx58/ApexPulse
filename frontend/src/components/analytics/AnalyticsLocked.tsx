import { PREMIUM_PRICE } from '../../lib/plans'
import { ButtonLink } from '../ui/Button'
import Icon from '../ui/Icon'

const lines = [
  { d: 'M0 120 L60 112 L120 118 L180 96 L240 104 L300 84 L360 92 L420 70 L480 78 L540 60 L600 68', color: '#4781d7' },
  { d: 'M0 138 L60 130 L120 134 L180 114 L240 120 L300 100 L360 108 L420 88 L480 94 L540 80 L600 84', color: '#e8002d' },
  { d: 'M0 128 L60 122 L120 126 L180 104 L240 112 L300 92 L360 98 L420 80 L480 86 L540 70 L600 76', color: '#00d7b6' },
]

export default function AnalyticsLocked() {
  return (
    <section className="relative min-h-[520px] overflow-hidden rounded-[22px] border border-line bg-surface lg:rounded-[28px]">
      <div aria-hidden="true" className="flex flex-col gap-6 p-6 blur-[5px] select-none">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <span key={item} className="h-24 rounded-[18px] bg-surface-2" />
          ))}
        </div>
        <svg viewBox="0 0 600 180" className="h-64 w-full" preserveAspectRatio="none">
          <rect x="380" y="0" width="30" height="180" fill="#e5484d" opacity="0.15" />
          {lines.map((line) => (
            <path key={line.color} d={line.d} fill="none" stroke={line.color} strokeWidth="3" />
          ))}
        </svg>
      </div>
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="flex max-w-[560px] flex-col items-center gap-3 rounded-[22px] border border-line-glass bg-glass px-6 py-7 text-center shadow-[0_20px_50px_rgb(0_0_0/0.12)] backdrop-blur-[18px] lg:px-10">
          <span className="flex size-12 items-center justify-center rounded-[14px] bg-tint text-accent-text">
            <Icon name="lock" size={22} />
          </span>
          <h2 className="type-display-s text-fg lg:type-display-m">Race analytics is part of Premium</h2>
          <p className="type-body-s text-muted lg:type-body">
            Lap-by-lap pace for up to three drivers, speed, throttle and brake on any lap, tyre stints, pit stops and
            weather for every F1 race. {PREMIUM_PRICE} a month, cancel any time.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <ButtonLink to="/pricing" variant="accent" size="xl">
              Get Premium
            </ButtonLink>
            <ButtonLink to="/results" variant="secondary" size="xl">
              Back to results
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  )
}
