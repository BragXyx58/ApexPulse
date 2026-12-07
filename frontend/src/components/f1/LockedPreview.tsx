import { cx } from '../../lib/cx'
import { ButtonLink } from '../ui/Button'
import Icon from '../ui/Icon'

const colors = [
  '#4781d7',
  '#e8002d',
  '#00d7b6',
  '#e8002d',
  '#f47600',
  '#00d7b6',
  '#6c98ff',
  '#f50537',
  '#4781d7',
  '#9c9fa2',
]
const widths = [118, 112, 104, 108, 98, 116, 92, 124, 100, 110]
const bars = [100, 69, 68, 66, 64, 58, 38, 28, 22, 11]

type Props = { className?: string }

export default function LockedPreview({ className }: Props) {
  return (
    <section
      className={cx(
        'relative overflow-hidden rounded-[22px] border border-line bg-surface lg:rounded-[28px]',
        className,
      )}
    >
      <div aria-hidden="true" className="grid gap-8 p-5 blur-[5px] select-none lg:grid-cols-[1.6fr_1fr] lg:p-6">
        <div className="flex flex-col">
          <span className="mb-3 h-5 w-56 rounded bg-surface-2" />
          {colors.map((color, index) => (
            <div key={index} className="flex items-center gap-3 border-t border-line py-2.5">
              <span className="w-5 type-mono-s text-muted">{index + 1}</span>
              <span className="h-5 w-1 rounded-sm" style={{ backgroundColor: color }} />
              <span className="h-3 rounded bg-surface-2" style={{ width: widths[index] }} />
              <span className="ml-auto h-3 w-16 rounded bg-surface-2" />
            </div>
          ))}
        </div>
        <div className="hidden flex-col gap-4 lg:flex">
          <span className="h-5 w-24 rounded bg-surface-2" />
          {bars.map((bar, index) => (
            <div key={index} className="flex flex-col gap-1.5">
              <span className="h-3 rounded bg-surface-2" style={{ width: widths[index] }} />
              <span className="h-1 rounded-full" style={{ width: `${bar}%`, backgroundColor: colors[index] }} />
            </div>
          ))}
        </div>
      </div>
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="flex max-w-[530px] flex-col items-center gap-3 rounded-[22px] border border-line-glass bg-glass px-6 py-7 text-center shadow-[0_20px_50px_rgb(0_0_0/0.12)] backdrop-blur-[18px] lg:px-10">
          <span className="flex size-12 items-center justify-center rounded-[14px] bg-tint text-accent-text">
            <Icon name="lock" size={22} />
          </span>
          <h2 className="type-display-s text-fg lg:type-display-m">F1 results open after sign-up</h2>
          <p className="type-body-s text-muted lg:type-body">
            A free account gives you race and qualifying results, both championships, driver and team pages, and up to 3
            favourite series.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <ButtonLink to="/sign-up" variant="accent" size="xl">
              Create free account
            </ButtonLink>
            <ButtonLink to="/sign-in" variant="secondary" size="xl">
              Sign in
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  )
}
