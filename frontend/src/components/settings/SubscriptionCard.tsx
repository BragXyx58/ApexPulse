import { useState } from 'react'
import { api, apiError } from '../../api/client'
import { useAuth } from '../../auth/useAuth'
import { useApi } from '../../hooks/useApi'
import { useTimezone } from '../../hooks/useTimezone'
import { formatDate } from '../../lib/datetime'
import { formatMoney } from '../../lib/plans'
import type { ApiError, Payment, Subscription, SubscriptionInfo } from '../../types/api'
import Button from '../ui/Button'
import Card from '../ui/Card'

const paymentLabels: Record<Payment['status'], string> = {
  SUCCESS: 'Paid',
  FAILURE: 'Failed',
  PROCESSING: 'Processing',
  CREATED: 'Not paid',
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
      <span className="type-caption text-muted">{label}</span>
      <span className="type-body-s-semibold text-fg">{value}</span>
    </div>
  )
}

export default function SubscriptionCard() {
  const { refreshUser } = useAuth()
  const timeZone = useTimezone()
  const { data } = useApi<SubscriptionInfo>('/billing/subscription/')
  const [updated, setUpdated] = useState<Subscription | null>(null)
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const { data: payments } = useApi<Payment[]>(open ? '/billing/payments/' : null)
  const subscription = updated ?? data?.subscription ?? null

  if (!subscription) {
    return (
      <Card title="Subscription">
        <p className="type-caption text-muted">Loading your plan…</p>
      </Card>
    )
  }

  const cancelled = subscription.status === 'CANCELLED'
  const until = subscription.next_charge_at ? formatDate(subscription.next_charge_at, timeZone) : '—'

  const cancel = async () => {
    setPending(true)
    setError(null)
    try {
      const response = await api.post<Subscription>('/billing/subscription/cancel/')
      setUpdated(response.data)
      setConfirming(false)
      await refreshUser()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <Card title="Subscription">
      <div className="flex flex-col">
        <Row label="Plan" value={`${subscription.plan.name}, monthly`} />
        <Row label={cancelled ? 'Premium until' : 'Next charge'} value={until} />
        <Row
          label="Amount"
          value={
            cancelled
              ? 'No more charges'
              : `${formatMoney(subscription.plan.price_cents, subscription.plan.currency)} a month`
          }
        />
      </div>

      {!open && (
        <Button variant="secondary" block onClick={() => setOpen(true)}>
          Manage subscription
        </Button>
      )}

      {open && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="type-caption-semibold text-fg">Payments</span>
            {payments?.length ? (
              <ul className="flex flex-col">
                {payments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-3 py-1.5 type-caption">
                    <span className="text-muted">{formatDate(payment.paid_at ?? payment.created_at, timeZone)}</span>
                    <span className="flex items-center gap-3">
                      <span className="type-mono-s text-fg">{formatMoney(payment.amount_cents, payment.currency)}</span>
                      <span className={payment.status === 'FAILURE' ? 'text-accent-text' : 'text-muted'}>
                        {paymentLabels[payment.status]}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="type-caption text-muted">{payments ? 'No payments yet.' : 'Loading…'}</p>
            )}
          </div>

          {cancelled ? (
            <p className="type-caption text-muted">
              The subscription is cancelled. Premium stays on until {until}, then the account goes back to Free.
            </p>
          ) : confirming ? (
            <div className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-4">
              <p className="type-body-s text-fg">
                Premium stays on until {until}, then the account goes back to Free. Your favourites and settings are
                kept.
              </p>
              {error && (
                <p role="alert" className="type-caption text-accent-text">
                  {error.detail}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="accent" onClick={cancel} disabled={pending}>
                  {pending ? 'Cancelling…' : 'Cancel subscription'}
                </Button>
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  Keep Premium
                </Button>
              </div>
            </div>
          ) : (
            <div>
              <Button variant="secondary" onClick={() => setConfirming(true)}>
                Cancel subscription
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
