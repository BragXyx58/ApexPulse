import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { cx } from '../../lib/cx'
import type { SeasonsResponse } from '../../types/api'
import Icon from '../ui/Icon'

type Props = {
  season: number
  to: (season: number) => string
  className?: string
}

export default function SeasonPicker({ season, to, className }: Props) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const { data } = useApi<SeasonsResponse>('/f1/seasons/')
  const seasons = data?.seasons ?? [season]

  useEffect(() => {
    if (!open) {
      return
    }
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cx('inline-flex items-center gap-1 rounded-md hover:text-fg', open && 'text-fg', className)}
      >
        {season}
        <Icon name="chevron-down" size={14} className={cx('transition', open && 'rotate-180')} />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Season"
          className="absolute top-full left-0 z-30 mt-2 scroll-area flex max-h-72 min-w-32 flex-col rounded-xl border border-line bg-surface p-1 shadow-lg"
        >
          {seasons.map((item) => (
            <li key={item} role="option" aria-selected={item === season}>
              <Link
                to={to(item)}
                onClick={() => setOpen(false)}
                className={cx(
                  'flex h-9 items-center justify-between gap-4 rounded-lg px-3 type-body-s',
                  item === season
                    ? 'bg-surface-2 type-body-s-semibold text-fg'
                    : 'text-muted hover:bg-surface-2 hover:text-fg',
                )}
              >
                {item}
                {item === season && <Icon name="check" size={14} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
