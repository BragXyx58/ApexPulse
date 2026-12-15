import type { IconName } from '../ui/Icon'

export type NavLinkItem = { to: string; label: string; premium?: boolean; premiumOnly?: boolean }

export const guestNav: NavLinkItem[] = [
  { to: '/calendar', label: 'Calendar' },
  { to: '/pricing', label: 'Pricing' },
]

export const memberNav: NavLinkItem[] = [
  { to: '/calendar', label: 'Calendar' },
  { to: '/results', label: 'Results' },
  { to: '/standings', label: 'Standings' },
  { to: '/analytics', label: 'Analytics', premium: true },
  { to: '/rivalry', label: 'Rivalry', premium: true },
  { to: '/reports', label: 'Reports', premium: true },
  { to: '/', label: 'Dashboard', premiumOnly: true },
]

export const tabs: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/calendar', label: 'Calendar', icon: 'calendar' },
  { to: '/results', label: 'Results', icon: 'flag' },
  { to: '/settings', label: 'Profile', icon: 'user' },
]
