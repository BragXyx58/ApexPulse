import { useState } from 'react'
import type { DashboardKind } from '../../types/api'
import Button from '../ui/Button'
import Checkbox from '../ui/Checkbox'
import IconButton from '../ui/IconButton'
import { blockNames, type LayoutItem } from './block'

type Props = {
  layout: LayoutItem[]
  saving: boolean
  error: string
  onSave: (layout: LayoutItem[]) => void
  onCancel: () => void
}

export default function ArrangePanel({ layout, saving, error, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(layout)

  const move = (index: number, step: number) => {
    const next = [...draft]
    const [item] = next.splice(index, 1)
    next.splice(index + step, 0, item)
    setDraft(next)
  }

  const toggle = (kind: DashboardKind) =>
    setDraft(draft.map((item) => (item.kind === kind ? { ...item, is_visible: !item.is_visible } : item)))

  return (
    <section className="flex flex-col gap-4 rounded-[22px] border border-line bg-surface p-4 lg:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="type-heading-m text-fg">Arrange blocks</h2>
        <p className="type-caption text-muted">Move blocks up or down and hide the ones you do not need.</p>
      </div>
      <ol className="flex flex-col">
        {draft.map((item, index) => (
          <li key={item.kind} className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
            <span className="w-5 type-mono-s text-muted">{index + 1}</span>
            <span className="flex-1 type-body-s-semibold text-fg">{blockNames[item.kind]}</span>
            <Checkbox checked={item.is_visible} onChange={() => toggle(item.kind)}>
              Show
            </Checkbox>
            <div className="flex gap-1.5">
              <IconButton
                icon="chevron-up"
                label={`Move ${blockNames[item.kind]} up`}
                disabled={index === 0}
                onClick={() => move(index, -1)}
                className="size-9 disabled:opacity-40"
              />
              <IconButton
                icon="chevron-down"
                label={`Move ${blockNames[item.kind]} down`}
                disabled={index === draft.length - 1}
                onClick={() => move(index, 1)}
                className="size-9 disabled:opacity-40"
              />
            </div>
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="type-caption text-accent-text">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="accent" onClick={() => onSave(draft)} disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </section>
  )
}
