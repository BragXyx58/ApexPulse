import { useEffect, useState } from 'react'
import { api, apiError } from '../../api/client'
import { useAuth } from '../../auth/useAuth'
import { formError } from '../../lib/errors'
import type { ApiError } from '../../types/api'
import Button from '../ui/Button'
import Card from '../ui/Card'

type Link = { url: string }

export default function CalendarFeedCard() {
  const { user } = useAuth()
  const [url, setUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let active = true
    api
      .get<Link>('/me/ics/')
      .then(({ data }) => active && setUrl(data.url))
      .catch((err) => active && setError(apiError(err)))
    return () => {
      active = false
    }
  }, [])

  const copy = async () => {
    if (!url) {
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const regenerate = async () => {
    setPending(true)
    setError(null)
    try {
      const { data } = await api.post<Link>('/me/ics/regenerate/')
      setUrl(data.url)
      setCopied(false)
      setConfirming(false)
    } catch (err) {
      setError(apiError(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <Card
      title="Calendar feed"
      description={`Subscribe to this link in Google Calendar, Apple Calendar or Outlook. It has the sessions of ${
        user?.is_premium ? 'all your favourite series' : 'your first 3 favourite series'
      } with a reminder 15 minutes before each one.`}
    >
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          readOnly
          aria-label="Calendar feed link"
          value={url ?? ''}
          placeholder="Loading…"
          onFocus={(event) => event.target.select()}
          className="h-12 min-w-0 rounded-xl border border-line bg-surface-2 px-3.5 type-mono-s text-fg focus:outline-none focus-visible:outline-2 focus-visible:outline-accent sm:flex-1"
        />
        <Button size="l" onClick={copy} disabled={!url} className="h-12">
          {copied ? 'Copied' : 'Copy link'}
        </Button>
      </div>
      {confirming ? (
        <div className="flex flex-col gap-3 rounded-xl bg-surface-2 p-4">
          <p className="type-body-s text-fg">
            The current link will stop working. Calendars subscribed to it will need the new one.
          </p>
          <div className="flex gap-2">
            <Button variant="accent" onClick={regenerate} disabled={pending}>
              Get a new link
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={!url}
          className="self-start type-body-s-semibold text-accent-text disabled:opacity-50"
        >
          Link leaked? Get a new one
        </button>
      )}
      {error && <p className="type-caption text-accent-text">{formError(error)}</p>}
    </Card>
  )
}
