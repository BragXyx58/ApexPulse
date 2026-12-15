import { useState } from 'react'
import { api, apiError } from '../../api/client'
import { useAuth } from '../../auth/useAuth'
import { useApi } from '../../hooks/useApi'
import { cx } from '../../lib/cx'
import { teamName } from '../../lib/f1'
import { useTheme } from '../../theme/useTheme'
import type { ConstructorBrief, ConstructorsResponse, User } from '../../types/api'
import { ButtonLink } from '../ui/Button'
import Card from '../ui/Card'
import Icon from '../ui/Icon'
import SegmentedControl from '../ui/SegmentedControl'

const DEFAULT_COLOUR = '#ff4d1f'

const teamColours = [
  '#27f4d2',
  '#e8002d',
  '#3671c6',
  '#ff8000',
  '#6692ff',
  '#00a1e8',
  '#b6babd',
  '#ed1131',
  '#1868db',
  '#229971',
  '#9c9fa2',
  DEFAULT_COLOUR,
]

function Swatch({
  colour,
  label,
  active,
  disabled,
  onClick,
}: {
  colour: string
  label: string
  active: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'size-9 rounded-full transition disabled:cursor-wait',
        active ? 'ring-2 ring-fg ring-offset-2 ring-offset-surface' : 'hover:scale-105',
      )}
      style={{ backgroundColor: colour }}
    />
  )
}

function TeamPicker() {
  const { user, setUser } = useAuth()
  const { data } = useApi<ConstructorsResponse>('/f1/constructors/')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const current = user?.theme ?? null
  const teams = data?.constructors.map((row) => row.constructor).filter((team) => team.color) ?? []

  const choose = async (team: ConstructorBrief | null) => {
    if (pending || team?.id === current?.id) {
      return
    }
    setPending(true)
    setError('')
    try {
      const response = await api.patch<User>('/me/', { theme: team?.id ?? null })
      setUser(response.data)
    } catch (err) {
      setError(apiError(err).detail)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <span className="type-caption text-muted">Team colours</span>
      {data ? (
        <div role="radiogroup" aria-label="Team colours" className="grid grid-cols-6 justify-items-start gap-3">
          {teams.map((team) => (
            <Swatch
              key={team.id}
              colour={team.color}
              label={teamName(team)}
              active={current?.id === team.id}
              disabled={pending}
              onClick={() => choose(team)}
            />
          ))}
          <Swatch
            colour={DEFAULT_COLOUR}
            label="ApexPulse orange"
            active={!current}
            disabled={pending}
            onClick={() => choose(null)}
          />
        </div>
      ) : (
        <p className="type-caption text-muted">Loading the teams…</p>
      )}
      <span className="type-caption-s text-muted">
        Selected <b className="type-caption-s-bold text-fg">{current ? teamName(current) : 'ApexPulse orange'}</b>
      </span>
      {error && (
        <p role="alert" className="type-caption text-accent-text">
          {error}
        </p>
      )}
    </div>
  )
}

export default function ThemeCard() {
  const { user } = useAuth()
  const { theme, setTheme } = useTheme()

  return (
    <Card title="Appearance">
      <SegmentedControl
        label="Theme"
        tone="accent"
        block
        options={[
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
        value={theme}
        onChange={setTheme}
      />
      {user?.is_premium ? (
        <TeamPicker />
      ) : (
        <div className="flex flex-col gap-2.5">
          <span className="type-caption text-muted">Team colours</span>
          <div className="relative">
            <div aria-hidden="true" className="grid grid-cols-6 justify-items-start gap-3 blur-[3px] select-none">
              {teamColours.map((colour) => (
                <span key={colour} className="size-9 rounded-full" style={{ backgroundColor: colour }} />
              ))}
            </div>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="flex max-w-full flex-wrap items-center justify-center gap-3 rounded-2xl border border-line-glass bg-glass p-3 shadow-[0_12px_32px_rgb(0_0_0/0.18)] backdrop-blur-[14px]">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-2 text-muted">
                  <Icon name="lock" size={18} />
                </span>
                <div className="flex flex-col">
                  <span className="type-body-s-semibold text-fg">Team colours are Premium</span>
                  <span className="type-caption text-muted">Paint the whole site in your team's colours.</span>
                </div>
                <ButtonLink to="/pricing" variant="accent">
                  Go Premium
                </ButtonLink>
              </div>
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
