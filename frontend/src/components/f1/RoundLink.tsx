import { placeName } from '../../lib/f1'
import type { EventHeader } from '../../types/api'
import { ButtonLink } from '../ui/Button'

type Props = {
  event: EventHeader | null
  side: 'previous' | 'next'
  to: (event: EventHeader) => string
}

export default function RoundLink({ event, side, to }: Props) {
  if (!event) {
    return null
  }
  const label = event.circuit?.country ?? placeName(event.name)
  return (
    <ButtonLink to={to(event)} variant="secondary" size="l" className="bg-surface">
      {side === 'previous' ? `‹ ${label}` : `${label} ›`}
    </ButtonLink>
  )
}
