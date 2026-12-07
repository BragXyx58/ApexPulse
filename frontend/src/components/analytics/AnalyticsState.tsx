import { cx } from '../../lib/cx'
import type { ApiError } from '../../types/api'
import Button from '../ui/Button'

type Props = { loading: boolean; error: ApiError | null; onRetry: () => void; height?: string }

export default function AnalyticsState({ loading, error, onRetry, height = 'h-40' }: Props) {
  let text = 'Calculating…'
  if (!loading && error) {
    text =
      error.code === 'not_found'
        ? 'Telemetry for this race is not loaded yet. It arrives a few hours after the race.'
        : error.code === 'analytics_unavailable'
          ? 'OpenF1 is not answering right now. Try again in a minute.'
          : error.detail
  }

  return (
    <div
      className={cx(
        'flex flex-col items-center justify-center gap-3 rounded-2xl bg-surface-2/50 px-4 text-center',
        loading && 'animate-pulse',
        height,
      )}
    >
      <p className="max-w-[420px] type-body-s text-muted">{text}</p>
      {!loading && error?.code === 'analytics_unavailable' && (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}
