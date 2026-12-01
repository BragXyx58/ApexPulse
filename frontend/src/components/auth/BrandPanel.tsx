import Logo from '../ui/Logo'

const series = [
  { name: 'Formula 1', dot: 'bg-series-f1' },
  { name: 'MotoGP', dot: 'bg-series-motogp' },
  { name: 'WEC', dot: 'bg-series-wec' },
  { name: 'WorldSBK', dot: 'bg-series-wsbk' },
  { name: 'DTM', dot: 'bg-series-dtm' },
  { name: 'IMSA', dot: 'bg-series-imsa' },
  { name: 'IndyCar', dot: 'bg-series-indycar' },
  { name: 'GT World Challenge', dot: 'bg-series-gtwc' },
]

const stripes = [
  { d: 'M403.33 0H625.56L314.44 1000H92.22Z', opacity: 0.9 },
  { d: 'M670 0H736.67L425.56 1000H358.89Z', opacity: 0.5 },
  { d: 'M758.89 0H785.56L474.44 1000H447.78Z', opacity: 0.3 },
]

export default function BrandPanel() {
  return (
    <aside className="sticky top-0 hidden h-dvh shrink-0 flex-col justify-between overflow-hidden bg-[#0b0c10] px-12 py-8 text-[#f4f5f7] lg:flex lg:w-[44%] xl:w-[51.4%]">
      <svg
        viewBox="0 0 740 1000"
        preserveAspectRatio="xMinYMid slice"
        aria-hidden="true"
        className="absolute inset-0 size-full"
      >
        {stripes.map((stripe) => (
          <path key={stripe.d} d={stripe.d} fill="#ff4d1f" opacity={stripe.opacity} />
        ))}
      </svg>
      <Logo className="relative" />
      <div className="relative flex w-full max-w-[440px] flex-col gap-[18px] rounded-[22px] border border-white/16 bg-[#0b0c10]/38 p-6 backdrop-blur-[18px]">
        <p className="type-display-l">Eight series, one calendar.</p>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
          {series.map((item) => (
            <li key={item.name} className="flex items-center gap-2 type-body-s">
              <span className={`size-2 shrink-0 rounded-full ${item.dot}`} />
              {item.name}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}
