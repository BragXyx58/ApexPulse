import { useAuth } from '../auth/useAuth'
import { pageWidth } from '../components/layout/page'
import { ButtonLink } from '../components/ui/Button'
import { cx } from '../lib/cx'

export default function HomePage() {
  const { user } = useAuth()

  return (
    <section className={cx(pageWidth, 'flex flex-col items-start gap-6 py-16 lg:py-24')}>
      <h1 className="max-w-[720px] type-display-title lg:type-display-hero">
        Every session from F1 to IMSA, in your time zone.
      </h1>
      <p className="max-w-[560px] type-body text-muted">
        Session times for F1, WEC, MotoGP, WSBK, DTM, IMSA, IndyCar and GT World Challenge Europe in one calendar.
      </p>
      <div className="flex flex-wrap gap-2">
        <ButtonLink to="/calendar" variant="accent" size="xl">
          Open calendar
        </ButtonLink>
        {!user && (
          <ButtonLink to="/sign-up" variant="secondary" size="xl">
            Create account
          </ButtonLink>
        )}
      </div>
    </section>
  )
}
