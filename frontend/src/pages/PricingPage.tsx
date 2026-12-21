import { useAuth } from '../auth/useAuth'
import { pageWidth } from '../components/layout/page'
import CompareTable from '../components/pricing/CompareTable'
import PlanCard from '../components/pricing/PlanCard'
import PremiumPlan from '../components/pricing/PremiumPlan'
import Button, { ButtonLink } from '../components/ui/Button'
import { useApi } from '../hooks/useApi'
import { usePageTitle } from '../hooks/usePageTitle'
import { cx } from '../lib/cx'
import { planPrice } from '../lib/plans'
import type { Plan } from '../types/api'

const questions = [
  {
    question: 'How do I pay?',
    answer: 'With a card on the monobank payment page. ApexPulse never sees your card details.',
  },
  {
    question: 'How does the subscription work?',
    answer:
      'Premium renews every month. Cancel any time in your profile, it stays active until the end of the paid month.',
  },
  {
    question: 'Where does the data come from?',
    answer: 'Jolpica-F1 for results and standings, OpenF1 for telemetry, TheSportsDB for the other series.',
  },
]

export default function PricingPage() {
  const { user } = useAuth()
  const { data: plans } = useApi<Plan[]>('/plans/')
  const price = planPrice(plans?.find((plan) => plan.code === 'premium_monthly'))
  usePageTitle('Pricing')

  return (
    <div className={cx(pageWidth, 'flex flex-col gap-8 pt-6 pb-16 lg:gap-12 lg:pt-14')}>
      <h1 className="max-w-[640px] type-display-l text-fg lg:type-display-hero">
        Start with the calendar, go deeper when you want
      </h1>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <PlanCard
          name="Guest"
          subtitle="No account"
          features={['Calendar of all 8 series', 'Round pages with every session', "Times in your browser's time zone"]}
          action={
            <ButtonLink to="/calendar" variant="secondary" size="l" block>
              Open calendar
            </ButtonLink>
          }
          className="order-3 lg:order-none"
        />
        <PlanCard
          name="Free"
          subtitle="With an account"
          features={[
            'F1 race, qualifying and practice results',
            "Drivers' and constructors' standings",
            'Driver and team pages for this season',
            'Up to 3 favourite series, plus favourite drivers and teams',
          ]}
          action={
            user ? (
              <Button variant="secondary" size="l" block disabled>
                {user.is_premium ? 'Included in Premium' : 'Your plan'}
              </Button>
            ) : (
              <ButtonLink to="/sign-up" size="l" block>
                Create free account
              </ButtonLink>
            )
          }
          className="order-2 lg:order-none"
        />
        <PremiumPlan price={price} className="order-1 lg:order-none" />
      </div>

      <CompareTable className="hidden lg:flex" />

      <section className="flex flex-col gap-4">
        <h2 className="type-heading-m text-fg">Questions</h2>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4">
          {questions.map((item) => (
            <div
              key={item.question}
              className="flex flex-col gap-1.5 rounded-[18px] border border-line bg-surface p-[18px]"
            >
              <h3 className="type-body-s-semibold text-fg">{item.question}</h3>
              <p className="type-caption text-muted">{item.answer}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
