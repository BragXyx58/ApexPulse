import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { ButtonLink } from '../ui/Button'
import Icon from '../ui/Icon'

type Props = {
  title: string
  text: string
  preview: ReactNode
  back?: { to: string; label: string }
  className?: string
}

export default function PremiumLocked({ title, text, preview, back, className }: Props) {
  return (
    <section
      className={cx(
        'relative overflow-hidden rounded-[22px] border border-line bg-surface lg:rounded-[28px]',
        className,
      )}
    >
      <div aria-hidden="true" className="p-6 blur-[5px] select-none">
        {preview}
      </div>
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="flex max-w-[520px] flex-col items-center gap-3 rounded-[22px] border border-line-glass bg-glass px-6 py-7 text-center shadow-[0_20px_50px_rgb(0_0_0/0.12)] backdrop-blur-[18px] lg:px-10">
          <span className="flex size-12 items-center justify-center rounded-[14px] bg-tint text-accent-text">
            <Icon name="lock" size={22} />
          </span>
          <h2 className="type-display-s text-fg lg:type-display-m">{title}</h2>
          <p className="type-body-s text-muted lg:type-body">{text}</p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <ButtonLink to="/pricing" variant="accent" size="xl">
              Get Premium
            </ButtonLink>
            {back && (
              <ButtonLink to={back.to} variant="secondary" size="xl">
                {back.label}
              </ButtonLink>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
