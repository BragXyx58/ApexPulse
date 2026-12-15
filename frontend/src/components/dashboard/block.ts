import type { DashboardKind } from '../../types/api'

export type LayoutItem = { kind: DashboardKind; is_visible: boolean }

export const blockNames: Record<DashboardKind, string> = {
  NEXT_SESSION: 'Next session',
  LATEST_REPORT: 'Latest report',
  FAV_DRIVERS: 'My drivers',
  RIVALRY: 'Rivalry',
}

export const block = 'flex flex-col rounded-[18px] border border-line bg-surface p-4 lg:rounded-[22px] lg:p-5'

export const bareBlock =
  'flex flex-col gap-3 lg:gap-3.5 lg:rounded-[22px] lg:border lg:border-line lg:bg-surface lg:p-5'

export const innerCard = 'flex flex-col gap-3.5 rounded-[18px] border border-line bg-surface p-4 lg:contents'

export const blockLink = 'type-caption-semibold text-accent-text transition hover:opacity-80 lg:type-body-s-semibold'
