import { cx } from '../../lib/cx'
import Icon from '../ui/Icon'

export default function FeatureList({ items, className }: { items: string[]; className?: string }) {
  return (
    <ul className={cx('flex flex-col gap-2.5', className)}>
      {items.map((item) => (
        <li key={item} className="flex gap-2.5 type-body-s text-fg">
          <Icon name="check" size={18} className="mt-px shrink-0 text-accent" />
          {item}
        </li>
      ))}
    </ul>
  )
}
