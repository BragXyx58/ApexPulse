import { useState } from 'react'
import { pageWidth } from '../components/layout/page'
import Avatar from '../components/ui/Avatar'
import Badge from '../components/ui/Badge'
import Button, { type ButtonSize, type ButtonVariant } from '../components/ui/Button'
import Icon, { type IconName } from '../components/ui/Icon'
import IconButton from '../components/ui/IconButton'
import Logo from '../components/ui/Logo'
import RoleBadge from '../components/ui/RoleBadge'
import SegmentedControl from '../components/ui/SegmentedControl'
import SeriesChip from '../components/ui/SeriesChip'
import SeriesTag from '../components/ui/SeriesTag'
import TextField from '../components/ui/TextField'
import { cx } from '../lib/cx'

const buttons: [ButtonVariant, ButtonSize][] = [
  ['primary', 'm'],
  ['primary', 'l'],
  ['primary', 'xl'],
  ['secondary', 'm'],
  ['secondary', 'xl'],
  ['ghost', 'm'],
  ['accent', 'l'],
  ['accent', 'xl'],
]

const icons: IconName[] = [
  'search', 'moon', 'sun', 'trophy', 'chevron-left', 'chevron-right', 'chevron-down', 'lock',
  'check', 'download', 'star', 'menu', 'home', 'calendar', 'flag', 'user',
]

function Panel({ theme }: { theme: 'light' | 'dark' }) {
  const [view, setView] = useState<'list' | 'month'>('list')

  return (
    <div data-theme={theme} className="flex flex-col gap-8 rounded-[20px] border border-line bg-page p-6 text-fg">
      <div className="flex items-center justify-between">
        <Logo />
        <span className="type-caption text-muted">{theme}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {buttons.map(([variant, size]) => (
          <Button key={`${variant}-${size}`} variant={variant} size={size}>
            Button
          </Button>
        ))}
        <Button variant="accent" size="l" icon="download">
          Button
        </Button>
        <Button variant="secondary" icon="menu">
          Button
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#0b0c10] p-4">
        <Button variant="on-dark" size="l">
          Button
        </Button>
        <Button variant="glass" size="l">
          Button
        </Button>
        <SeriesTag label="F1" color="var(--color-series-f1)" />
        <SeriesTag label="WEC" color="var(--color-series-wec)" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <IconButton icon="search" label="Search" />
        <IconButton icon="moon" label="Theme" />
        <Avatar email="ryiner@example.com" />
        <Avatar email="ryiner@example.com" premium />
        <Badge />
        <Badge kind="fastest-lap" />
        <RoleBadge role="guest" />
        <RoleBadge role="free" />
        <RoleBadge role="premium" />
        <RoleBadge role="admin" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SeriesChip label="F1" color="var(--color-series-f1)" state="selected" />
        <SeriesChip label="MotoGP" color="var(--color-series-motogp)" />
        <SeriesChip label="WEC" color="var(--color-series-wec)" state="picked" />
        <SegmentedControl
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: 'list', label: 'List' },
            { value: 'month', label: 'Month' },
          ]}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Email" type="email" placeholder="you@example.com" />
        <TextField label="Password" type="password" placeholder="At least 8 characters" error="Wrong password." />
      </div>

      <div className="flex flex-wrap gap-3 text-fg">
        {icons.map((name) => (
          <span key={name} title={name} className="inline-flex size-10 items-center justify-center rounded-xl bg-surface">
            <Icon name={name} />
          </span>
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <p className="type-display-xl">Display XL</p>
        <p className="type-display-s">Display S</p>
        <p className="type-heading-l">Heading L</p>
        <p className="type-body">Body regular, 15 px.</p>
        <p className="type-body-s text-muted">Body S muted, 14 px.</p>
        <p className="type-mono-l">1:23.456</p>
      </div>
    </div>
  )
}

export default function UiKitPage() {
  return (
    <section className={cx(pageWidth, 'grid gap-6 py-10 xl:grid-cols-2')}>
      <Panel theme="light" />
      <Panel theme="dark" />
    </section>
  )
}
