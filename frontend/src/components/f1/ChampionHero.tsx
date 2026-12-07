import { formatPoints, fullName, numberWord, placeName, teamName } from '../../lib/f1'
import type { Champion, ConstructorBrief } from '../../types/api'
import Stripes from '../schedule/Stripes'

type Props = { champion: Champion; team: ConstructorBrief | null; rivalColor?: string }

const stripes = [
  { d: 'M640 0H900L790 260H530Z' },
  { d: 'M930 0H990L880 260H820Z', opacity: 0.6 },
  { d: 'M1010 0H1040L930 260H900Z', opacity: 0.4 },
]

function decidedText(champion: Champion) {
  const place = placeName(champion.decided.event.name)
  const left = champion.decided.rounds_left
  if (!left) {
    return `The title was decided in ${place}, in the last round.`
  }
  return `The title was decided in ${place} with ${numberWord(left)} ${left === 1 ? 'round' : 'rounds'} still to run.`
}

export default function ChampionHero({ champion, team, rivalColor }: Props) {
  if (!champion.driver) {
    return null
  }
  const color = team?.color || '#00d7b6'
  const rival = champion.runner_up
  const rivalBest = rival ? rival.points + champion.points_left : 0
  const rivalName = rival?.driver?.last_name

  return (
    <section className="relative overflow-hidden rounded-[22px] bg-[#0b0c10] p-5 text-[#f4f5f7] lg:rounded-[28px] lg:p-8">
      <Stripes viewBox="0 0 1288 260" stripes={stripes} color={color} className="inset-0 size-full" />
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex max-w-[640px] flex-col gap-2">
          <span className="type-body-s-semibold" style={{ color }}>
            Drivers' champion
          </span>
          <h2 className="type-display-xl lg:type-display-hero">{fullName(champion.driver)}</h2>
          <p className="type-body text-[#d5d8de]">
            {team ? `${teamName(team)}. ` : ''}
            {decidedText(champion)}
          </p>
        </div>
        {rival && rivalName && (
          <div className="flex w-full flex-col gap-3 rounded-[20px] border border-white/10 bg-[#15171d]/90 p-5 backdrop-blur-[16px] lg:w-[465px]">
            <h3 className="type-body-bold">{champion.rounds_left ? 'Why nobody can catch him' : 'Final gap'}</h3>
            {[
              {
                label: champion.rounds_left ? `${champion.driver.last_name} now` : champion.driver.last_name,
                points: champion.points,
                color,
              },
              {
                label: champion.rounds_left ? `${rivalName} if he wins all ${champion.rounds_left}` : rivalName,
                points: champion.rounds_left ? rivalBest : rival.points,
                color: rivalColor || '#9aa1ad',
              },
            ].map((row) => (
              <div key={row.label} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between">
                  <span className="type-body-s text-[#d5d8de]">{row.label}</span>
                  <span className="type-mono-xs-bold">{formatPoints(row.points)}</span>
                </div>
                <span className="h-2 overflow-hidden rounded-full bg-white/10">
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${Math.min(100, (row.points / champion.points) * 100)}%`,
                      backgroundColor: row.color,
                    }}
                  />
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
