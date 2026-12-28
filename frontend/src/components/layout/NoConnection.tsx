import { usePageTitle } from '../../hooks/usePageTitle'
import { cx } from '../../lib/cx'
import Button from '../ui/Button'
import { pageWidth } from './page'

export default function NoConnection() {
  usePageTitle('No connection')

  return (
    <section className={cx(pageWidth, 'flex flex-col items-start gap-4 py-24')}>
      <p className="type-mono-s-bold text-accent-text">Offline</p>
      <h1 className="type-display-l">No connection</h1>
      <p className="type-body text-muted">
        ApexPulse needs the internet for session times and results. The page comes back on its own once you are online.
      </p>
      <Button variant="secondary" onClick={() => window.location.reload()}>
        Try again
      </Button>
    </section>
  )
}
