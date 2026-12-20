import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { cx } from '../../lib/cx'
import { legalPages } from '../../lib/legal'
import Logo from '../ui/Logo'
import { pageWidth } from './page'

type FooterLink = { to: string; label: string; guest?: boolean }

const columns: { title: string; links: FooterLink[] }[] = [
  {
    title: 'Site',
    links: [
      { to: '/calendar', label: 'Calendar' },
      { to: '/results', label: 'Results' },
      { to: '/standings', label: 'Standings' },
      { to: '/pricing', label: 'Pricing' },
    ],
  },
  {
    title: 'Account',
    links: [
      { to: '/sign-in', label: 'Sign in', guest: true },
      { to: '/sign-up', label: 'Create account', guest: true },
      { to: '/settings', label: 'Profile' },
    ],
  },
]

const stripeGaps = [
  { left: '68.06%', width: '11.11%' },
  { left: '79.86%', width: '2.78%' },
  { left: '83.33%', width: '0.97%' },
]

export default function Footer() {
  const { user } = useAuth()

  return (
    <footer className="mt-6 bg-footer lg:mt-0">
      <div className="relative h-1.5 bg-accent" aria-hidden="true">
        {stripeGaps.map((gap) => (
          <span key={gap.left} className="absolute inset-y-0 bg-footer" style={gap} />
        ))}
      </div>
      <div className={cx(pageWidth, 'flex flex-col gap-8 pt-10 pb-7 lg:flex-row lg:gap-12')}>
        <div className="flex flex-col gap-3.5 lg:w-[421px]">
          <Logo />
          <p className="max-w-[340px] type-body-s text-footer-muted">
            Session times for F1, WEC, MotoGP, WSBK, DTM, IMSA, IndyCar and GT World Challenge Europe in one calendar.
          </p>
        </div>
        <div className="flex gap-12">
          {columns.map((column) => (
            <div key={column.title} className="flex flex-1 flex-col gap-3 lg:w-[210px] lg:flex-none">
              <h2 className="type-body-s-semibold text-fg">{column.title}</h2>
              <ul className="flex flex-col gap-2">
                {column.links.filter((link) => !(user && link.guest)).map((link) => (
                  <li key={link.to}>
                    <Link to={link.to} className="type-body-s text-footer-muted transition hover:text-fg">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div
        className={cx(
          pageWidth,
          'flex flex-col gap-3 border-t border-line-footer pt-[18px] pb-7 lg:flex-row-reverse lg:items-center lg:justify-between',
        )}
      >
        <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-2 lg:gap-x-6">
          {legalPages.map((page) => (
            <Link key={page.to} to={page.to} className="type-caption text-footer-muted transition hover:text-fg">
              {page.title}
            </Link>
          ))}
        </nav>
        <p className="type-caption text-footer-muted">© {new Date().getFullYear()} ApexPulse</p>
      </div>
    </footer>
  )
}
