import type { ComponentPropsWithRef } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { ComponentSize } from './ui-types'
import { cx } from './ui-utils'

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'

export type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: ButtonVariant
  size?: ComponentSize
  busy?: boolean
  loading?: boolean
  fullWidth?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  busy = false,
  loading = false,
  fullWidth = false,
  className = '',
  children,
  disabled,
  ...props
}: ButtonProps) {
  const isBusy = busy || loading
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || isBusy}
      aria-busy={isBusy || undefined}
      className={cx(
        'button',
        `button-${variant}`,
        `button-${size}`,
        fullWidth && 'full-width',
        className,
      )}
    >
      {isBusy && (
        <LoaderCircle className="spin" size={size === 'sm' ? 14 : 16} aria-hidden="true" />
      )}
      {children}
    </button>
  )
}
