import { useEffect, useId, useRef, useState } from 'react'
import { cx } from '../../lib/cx'
import Icon from '../ui/Icon'

export type Option = {
  id: string
  label: string
  code?: string
  color: string
  group?: string
  note?: string
  favourite?: boolean
}

type Props = {
  label: string
  value: string | null
  options: Option[]
  onChange: (id: string) => void
  align: 'start' | 'end'
  placeholder?: string
}

export default function RivalryPicker({ label, value, options, onChange, align, placeholder = 'Pick' }: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const listId = useId()
  const current = options.find((option) => option.id === value)
  const search = query.trim().toLowerCase()
  const shown = search
    ? options.filter((option) =>
        `${option.label} ${option.code ?? ''} ${option.group ?? ''}`.toLowerCase().includes(search),
      )
    : options
  const groups = shown.reduce<{ name: string; items: Option[] }[]>((list, option) => {
    const name = option.group ?? ''
    const group = list.find((item) => item.name === name)
    if (group) {
      group.items.push(option)
    } else {
      list.push({ name, items: [option] })
    }
    return list
  }, [])

  useEffect(() => {
    if (!open) {
      return
    }
    const outside = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const choose = (id: string) => {
    onChange(id)
    setOpen(false)
    setQuery('')
  }

  return (
    <div ref={root} className={cx('relative', align === 'end' && 'lg:self-end')}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        className="inline-flex h-10 max-w-[260px] items-center gap-2 rounded-xl border border-white/16 bg-white/10 pr-2.5 pl-3 type-body-s-semibold text-[#f4f5f7] backdrop-blur-md transition hover:bg-white/16"
      >
        {current && <span className="h-4 w-1 shrink-0 rounded-full" style={{ backgroundColor: current.color }} />}
        <span className="truncate">{current?.label ?? placeholder}</span>
        <Icon name="chevron-down" size={15} className={cx('shrink-0 transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div
          className={cx(
            'absolute top-full z-30 mt-2 flex w-[300px] text-left max-w-[calc(100vw-48px)] flex-col gap-2 rounded-[18px] border border-line bg-surface p-2 text-fg shadow-[0_18px_44px_rgb(0_0_0/0.35)]',
            align === 'end' ? 'left-0 lg:right-0 lg:left-auto' : 'left-0',
          )}
        >
          <label className="relative flex">
            <span className="sr-only">Search</span>
            <Icon
              name="search"
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search"
              autoFocus
              className="h-10 w-full rounded-xl bg-surface-2 pr-3 pl-9 type-body-s text-fg placeholder:text-muted focus:outline-none focus-visible:outline-2 focus-visible:outline-accent"
            />
          </label>
          <div id={listId} role="listbox" aria-label={label} className="scroll-area flex max-h-[340px] flex-col">
            {groups.map((group) => (
              <div key={group.name} className="flex flex-col py-1">
                {group.name && <span className="px-2.5 pt-1 pb-1 type-caption-s text-muted">{group.name}</span>}
                {group.items.map((option) => {
                  const selected = option.id === value
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => choose(option.id)}
                      className={cx(
                        'flex h-10 items-center gap-2.5 rounded-xl px-2.5 text-left transition',
                        selected ? 'bg-tint' : 'hover:bg-surface-2',
                      )}
                    >
                      <span className="h-5 w-1 shrink-0 rounded-full" style={{ backgroundColor: option.color }} />
                      {option.code && (
                        <span className="w-9 shrink-0 type-mono-xs-bold" style={{ color: option.color }}>
                          {option.code}
                        </span>
                      )}
                      <span className="flex-1 truncate type-body-s text-fg">{option.label}</span>
                      {option.favourite && <Icon name="star" size={12} className="shrink-0 text-accent-text" />}
                      {option.note && <span className="shrink-0 type-mono-xs text-muted">{option.note}</span>}
                      {selected && <Icon name="check" size={16} className="shrink-0 text-accent-text" />}
                    </button>
                  )
                })}
              </div>
            ))}
            {!shown.length && <p className="px-2.5 py-6 text-center type-caption text-muted">Nobody found.</p>}
          </div>
        </div>
      )}
    </div>
  )
}
