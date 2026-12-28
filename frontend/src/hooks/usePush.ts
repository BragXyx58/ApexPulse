import { useEffect, useState } from 'react'
import { api, apiError } from '../api/client'
import { type PushState, pushSupported, serverKey } from '../lib/push'
import type { ApiError } from '../types/api'

export function usePush() {
  const supported = pushSupported()
  const [state, setState] = useState<PushState | null>(null)
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null)
  const [subscription, setSubscription] = useState<PushSubscription | null>(null)
  const [checked, setChecked] = useState(!supported)
  const [permission, setPermission] = useState(() => (supported ? Notification.permission : 'denied'))
  const [sent, setSent] = useState<number | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  useEffect(() => {
    let active = true
    api
      .get<PushState>('/me/push/')
      .then(({ data }) => active && setState(data))
      .catch((err) => active && setError(apiError(err)))
    if (supported) {
      navigator.serviceWorker
        .getRegistration()
        .then(async (found) => {
          const current = found ? await found.pushManager.getSubscription() : null
          if (!active) {
            return
          }
          setRegistration(found ?? null)
          setSubscription(current)
          if (current) {
            const { data } = await api.post<PushState>('/me/push/subscriptions/', current.toJSON())
            if (active) {
              setState(data)
            }
          }
        })
        .catch(() => undefined)
        .finally(() => active && setChecked(true))
    }
    return () => {
      active = false
    }
  }, [supported])

  const run = async (action: () => Promise<void>) => {
    setPending(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setPending(false)
    }
  }

  const enable = () =>
    run(async () => {
      const answer = await Notification.requestPermission()
      setPermission(answer)
      if (answer !== 'granted' || !registration || !state?.public_key) {
        return
      }
      const created = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: serverKey(state.public_key),
      })
      const { data } = await api.post<PushState>('/me/push/subscriptions/', created.toJSON())
      setSubscription(created)
      setState(data)
    })

  const disable = () =>
    run(async () => {
      if (!subscription) {
        return
      }
      const { data } = await api.delete<PushState>('/me/push/subscriptions/', {
        data: { endpoint: subscription.endpoint },
      })
      await subscription.unsubscribe()
      setSubscription(null)
      setSent(null)
      setState(data)
    })

  const save = (changes: Partial<Pick<PushState, 'practice' | 'minutes'>>) =>
    run(async () => {
      const { data } = await api.patch<PushState>('/me/push/', changes)
      setState(data)
    })

  const setPractice = (practice: boolean) => save({ practice })

  const toggleMinutes = (minutes: number) => {
    const current = state?.minutes ?? []
    save({ minutes: current.includes(minutes) ? current.filter((item) => item !== minutes) : [...current, minutes] })
  }

  const sendTest = () =>
    run(async () => {
      const { data } = await api.post<{ sent: number }>('/me/push/test/')
      setSent(data.sent)
    })

  return {
    supported,
    ready: checked && state !== null,
    available: Boolean(state?.public_key) && registration !== null,
    configured: Boolean(state?.public_key),
    permission,
    enabled: subscription !== null,
    practice: state?.practice ?? false,
    minutes: state?.minutes ?? [],
    sent,
    pending,
    error,
    enable,
    disable,
    setPractice,
    toggleMinutes,
    sendTest,
  }
}
