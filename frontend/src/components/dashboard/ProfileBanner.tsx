import { useAuth } from '../../auth/useAuth'
import { useApi } from '../../hooks/useApi'
import { useTimezone } from '../../hooks/useTimezone'
import { formatDate } from '../../lib/datetime'
import { teamName } from '../../lib/f1'
import { displayName } from '../../lib/user'
import type { SubscriptionInfo } from '../../types/api'
import Stripes from '../schedule/Stripes'

const desktopStripes = [
  { d: 'M560 0H830L665 240H395Z' },
  { d: 'M860 0H975L810 240H695Z', opacity: 0.7 },
  { d: 'M1000 0H1045L880 240H835Z', opacity: 0.5 },
  { d: 'M1070 0H1216V240H905Z', opacity: 0.18 },
]

const mobileStripes = [
  { d: 'M90 0H240L150 230H0Z' },
  { d: 'M255 0H300L210 230H165Z', opacity: 0.7 },
  { d: 'M315 0H335L245 230H225Z', opacity: 0.5 },
]

export default function ProfileBanner() {
  const { user } = useAuth()
  const timeZone = useTimezone()
  const { data } = useApi<SubscriptionInfo>('/billing/subscription/')

  if (!user) {
    return null
  }

  const subscription = data?.subscription
  const date = subscription?.next_charge_at ? formatDate(subscription.next_charge_at, timeZone) : null
  const plan = date
    ? subscription?.status === 'CANCELLED'
      ? `Premium until ${date}`
      : `Premium, renews ${date}`
    : 'Premium'
  const summary = [user.theme && `${teamName(user.theme)} theme`, plan].filter(Boolean).join(', ')

  return (
    <section className="relative flex h-[230px] items-end overflow-hidden bg-surface-2 p-4 lg:h-60 lg:rounded-[28px] lg:p-7">
      <Stripes viewBox="0 0 390 230" stripes={mobileStripes} className="inset-0 size-full lg:hidden" />
      <Stripes viewBox="0 0 1216 240" stripes={desktopStripes} className="inset-0 hidden size-full lg:block" />
      <div className="relative flex w-full items-center gap-[18px] rounded-[20px] border border-line-glass bg-glass p-4 backdrop-blur-[16px] lg:w-auto lg:pr-6">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent type-heading-l text-on-accent uppercase lg:size-16">
          {displayName(user).charAt(0)}
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="truncate type-display-s text-fg lg:type-display-l">{displayName(user)}</span>
          <span className="type-caption text-muted lg:type-body-s">{summary}</span>
        </div>
      </div>
    </section>
  )
}
