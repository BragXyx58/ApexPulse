import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { pageWidth } from '../components/layout/page'
import Button, { ButtonLink } from '../components/ui/Button'
import Icon from '../components/ui/Icon'
import { useCheckout } from '../hooks/useCheckout'
import { usePageTitle } from '../hooks/usePageTitle'
import { useTimezone } from '../hooks/useTimezone'
import { cx } from '../lib/cx'
import { formatDate } from '../lib/datetime'
import type { Payment, SubscriptionInfo } from '../types/api'

const POLL_MS = 2500
const ATTEMPTS = 24

type State = 'waiting' | 'slow' | 'paid' | 'failed'

export default function BillingReturnPage() {
  const [params] = useSearchParams()
  const order = params.get('order')
  const { refreshUser } = useAuth()
  const timeZone = useTimezone()
  const checkout = useCheckout()
  const [state, setState] = useState<State>('waiting')
  const [nextCharge, setNextCharge] = useState<string | null>(null)
  const [round, setRound] = useState(0)
  usePageTitle('Payment')

  useEffect(() => {
    if (!order) {
      return
    }
    let attempts = 0
    let timer = 0
    let stopped = false

    const check = async () => {
      attempts += 1
      const payments = await api
        .post<Payment>('/billing/payments/check/', { order_id: order })
        .then(({ data }) => [data])
        .catch(() => [])
      if (stopped) {
        return
      }
      if (payments.some((payment) => payment.status === 'SUCCESS')) {
        await refreshUser()
        const info = await api.get<SubscriptionInfo>('/billing/subscription/')
        setNextCharge(info.data.subscription?.next_charge_at ?? null)
        setState('paid')
        return
      }
      if (payments.length && payments.every((payment) => payment.status === 'FAILURE')) {
        setState('failed')
        return
      }
      if (attempts >= ATTEMPTS) {
        setState('slow')
        return
      }
      timer = window.setTimeout(check, POLL_MS)
    }

    void check()
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [order, round, refreshUser])

  if (!order) {
    return <Navigate to="/pricing" replace />
  }

  const again = () => {
    setState('waiting')
    setRound((value) => value + 1)
  }

  const screens: Record<State, { icon: ReactNode; title: string; text: string; actions?: ReactNode }> = {
    waiting: {
      icon: <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />,
      title: 'Waiting for monobank',
      text: 'Premium switches on as soon as monobank confirms the payment. It usually takes a few seconds.',
    },
    slow: {
      icon: <span className="size-5 rounded-full border-2 border-current border-t-transparent" />,
      title: "monobank hasn't confirmed yet",
      text: 'The payment may still be processing. Premium turns on by itself once monobank confirms it, you can leave this page.',
      actions: (
        <>
          <Button variant="accent" size="xl" onClick={again}>
            Check again
          </Button>
          <ButtonLink to="/settings" variant="secondary" size="xl">
            Go to settings
          </ButtonLink>
        </>
      ),
    },
    paid: {
      icon: <Icon name="check" size={22} />,
      title: 'Premium is on',
      text: nextCharge
        ? `Thanks for subscribing. Next charge on ${formatDate(nextCharge, timeZone)}, cancel any time in settings.`
        : 'Thanks for subscribing. You can cancel any time in settings.',
      actions: (
        <>
          <ButtonLink to="/analytics" variant="accent" size="xl">
            Open race analytics
          </ButtonLink>
          <ButtonLink to="/settings" variant="secondary" size="xl">
            Settings
          </ButtonLink>
        </>
      ),
    },
    failed: {
      icon: <Icon name="close" size={22} />,
      title: "The payment didn't go through",
      text:
        checkout.error?.detail ??
        'monobank declined the payment and no money was taken. Try again or use another card.',
      actions: (
        <>
          <Button variant="accent" size="xl" onClick={checkout.start} disabled={checkout.pending}>
            {checkout.pending ? 'Opening monobank…' : 'Try again'}
          </Button>
          <ButtonLink to="/pricing" variant="secondary" size="xl">
            Back to plans
          </ButtonLink>
        </>
      ),
    },
  }
  const screen = screens[state]

  return (
    <div className={cx(pageWidth, 'flex justify-center pt-10 pb-16 lg:pt-20')}>
      <section
        aria-live="polite"
        className="flex w-full max-w-[560px] flex-col items-center gap-3 rounded-[22px] border border-line bg-surface px-6 py-8 text-center lg:px-10"
      >
        <span
          className={cx(
            'flex size-12 items-center justify-center rounded-[14px]',
            state === 'failed' ? 'bg-surface-2 text-fg' : 'bg-tint text-accent-text',
          )}
        >
          {screen.icon}
        </span>
        <h1 className="type-display-s text-fg lg:type-display-m">{screen.title}</h1>
        <p className="type-body-s text-muted lg:type-body">{screen.text}</p>
        {screen.actions && <div className="flex flex-wrap justify-center gap-2 pt-2">{screen.actions}</div>}
      </section>
    </div>
  )
}
