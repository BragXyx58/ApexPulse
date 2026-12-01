import { cx } from '../../lib/cx'
import { countdown } from '../../lib/datetime'

type Props = { target: string; now: number; size?: 'l' | 's'; className?: string }

export default function Countdown({ target, now, size = 's', className }: Props) {
  const parts = countdown(Date.parse(target) - now)
  const cells = [
    { value: parts.days, unit: 'days' },
    { value: parts.hours, unit: size === 'l' ? 'hours' : 'hrs' },
    { value: parts.minutes, unit: 'min' },
    { value: parts.seconds, unit: 'sec' },
  ]

  return (
    <div className={cx('flex gap-1.5', size === 'l' && 'gap-2', className)} role="timer" aria-live="off">
      {cells.map((cell) => (
        <div
          key={cell.unit}
          className={cx(
            'flex flex-col items-center bg-black/32',
            size === 'l' ? 'w-[68px] rounded-xl px-2.5 py-2' : 'min-w-[70px] flex-1 rounded-[10px] py-1.5 lg:flex-none',
          )}
        >
          <span className={cx('text-[#f4f5f7]', size === 'l' ? 'type-mono-countdown' : 'type-mono-l')}>
            {cell.value}
          </span>
          <span className="type-caption-s text-[#b9bec8]">{cell.unit}</span>
        </div>
      ))}
    </div>
  )
}
