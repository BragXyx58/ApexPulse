import { PREMIUM_PRICE } from '../../lib/plans'
import { ButtonLink } from '../ui/Button'
import Card from '../ui/Card'

export default function PremiumCard() {
  return (
    <Card
      title="Premium"
      description={`Unlimited series in the calendar and .ics, race analytics, dashboard, Rivalry and PDF reports for ${PREMIUM_PRICE} a month.`}
    >
      <div>
        <ButtonLink to="/pricing" variant="accent">
          See plans
        </ButtonLink>
      </div>
    </Card>
  )
}
