import type { ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { cx } from '../../lib/cx'
import Icon from '../ui/Icon'
import { LogoMark } from '../ui/Logo'
import BrandPanel from './BrandPanel'

type Props = {
  title: string
  subtitle: string
  mobileTitle: string
  tabs?: boolean
  footer?: ReactNode
  children: ReactNode
}

const authTabs = [
  { to: '/sign-in', label: 'Sign in' },
  { to: '/sign-up', label: 'Sign up' },
]

function MobileHero({ title }: { title: string }) {
  const navigate = useNavigate()

  const back = () => {
    if ((window.history.state?.idx ?? 0) > 0) {
      navigate(-1)
    } else {
      navigate('/')
    }
  }

  return (
    <div className="relative h-[230px] overflow-hidden bg-[#0b0c10] text-[#f4f5f7] lg:hidden">
      <svg viewBox="0 0 390 230" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
        <path d="M210 0H330L230 230H110Z" fill="#ff4d1f" opacity={0.9} />
        <path d="M350 0H386L286 230H250Z" fill="#ff4d1f" opacity={0.5} />
      </svg>
      <button
        type="button"
        onClick={back}
        aria-label="Back"
        className="absolute top-2 left-2 inline-flex size-11 items-center justify-center rounded-xl bg-[#0b0c10]/35 backdrop-blur-[12px]"
      >
        <Icon name="chevron-left" size={22} />
      </button>
      <div className="absolute bottom-10 left-5 flex flex-col gap-2.5 pr-5">
        <LogoMark size={34} />
        <h1 className="type-display-m">{title}</h1>
      </div>
    </div>
  )
}

function Tabs() {
  return (
    <nav aria-label="Account" className="flex h-12 rounded-xl bg-surface-2 p-[3px] lg:hidden">
      {authTabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          replace
          className={({ isActive }) =>
            cx(
              'flex flex-1 items-center justify-center rounded-[9px] type-body-s-semibold text-fg transition',
              isActive && 'bg-surface',
            )
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}

export default function AuthLayout({ title, subtitle, mobileTitle, tabs = false, footer, children }: Props) {
  return (
    <div className="flex min-h-dvh bg-page">
      <BrandPanel />
      <main className="flex flex-1 flex-col lg:items-center lg:justify-center lg:px-12 lg:py-10">
        <MobileHero title={mobileTitle} />
        <div className="relative -mt-[18px] flex flex-1 flex-col rounded-t-3xl bg-page px-5 pt-5 pb-8 lg:mt-0 lg:w-full lg:max-w-[420px] lg:flex-none lg:rounded-none lg:p-0">
          {tabs && <Tabs />}
          <div className={cx('flex-col gap-1.5', tabs ? 'hidden lg:flex' : 'flex')}>
            <h1 className="hidden type-display-title text-fg lg:block">{title}</h1>
            <p className="type-body text-muted">{subtitle}</p>
          </div>
          {children}
          {footer && (
            <p className={cx('items-center justify-center gap-1 pt-5 type-body-s text-muted lg:pt-[22px]', tabs ? 'hidden lg:flex' : 'flex')}>
              {footer}
            </p>
          )}
        </div>
      </main>
    </div>
  )
}
