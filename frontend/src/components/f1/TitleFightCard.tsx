import { formatPoints, teamName } from '../../lib/f1'
import type { ConstructorStanding } from '../../types/api'

type Props = { standings: ConstructorStanding[]; decided: boolean }

export default function TitleFightCard({ standings, decided }: Props) {
  const [leader, second] = standings
  if (!leader || !second) {
    return null
  }
  const total = leader.points + second.points || 1
  const share = (leader.points / total) * 100

  return (
    <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-[22px]">
      <h2 className="type-heading-m text-fg">
        {decided ? `${teamName(leader.constructor)} won the constructors' title` : "Constructors' title is still open"}
      </h2>
      <div className="flex h-3 gap-1">
        <span className="rounded-full" style={{ width: `${share}%`, backgroundColor: leader.constructor.color }} />
        <span className="flex-1 rounded-full" style={{ backgroundColor: second.constructor.color }} />
      </div>
      <div className="flex justify-between gap-3">
        <span className="type-body-s-semibold text-fg">
          {teamName(leader.constructor)} <span className="type-mono-s text-muted">{formatPoints(leader.points)}</span>
        </span>
        <span className="text-right type-body-s-semibold text-fg">
          <span className="type-mono-s text-muted">{formatPoints(second.points)}</span> {teamName(second.constructor)}
        </span>
      </div>
    </section>
  )
}
