import PremiumLocked from './PremiumLocked'

const line = 'M0 150 L50 140 L100 128 L150 120 L200 98 L250 90 L300 74 L350 66 L400 48 L450 40 L500 26 L560 18'
const bars = [30, 12, 44, 26, 8, 38, 20, 34, 16, 42, 24]

export default function DriverProgressLocked({ color }: { color: string }) {
  return (
    <PremiumLocked
      className="min-h-[360px]"
      title="Points by round and career are Premium"
      text="See how the points added up round by round and every season of the driver's career."
      preview={
        <svg viewBox="0 0 560 170" className="h-[300px] w-full" preserveAspectRatio="none">
          {bars.map((height, index) => (
            <rect
              key={index}
              x={20 + index * 50}
              y={170 - height}
              width="22"
              height={height}
              rx="3"
              fill="#9aa1ad"
              opacity="0.35"
            />
          ))}
          <path d={line} fill="none" stroke={color} strokeWidth="3" />
        </svg>
      }
    />
  )
}
