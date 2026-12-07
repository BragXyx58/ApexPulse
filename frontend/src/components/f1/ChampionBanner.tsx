import { formatPoints, fullName, numberWord, placeName } from '../../lib/f1'
import type { Champion, ConstructorBrief } from '../../types/api'
import Stripes from '../schedule/Stripes'
import { ButtonLink } from '../ui/Button'
import Icon from '../ui/Icon'

type Props = { champion: Champion; team: ConstructorBrief | null; season: number }

const desktopStripes = [
  { d: 'M820 0H980L900 120H740Z' },
  { d: 'M1000 0H1040L960 120H920Z', opacity: 0.6 },
  { d: 'M1060 0H1076L996 120H980Z', opacity: 0.4 },
]

const mobileStripes = [{ d: 'M220 0H300L260 64H180Z' }, { d: 'M316 0H340L300 64H276Z', opacity: 0.6 }]

export default function ChampionBanner({ champion, team, season }: Props) {
  if (!champion.driver) {
    return null
  }
  const color = team?.color || '#00d7b6'
  const place = placeName(champion.decided.event.name)
  const left = champion.rounds_left
  const points = formatPoints(champion.points)
  const rounds = `${numberWord(left)} ${left === 1 ? 'round' : 'rounds'}`
  const detail = left
    ? `Decided in ${place}. Nobody can reach his ${points} points in the last ${rounds}.`
    : `Decided in ${place}. He finished the season on ${points} points.`

  return (
    <section className="relative overflow-hidden rounded-[18px] bg-[#0b0c10] text-[#f4f5f7] lg:rounded-[28px]">
      <Stripes
        viewBox="0 0 1288 120"
        stripes={desktopStripes}
        color={color}
        className="inset-0 hidden size-full lg:block"
      />
      <Stripes viewBox="0 0 358 64" stripes={mobileStripes} color={color} className="inset-0 size-full lg:hidden" />
      <div className="relative flex items-center gap-3 p-3 lg:gap-5 lg:px-8 lg:py-7">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-xl text-[#0b0c10] lg:size-[58px] lg:rounded-2xl"
          style={{ backgroundColor: color }}
        >
          <Icon name="trophy" size={22} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="type-body-bold lg:type-display-m">
            <span className="lg:hidden">{champion.driver.last_name}</span>
            <span className="hidden lg:inline">{fullName(champion.driver)}</span> is the {season} champion
          </h2>
          <p className="type-caption-s text-[#d5d8de] lg:type-body-s">
            <span className="lg:hidden">Decided in {place}</span>
            <span className="hidden lg:inline">{detail}</span>
          </p>
        </div>
        <ButtonLink to="/standings" variant="glass" className="hidden lg:inline-flex">
          See standings
        </ButtonLink>
      </div>
    </section>
  )
}
