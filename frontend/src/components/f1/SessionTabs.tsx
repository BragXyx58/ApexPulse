import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import type { SessionBrief } from '../../types/api'

type Props = { sessions: SessionBrief[]; active?: number; to: (session: SessionBrief) => string }

export default function SessionTabs({ sessions, active, to }: Props) {
  return (
    <nav aria-label="Sessions" className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <div className="inline-flex rounded-[14px] bg-surface-2 p-1">
        {sessions.map((session) => (
          <Link
            key={session.id}
            to={to(session)}
            replace
            aria-current={session.id === active ? 'page' : undefined}
            className={cx(
              'inline-flex h-10 items-center rounded-[10px] px-4 whitespace-nowrap transition',
              session.id === active
                ? 'bg-surface type-body-s-semibold text-fg shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
                : 'type-body-s-medium text-muted hover:text-fg',
            )}
          >
            {session.name}
          </Link>
        ))}
      </div>
    </nav>
  )
}
