import { useState } from 'react'
import { cx } from '../../lib/cx'
import { formatTime } from '../../lib/datetime'
import { isKeyMessage, messageColor } from '../../lib/f1'
import type { RaceControlMessage } from '../../types/api'

type Props = { messages: RaceControlMessage[]; start: string | null; timeZone: string; wide?: boolean }

const WARM_UP_MS = 15 * 60 * 1000

export default function RaceControlCard({ messages, start, timeZone, wide = false }: Props) {
  const [all, setAll] = useState(false)
  const from = start ? Date.parse(start) - WARM_UP_MS : 0
  const recent = messages.filter(
    (message) => isKeyMessage(message) && (!message.date || Date.parse(message.date) >= from),
  )
  const chequered = recent.some((message) => message.flag === 'CHEQUERED')
  const key = recent.filter(
    (message) => !chequered || message.category !== 'SessionStatus' || !message.message.includes('FINISHED'),
  )
  if (!messages.length) {
    return null
  }
  const shown = all || !key.length ? messages : key

  return (
    <section
      className={cx(
        'flex flex-col gap-3 border border-line bg-surface',
        wide ? 'rounded-[18px] p-3.5 lg:rounded-[22px] lg:p-6' : 'rounded-[22px] p-[22px]',
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className={wide ? 'type-heading-m text-fg lg:type-heading-l' : 'type-heading-m text-fg'}>Race control</h2>
        {wide && (
          <span className="ml-auto hidden type-caption text-muted md:block">
            Flags, safety car and stewards' decisions
          </span>
        )}
        {key.length > 0 && key.length < messages.length && (
          <button
            type="button"
            onClick={() => setAll(!all)}
            aria-pressed={all}
            className="type-caption-semibold text-accent-text transition hover:opacity-80"
          >
            {all ? 'Key messages' : `Show all ${messages.length}`}
          </button>
        )}
      </div>
      <ul className={cx(wide && 'grid gap-x-8 md:grid-cols-2', all && 'scroll-area max-h-[560px] pr-2')}>
        {shown.map((message, index) => (
          <li
            key={`${message.date}-${index}`}
            className={cx('flex gap-3 border-t border-line py-2.5', !wide && 'first:border-t-0')}
          >
            {wide && (
              <span className="w-1 shrink-0 rounded-sm" style={{ backgroundColor: messageColor(message) }} />
            )}
            <div className={cx('flex shrink-0 flex-col', wide ? 'w-16' : 'w-11')}>
              <span className="type-mono-xs-bold text-fg">
                {message.lap ? `${wide ? 'Lap ' : 'L'}${message.lap}` : '–'}
              </span>
              {message.date && <span className="type-mono-xs text-muted">{formatTime(message.date, timeZone)}</span>}
            </div>
            {!wide && (
              <span
                className="mt-1 size-2.5 shrink-0 rounded-[3px]"
                style={{ backgroundColor: messageColor(message) }}
              />
            )}
            <span className="type-mono-xs text-fg">{message.message}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
