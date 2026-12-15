type Props = { values: number[]; color: string; label: string }

const WIDTH = 200
const HEIGHT = 50
const PAD = 4

export default function Sparkline({ values, color, label }: Props) {
  if (values.length < 2) {
    return <div className="h-[50px]" />
  }
  const max = Math.max(...values, 1)
  const step = (WIDTH - PAD * 2) / (values.length - 1)
  const points = values.map((value, index) => [PAD + index * step, HEIGHT - PAD - (value / max) * (HEIGHT - PAD * 2)])
  const line = points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const [lastX, lastY] = points[points.length - 1]

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="mx-auto h-[50px] w-full max-w-[200px]"
      role="img"
      aria-label={label}
    >
      <path d={`${line} L${lastX.toFixed(1)} ${HEIGHT} L${PAD} ${HEIGHT}Z`} fill={color} opacity={0.18} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lastX} cy={lastY} r={3} fill={color} />
    </svg>
  )
}
