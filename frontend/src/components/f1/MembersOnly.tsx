import { cx } from '../../lib/cx'
import { pageWidth } from '../layout/page'
import LockedPreview from './LockedPreview'

export default function MembersOnly({ title }: { title: string }) {
  return (
    <div className={cx(pageWidth, 'flex flex-col gap-5 pt-5 pb-16 lg:gap-7 lg:pt-10')}>
      <h1 className="type-display-title text-fg lg:type-display-h1">{title}</h1>
      <LockedPreview className="min-h-[520px]" />
    </div>
  )
}
