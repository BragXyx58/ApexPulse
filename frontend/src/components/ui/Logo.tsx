import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'

export function LogoMark({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" fill="none" aria-hidden="true" className={className}>
      <rect width="30" height="30" rx="9" className="fill-accent" />
      <path
        d="M5 16H10L12.5 9L16 22L19 12L21 16H25"
        className="stroke-on-accent"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

type Props = { compact?: boolean; className?: string }

export default function Logo({ compact, className }: Props) {
  return (
    <Link to="/" aria-label="ApexPulse home" className={cx('inline-flex shrink-0 items-center', compact ? 'gap-2' : 'gap-2.5', className)}>
      <LogoMark size={compact ? 26 : 30} />
      <span className={compact ? 'font-display text-[15px] leading-[1.2] font-semibold tracking-[-0.01em]' : 'type-logo'}>
        ApexPulse
      </span>
    </Link>
  )
}
