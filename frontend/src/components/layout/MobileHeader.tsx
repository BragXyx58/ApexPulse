import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { cx } from '../../lib/cx'
import { displayName } from '../../lib/user'
import Icon from '../ui/Icon'
import Logo from '../ui/Logo'

type Props = { overlay?: boolean }

export default function MobileHeader({ overlay = false }: Props) {
  const { user } = useAuth()

  return (
    <header
      className={cx(
        'top-0 z-40 flex h-15 items-center justify-between border-b pr-3 pl-4 backdrop-blur-[16px] lg:hidden',
        overlay
          ? 'absolute inset-x-0 border-white/10 bg-[#0b0c10]/35 text-[#f4f5f7]'
          : 'sticky border-line-glass bg-glass text-fg',
      )}
      data-theme={overlay ? 'dark' : undefined}
    >
      <Logo compact />
      {user ? (
        <div className="flex items-center gap-1">
          <Link to="/search" aria-label="Search" className="inline-flex size-11 items-center justify-center">
            <Icon name="search" size={20} />
          </Link>
          <Link
            to="/settings"
            aria-label="Profile and settings"
            className={cx(
              'inline-flex size-9 items-center justify-center rounded-full type-caption-semibold uppercase',
              overlay ? 'bg-white/14' : 'border border-line bg-surface-2',
            )}
          >
            {displayName(user).charAt(0)}
          </Link>
        </div>
      ) : (
        <Link
          to="/sign-in"
          className={cx(
            'inline-flex h-10 items-center rounded-xl px-3.5 type-body-s-semibold',
            overlay ? 'bg-white/14' : 'border border-line',
          )}
        >
          Sign in
        </Link>
      )}
    </header>
  )
}
