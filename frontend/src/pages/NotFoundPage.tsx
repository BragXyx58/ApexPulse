import { pageWidth } from '../components/layout/page'
import { ButtonLink } from '../components/ui/Button'
import { cx } from '../lib/cx'

export default function NotFoundPage() {
  return (
    <section className={cx(pageWidth, 'flex flex-col items-start gap-4 py-24')}>
      <p className="type-mono-s-bold text-accent-text">404</p>
      <h1 className="type-display-l">This page does not exist</h1>
      <p className="type-body text-muted">The link may be broken, or the page has moved.</p>
      <ButtonLink to="/" variant="secondary">
        Back to home
      </ButtonLink>
    </section>
  )
}
