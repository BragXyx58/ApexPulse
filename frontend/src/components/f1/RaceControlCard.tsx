import { useState } from 'react'
import { cx } from '../../lib/cx'
import { formatTime } from '../../lib/datetime'
import { isKeyMessage, messageColor } from '../../lib/f1'
import type { RaceControlMessage } from '../../types/api'

type Props = { messages: RaceControlMessage[]; start: string | null; timeZone: string }

const WARM_UP_MS = 15 * 60 * 1000

export default function RaceControlCard({ messages, start, timeZone }: Props) {
  const [all, setAll] = useState(false)
  const from = start ? Date.parse(start) - WARM_UP_MS : 0
  const key = messages.filter(
    (message) => isKeyMessage(message) && (!message.date || Date.parse(message.date) >= from),
  )
  if (!messages.length) {
    return null
  }
  const shown = all || !key.length ? messages : key

  return (
    <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-[22px]">
      <div className="flex items-center justify-between">
        <h2 className="type-heading-m text-fg">Race control</h2>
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
      <ul className={cx(all && 'max-h-[560px] overflow-y-auto pr-1')}>
        {shown.map((message, index) => (
          <li key={`${message.date}-${index}`} className="flex gap-3 border-t border-line py-2.5 first:border-t-0">
            <div className="flex w-11 shrink-0 flex-col">
              <span className="type-mono-xs-bold text-fg">{message.lap ? `L${message.lap}` : '–'}</span>
              {message.date && <span className="type-mono-xs text-muted">{formatTime(message.date, timeZone)}</span>}
            </div>
            <span
              className="mt-1 size-2.5 shrink-0 rounded-[3px]"
              style={{ backgroundColor: messageColor(message) }}
            />
            <span className="type-mono-xs text-fg">{message.message}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
