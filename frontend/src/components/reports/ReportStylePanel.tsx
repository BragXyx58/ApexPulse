import { Link } from 'react-router-dom'
import { REPORT_ACCENT, type ReportStyle } from '../../lib/reports'
import type { ConstructorBrief } from '../../types/api'
import Checkbox from '../ui/Checkbox'
import SegmentedControl from '../ui/SegmentedControl'
import SeriesChip from '../ui/SeriesChip'

type Choice = { id: string; label: string; color?: string }

type Props = {
  style: ReportStyle
  onChange: (style: ReportStyle) => void
  accents: ConstructorBrief[]
  drivers: Choice[]
  teams: ConstructorBrief[]
}

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id]
}

const group = 'flex flex-col gap-2'
const label = 'type-caption-semibold text-muted'

export default function ReportStylePanel({ style, onChange, accents, drivers, teams }: Props) {
  return (
    <div className="flex flex-col gap-5">
      <div className={group}>
        <span className={label}>Theme</span>
        <SegmentedControl
          label="Report theme"
          value={style.theme}
          onChange={(theme) => onChange({ ...style, theme })}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </div>
      <div className={group}>
        <span className={label}>Colours</span>
        <div className="flex flex-wrap gap-2">
          <SeriesChip
            label="ApexPulse"
            color={REPORT_ACCENT}
            state={style.accent ? 'default' : 'picked'}
            onClick={() => onChange({ ...style, accent: null, color: null })}
          />
          {accents.map((team) => (
            <SeriesChip
              key={team.id}
              label={team.name}
              color={team.color}
              state={style.accent === team.id ? 'picked' : 'default'}
              onClick={() => onChange({ ...style, accent: team.id, color: team.color })}
            />
          ))}
        </div>
      </div>
      <div className={group}>
        <span className={label}>Include</span>
        <Checkbox
          checked={style.analytics}
          onChange={(event) => onChange({ ...style, analytics: event.target.checked })}
        >
          Race analysis: tyre strategy, race pace and fastest stops, when the lap data is in
        </Checkbox>
        <Checkbox checked={style.date} onChange={(event) => onChange({ ...style, date: event.target.checked })}>
          Date the report was made
        </Checkbox>
      </div>
      <div className={group}>
        <span className={label}>Highlight drivers</span>
        {drivers.length ? (
          <div className="flex flex-wrap gap-2">
            {drivers.map((driver) => (
              <SeriesChip
                key={driver.id}
                label={driver.label}
                color={driver.color ?? REPORT_ACCENT}
                state={style.drivers.includes(driver.id) ? 'picked' : 'default'}
                onClick={() => onChange({ ...style, drivers: toggle(style.drivers, driver.id) })}
              />
            ))}
          </div>
        ) : (
          <Empty what="drivers" />
        )}
      </div>
      <div className={group}>
        <span className={label}>Highlight teams</span>
        {teams.length ? (
          <div className="flex flex-wrap gap-2">
            {teams.map((team) => (
              <SeriesChip
                key={team.id}
                label={team.name}
                color={team.color}
                state={style.teams.includes(team.id) ? 'picked' : 'default'}
                onClick={() => onChange({ ...style, teams: toggle(style.teams, team.id) })}
              />
            ))}
          </div>
        ) : (
          <Empty what="teams" />
        )}
      </div>
    </div>
  )
}

function Empty({ what }: { what: string }) {
  return (
    <p className="type-caption text-muted">
      No favourite {what} yet. Add them in{' '}
      <Link to="/settings" className="type-caption-semibold text-accent-text">
        Settings
      </Link>
      .
    </p>
  )
}
