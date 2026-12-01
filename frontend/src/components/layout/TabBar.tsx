import { NavLink } from 'react-router-dom'
import { cx } from '../../lib/cx'
import Icon from '../ui/Icon'
import { tabs } from './navigation'

export default function TabBar() {
  return (
    <nav
      aria-label="Tabs"
      className="fixed inset-x-3 bottom-[calc(20px+env(safe-area-inset-bottom))] z-40 flex rounded-[22px] border border-tab-bar-line bg-tab-bar p-1.5 shadow-[0_10px_30px_rgb(0_0_0/0.18)] backdrop-blur-[20px] lg:hidden"
    >
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.to === '/'}
          className={({ isActive }) =>
            cx(
              'flex h-13 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl type-label transition',
              isActive ? 'bg-tint text-accent-text' : 'text-muted',
            )
          }
        >
          <Icon name={tab.icon} size={22} />
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}
