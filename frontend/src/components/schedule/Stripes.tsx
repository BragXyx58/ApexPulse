import { cx } from '../../lib/cx'

type Props = {
  viewBox: string
  stripes: { d: string; opacity?: number }[]
  preserve?: string
  color?: string
  className?: string
}

export default function Stripes({
  viewBox,
  stripes,
  preserve = 'xMaxYMin slice',
  color = 'var(--team, #ff4d1f)',
  className,
}: Props) {
  return (
    <svg viewBox={viewBox} preserveAspectRatio={preserve} aria-hidden="true" className={cx('absolute', className)}>
      {stripes.map((stripe) => (
        <path key={stripe.d} d={stripe.d} style={{ fill: color }} opacity={stripe.opacity} />
      ))}
    </svg>
  )
}
