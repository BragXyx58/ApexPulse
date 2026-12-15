import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import IconButton from './IconButton'

type Props = {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

export default function Sheet({ title, description, onClose, children, footer }: Props) {
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const close = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', close)
    document.body.style.overflow = 'hidden'
    panel.current?.focus()
    return () => {
      document.removeEventListener('keydown', close)
      document.body.style.overflow = ''
      previous?.focus()
    }
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] lg:items-center lg:p-6">
      <button type="button" aria-label="Close" className="absolute inset-0 cursor-default" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative flex max-h-[88dvh] w-full flex-col rounded-t-[24px] border border-line bg-surface shadow-[0_24px_60px_rgb(0_0_0/0.3)] outline-none lg:max-h-[82dvh] lg:max-w-[760px] lg:rounded-[24px]"
      >
        <div className="flex items-start justify-between gap-4 p-5 pb-3 lg:p-6 lg:pb-4">
          <div className="flex flex-col gap-1">
            <h2 className="type-heading-l text-fg">{title}</h2>
            {description && <p className="type-caption text-muted">{description}</p>}
          </div>
          <IconButton icon="close" label="Close" onClick={onClose} />
        </div>
        <div className="scroll-area flex-1 px-5 pb-5 lg:px-6">{children}</div>
        {footer && <div className="border-t border-line p-4 lg:px-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
