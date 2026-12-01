import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { cx } from '../../lib/cx'
import Icon from './Icon'

export type ComboboxOption = {
  value: string
  label: string
  hint?: string
  keywords?: string
}

type Props = {
  label: string
  options: ComboboxOption[]
  value: string
  onChange: (value: string) => void
  error?: string
  placeholder?: string
  className?: string
}

const LIMIT = 80

const OFFSET = /^(utc|gmt)[+-]\d/

function normalize(text: string) {
  return text.toLowerCase().replace(/[_/]+/g, ' ').trim()
}

function matchesWord(option: ComboboxOption, haystack: string, word: string) {
  if (OFFSET.test(word)) {
    const hint = (option.hint ?? '').toLowerCase().replace('gmt', 'utc')
    const offset = word.replace('gmt', 'utc')
    return hint === offset || hint.startsWith(`${offset}:`)
  }
  return haystack.includes(word)
}

export default function ComboboxField({ label, options, value, onChange, error, placeholder, className }: Props) {
  const id = useId()
  const listId = `${id}-list`
  const errorId = `${id}-error`
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  const selected = options.find((option) => option.value === value)

  const matches = useMemo(() => {
    const words = normalize(query).split(' ').filter(Boolean)
    if (!words.length) {
      return options
    }
    return options.filter((option) => {
      const haystack = normalize(`${option.value} ${option.label} ${option.hint ?? ''} ${option.keywords ?? ''}`)
      return words.every((word) => matchesWord(option, haystack, word))
    })
  }, [options, query])

  const visible = matches.slice(0, LIMIT)

  useEffect(() => {
    if (!open) {
      return
    }
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [open])

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const openList = () => {
    const index = options.findIndex((option) => option.value === value)
    setActive(Math.max(index, 0))
    setOpen(true)
  }

  const pick = (option: ComboboxOption) => {
    onChange(option.value)
    setOpen(false)
    setQuery('')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        openList()
        return
      }
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((current) => Math.min(Math.max(current + step, 0), visible.length - 1))
    } else if (event.key === 'Enter' && open) {
      event.preventDefault()
      if (visible[active]) {
        pick(visible[active])
      }
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
      setQuery('')
    }
  }

  return (
    <div ref={rootRef} className={cx('relative flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="type-body-s-semibold text-fg">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && visible[active] ? `${id}-${active}` : undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          value={open ? query : (selected?.label ?? value)}
          placeholder={open ? (selected?.label ?? placeholder) : placeholder}
          onFocus={openList}
          onClick={() => !open && openList()}
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(0)
            setOpen(true)
          }}
          onKeyDown={onKeyDown}
          className={cx(
            'h-12 w-full rounded-xl border bg-surface pr-10 pl-3.5 type-body text-fg placeholder:text-[#8a909b] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent',
            error ? 'border-accent' : 'border-line',
          )}
        />
        <Icon
          name={open ? 'search' : 'chevron-down'}
          size={18}
          className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-muted"
        />
      </div>
      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-[0_12px_32px_rgba(17,19,23,0.14)]"
        >
          {visible.map((option, index) => (
            <li
              key={option.value}
              id={`${id}-${index}`}
              data-index={index}
              role="option"
              aria-selected={option.value === value}
              onPointerDown={(event) => event.preventDefault()}
              onPointerEnter={() => setActive(index)}
              onClick={() => pick(option)}
              className={cx(
                'flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2',
                index === active && 'bg-surface-2',
              )}
            >
              <span
                className={cx('truncate text-fg', option.value === value ? 'type-body-s-semibold' : 'type-body-s')}
              >
                {option.label}
              </span>
              {option.hint && <span className="shrink-0 type-mono-xs text-muted">{option.hint}</span>}
            </li>
          ))}
          {!visible.length && <li className="px-2.5 py-2 type-body-s text-muted">Nothing found</li>}
          {matches.length > LIMIT && (
            <li className="px-2.5 py-2 type-caption text-muted">Keep typing to see more</li>
          )}
        </ul>
      )}
      {error && (
        <p id={errorId} className="type-caption text-accent-text">
          {error}
        </p>
      )}
    </div>
  )
}
