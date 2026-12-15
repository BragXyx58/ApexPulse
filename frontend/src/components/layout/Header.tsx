import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { cx } from '../../lib/cx'
import { displayName } from '../../lib/user'
import { useTheme } from '../../theme/useTheme'
import Avatar from '../ui/Avatar'
import Badge from '../ui/Badge'
import { ButtonLink } from '../ui/Button'
import IconButton from '../ui/IconButton'
import Logo from '../ui/Logo'
import { guestNav, memberNav } from './navigation'
import { pageWidth } from './page'

export default function Header() {
  const { user } = useAuth()
  const { theme, toggle } = useTheme()
  const navigate = useNavigate()
  const items = user ? memberNav.filter((item) => user.is_premium || !item.premiumOnly) : guestNav

  return (
    <header className="sticky top-0 z-40 hidden border-b border-line-glass bg-glass backdrop-blur-[18px] lg:block">
      <div className={cx(pageWidth, 'flex h-16 items-center gap-5')}>
        <Logo />
        <nav aria-label="Main" className="flex flex-1 items-center gap-0.5">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cx(
                  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 transition',
                  isActive ? 'bg-surface-2 type-body-s-semibold text-fg' : 'type-body-s-medium text-muted hover:text-fg',
                )
              }
            >
              {item.label}
              {item.premium && !user?.is_premium && <Badge />}
            </NavLink>
          ))}
        </nav>
        {user ? (
          <div className="flex items-center gap-2">
            <IconButton icon="search" label="Search" onClick={() => navigate('/search')} />
            <IconButton
              icon={theme === 'dark' ? 'sun' : 'moon'}
              label={theme === 'dark' ? 'Light theme' : 'Dark theme'}
              onClick={toggle}
            />
            <Link to="/settings" aria-label="Profile and settings" className="rounded-full">
              <Avatar name={displayName(user)} premium={user.is_premium} />
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <ButtonLink to="/sign-in" variant="ghost">
              Sign in
            </ButtonLink>
            <ButtonLink to="/sign-up">Create account</ButtonLink>
          </div>
        )}
      </div>
    </header>
  )
}
