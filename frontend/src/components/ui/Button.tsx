import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { cx } from '../../lib/cx'
import Icon, { type IconName } from './Icon'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'on-dark' | 'glass'
export type ButtonSize = 'm' | 'l' | 'xl'

type Common = {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  block?: boolean
  children: ReactNode
}

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-fg text-on-primary hover:opacity-90',
  secondary: 'border border-line text-fg hover:bg-surface-2',
  ghost: 'text-fg hover:bg-surface-2',
  accent: 'bg-accent text-on-accent hover:brightness-105',
  'on-dark': 'bg-[#f4f5f7] text-[#0b0c10] hover:bg-white',
  glass: 'border border-white/18 bg-white/10 text-[#f2fbf9] backdrop-blur-md hover:bg-white/16',
}

const sizes: Record<ButtonSize, string> = {
  m: 'h-10 rounded-xl px-4 type-body-s-semibold',
  l: 'h-11 rounded-xl px-[18px] type-body-semibold',
  xl: 'h-12 rounded-[14px] px-[22px] type-body-semibold',
}

function classes({ variant = 'primary', size = 'm', icon, block }: Omit<Common, 'children'>) {
  return cx(
    'inline-flex items-center justify-center gap-2 whitespace-nowrap transition disabled:pointer-events-none disabled:opacity-50',
    sizes[size],
    variants[variant],
    variant === 'secondary' && size === 'm' && 'px-3.5',
    variant === 'accent' && size !== 'm' && 'type-body-bold',
    icon && size === 'l' && 'px-4',
    block && 'w-full',
  )
}

function Content({ icon, size = 'm', children }: Pick<Common, 'icon' | 'size' | 'children'>) {
  return (
    <>
      {icon && <Icon name={icon} size={size === 'm' ? 16 : 17} />}
      {children}
    </>
  )
}

export default function Button({
  variant,
  size,
  icon,
  block,
  className,
  children,
  type = 'button',
  ...props
}: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={cx(classes({ variant, size, icon, block }), className)} {...props}>
      <Content icon={icon} size={size}>
        {children}
      </Content>
    </button>
  )
}

export function ButtonLink({ variant, size, icon, block, className, children, ...props }: Common & LinkProps) {
  return (
    <Link className={cx(classes({ variant, size, icon, block }), className)} {...props}>
      <Content icon={icon} size={size}>
        {children}
      </Content>
    </Link>
  )
}

export function ButtonAnchor({
  variant,
  size,
  icon,
  block,
  className,
  children,
  ...props
}: Common & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a className={cx(classes({ variant, size, icon, block }), className)} {...props}>
      <Content icon={icon} size={size}>
        {children}
      </Content>
    </a>
  )
}
