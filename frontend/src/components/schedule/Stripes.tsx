import { cx } from '../../lib/cx'

type Props = {
  viewBox: string
  stripes: { d: string; opacity?: number }[]
  preserve?: string
  className?: string
}

export default function Stripes({ viewBox, stripes, preserve = 'xMaxYMin slice', className }: Props) {
  return (
    <svg viewBox={viewBox} preserveAspectRatio={preserve} aria-hidden="true" className={cx('absolute', className)}>
      {stripes.map((stripe) => (
        <path key={stripe.d} d={stripe.d} fill="#ff4d1f" opacity={stripe.opacity} />
      ))}
    </svg>
  )
}
