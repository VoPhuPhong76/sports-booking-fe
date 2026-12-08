import type { HTMLAttributes, ReactNode } from 'react'
import { LoaderCircle, X } from 'lucide-react'
import type { ComponentSize, FeedbackVariant } from '../ui-types'
import { cx } from '../ui-utils'

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: FeedbackVariant
  size?: ComponentSize
  dot?: boolean
  loading?: boolean
  disabled?: boolean
  onRemove?: () => void
  removeLabel?: string
  icon?: ReactNode
}

export function Badge({
  variant = 'secondary',
  size = 'md',
  dot = false,
  loading = false,
  disabled = false,
  onRemove,
  removeLabel = 'Xóa nhãn',
  icon,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      {...props}
      className={cx('ds-badge', className)}
      data-variant={variant}
      data-size={size}
      aria-busy={loading || undefined}
      style={disabled ? { opacity: 0.55 } : undefined}
    >
      {loading ? (
        <LoaderCircle className="spin" size={size === 'sm' ? 11 : 13} aria-hidden="true" />
      ) : (
        dot && <span className="ds-badge-dot" aria-hidden="true" />
      )}
      {!loading && icon}
      <span>{children}</span>
      {onRemove && (
        <button
          type="button"
          className="ds-badge-remove"
          aria-label={removeLabel}
          disabled={disabled || loading}
          onClick={onRemove}
        >
          <X size={size === 'sm' ? 11 : 13} aria-hidden="true" />
        </button>
      )}
    </span>
  )
}
