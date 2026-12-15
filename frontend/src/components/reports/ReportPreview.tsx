import { cx } from '../../lib/cx'
import { mixColor, reportPages } from '../../lib/reports'
import { textOn } from '../../lib/team'
import type { Theme } from '../../theme/context'

type Props = {
  name: string
  theme: Theme
  accent: string
  marked?: boolean
  dated?: boolean
  className?: string
}

const podium = ['#3671c6', '#ff8000', '#27f4d2']
const rows = [62, 54, 58, 49, 55, 47, 52, 44, 50, 46]
const markedRows = new Set([1, 4])

export default function ReportPreview({ name, theme, accent, marked = false, dated = true, className }: Props) {
  const colors = reportPages[theme]
  const onAccent = textOn(accent)
  const mark = mixColor(accent, colors.page, 0.16)

  return (
    <div
      aria-hidden="true"
      className={cx(
        'relative aspect-[210/297] overflow-hidden rounded-[10px] border border-line shadow-[0_10px_30px_rgb(0_0_0/0.18)] select-none [container-type:inline-size]',
        className,
      )}
      style={{ background: colors.page, color: colors.ink }}
    >
      <div className="flex flex-col gap-[3cqw] p-[7cqw]">
        <div
          className="flex flex-col gap-[2cqw] rounded-[4cqw] p-[5cqw]"
          style={{ background: accent, color: onAccent }}
        >
          <span className="flex items-center justify-between gap-[2cqw]">
            <span className="text-[4.2cqw] leading-none font-semibold">ApexPulse</span>
            {dated && <span className="h-[1.4cqw] w-1/3 rounded-full opacity-60" style={{ background: onAccent }} />}
          </span>
          <span className="pt-[4cqw] text-[8cqw] leading-[1.05] font-bold">{name}</span>
          <span className="h-[1.6cqw] w-1/2 rounded-full opacity-60" style={{ background: onAccent }} />
        </div>
        <div className="grid grid-cols-4 gap-[2cqw]">
          {[0, 1, 2, 3].map((item) => (
            <span key={item} className="h-[7cqw] rounded-[2cqw]" style={{ background: colors.surface }} />
          ))}
        </div>
        <div className="grid grid-cols-3 gap-[2cqw]">
          {podium.map((color) => (
            <span
              key={color}
              className="h-[13cqw] rounded-[2cqw] border-t-[1cqw]"
              style={{ background: colors.surface, borderColor: color }}
            />
          ))}
        </div>
        <span className="mt-[2cqw] h-[2.4cqw] w-2/5 rounded-full" style={{ background: colors.ink }} />
        <div className="flex flex-col">
          {rows.map((width, index) => (
            <span
              key={index}
              className="flex h-[5cqw] items-center gap-[2cqw] border-b px-[1.5cqw]"
              style={{
                borderColor: colors.line,
                background: marked && markedRows.has(index) ? mark : undefined,
              }}
            >
              <span className="h-[1.4cqw] w-[4cqw] rounded-full" style={{ background: colors.ink }} />
              <span
                className="h-[1.4cqw] rounded-full"
                style={{ width: `${width}%`, background: colors.muted, opacity: 0.6 }}
              />
            </span>
          ))}
        </div>
      </div>
      <div
        className="absolute inset-x-0 bottom-0 h-1/4"
        style={{ background: `linear-gradient(to bottom, transparent, ${colors.page})` }}
      />
    </div>
  )
}
