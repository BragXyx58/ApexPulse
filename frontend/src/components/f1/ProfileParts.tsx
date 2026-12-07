import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { pageWidth } from '../layout/page'
import { ButtonLink } from '../ui/Button'
import Icon from '../ui/Icon'

export function BackLink() {
  return (
    <Link
      to="/standings"
      className="inline-flex items-center gap-1 self-start type-caption-semibold text-muted transition hover:text-fg"
    >
      <Icon name="chevron-left" size={16} />
      Standings
    </Link>
  )
}

export function Missing({ title }: { title: string }) {
  return (
    <section className={cx(pageWidth, 'flex flex-col items-start gap-4 py-24')}>
      <h1 className="type-display-l text-fg">{title}</h1>
      <p className="type-body text-muted">Pick someone from the current standings.</p>
      <ButtonLink to="/standings" variant="secondary">
        Open standings
      </ButtonLink>
    </section>
  )
}
