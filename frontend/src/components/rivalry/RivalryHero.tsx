import { cx } from '../../lib/cx'
import { formatPoints, teamName } from '../../lib/f1'
import { sideCode } from '../../lib/rivalry'
import type { Rivalry, RivalrySide } from '../../types/api'
import RivalryPicker, { type Option } from './RivalryPicker'

export type QuickPick = { id: string; label: string }

type Props = {
  rivalry: Rivalry | null
  kind: Rivalry['kind']
  options: Option[]
  a: string
  b: string | null
  colors: [string, string]
  quickPicks: QuickPick[]
  onPick: (side: 'a' | 'b', id: string) => void
}

const DARK = '#0b0c10'

function meta(side: RivalrySide | undefined) {
  if (!side) {
    return ''
  }
  const place = side.position ? `P${side.position} in the championship` : 'not in the standings yet'
  if (side.driver) {
    return side.constructor ? `${teamName(side.constructor)}, ${place}` : place
  }
  return `${place}, ${formatPoints(side.points)} pts`
}

export default function RivalryHero({ rivalry, kind, options, a, b, colors, quickPicks, onPick }: Props) {
  const noun = kind === 'drivers' ? 'Driver' : 'Team'
  const tint = colors.map((color) => `color-mix(in srgb, ${color} 34%, ${DARK})`)
  const big = kind === 'drivers' ? 'type-display-hero lg:type-display-2xl' : 'type-display-l lg:type-display-xl'
  const points = rivalry?.head_to_head.points

  return (
    <section
      className="relative grid gap-6 rounded-[22px] p-5 text-[#f4f5f7] lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:rounded-[28px] lg:p-7"
      style={{
        background: `linear-gradient(110deg, ${tint[0]} 0 46%, #16171c 46% 52%, ${tint[1]} 52% 100%)`,
      }}
    >
      <div className="flex min-w-0 flex-col items-start gap-2 lg:self-start">
        <span className="type-caption text-[#d5d8de]">{noun} A</span>
        <RivalryPicker
          label={`${noun} A`}
          value={a}
          options={options}
          onChange={(id) => onPick('a', id)}
          align="start"
        />
        <span className={cx('mt-1 truncate', big)}>{rivalry ? sideCode(rivalry.a) : '…'}</span>
        <span className="type-body-s text-[#d5d8de]">{meta(rivalry?.a)}</span>
        {quickPicks.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="type-caption-s text-[#d5d8de]">Quick pick</span>
            {quickPicks.map((pick) => (
              <button
                key={pick.label}
                type="button"
                aria-pressed={pick.id === b}
                onClick={() => onPick('b', pick.id)}
                className={cx(
                  'h-8 rounded-full border px-3 type-caption-s-bold transition',
                  pick.id === b ? 'border-white/40 bg-white/18' : 'border-white/16 hover:bg-white/10',
                )}
              >
                {pick.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-1 justify-self-center rounded-[18px] border border-white/14 bg-white/8 px-6 py-3.5 backdrop-blur-[14px]">
        <span className="type-caption-s text-[#d5d8de]">Points</span>
        <span className="type-mono-display whitespace-nowrap">
          {points ? formatPoints(points[0]) : '–'}
          <span className="px-2 text-white/50">:</span>
          {points ? formatPoints(points[1]) : '–'}
        </span>
      </div>

      <div className="flex min-w-0 flex-col items-start gap-2 lg:items-end lg:self-start lg:text-right">
        <span className="type-caption text-[#d5d8de]">{noun} B</span>
        <RivalryPicker
          label={`${noun} B`}
          value={b}
          options={options}
          onChange={(id) => onPick('b', id)}
          align="end"
          placeholder="Team-mate"
        />
        <span className={cx('mt-1 max-w-full truncate', big)}>{rivalry ? sideCode(rivalry.b) : '…'}</span>
        <span className="type-body-s text-[#d5d8de]">{meta(rivalry?.b)}</span>
      </div>
    </section>
  )
}
