import { cx } from '../../lib/cx'

export type Role = 'guest' | 'free' | 'premium' | 'admin'

const styles: Record<Role, string> = {
  guest: 'bg-[#e6e8ec] text-[#2b2f36]',
  free: 'bg-[#dcebff] text-[#0b3f86]',
  premium: 'bg-[#ffe3d9] text-[#8a2306]',
  admin: 'bg-[#1d2027] text-[#f1f2f4]',
}

export default function RoleBadge({ role }: { role: Role }) {
  return (
    <span className={cx('inline-flex items-center rounded-md px-[7px] py-0.5 type-label capitalize', styles[role])}>
      {role}
    </span>
  )
}
