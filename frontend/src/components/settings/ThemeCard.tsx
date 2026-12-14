import { useAuth } from '../../auth/useAuth'
import { useTheme } from '../../theme/useTheme'
import { ButtonLink } from '../ui/Button'
import Card from '../ui/Card'
import Icon from '../ui/Icon'
import SegmentedControl from '../ui/SegmentedControl'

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
  '#ff4d1f',
]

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
      {!user?.is_premium && (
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
