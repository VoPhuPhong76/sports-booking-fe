import type { HTMLAttributes } from 'react'
import { CircleAlert } from 'lucide-react'
import type { ComponentSize } from '../ui-types'
import { cx } from '../ui-utils'
import { SkeletonGroup } from './skeleton'

export type CardVariant = 'primary' | 'secondary' | 'outline' | 'interactive'

export type CardProps = HTMLAttributes<HTMLDivElement> & {
  variant?: CardVariant
  size?: ComponentSize
  loading?: boolean
  disabled?: boolean
  error?: string
}

export function Card({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  error,
  className,
  children,
  ...props
}: CardProps) {
  return (
    <div
      {...props}
      className={cx('ds-card', className)}
      data-variant={variant}
      data-size={size}
      data-disabled={disabled ? 'true' : undefined}
      data-invalid={error ? 'true' : undefined}
      aria-disabled={disabled || undefined}
      aria-busy={loading || undefined}
    >
      {loading ? (
        <div className="ds-card-content">
          <SkeletonGroup lines={3} size={size} />
        </div>
      ) : (
        <>
          {children}
          {error && (
            <div className="ds-card-content" style={{ paddingTop: 0 }}>
              <p className="ds-error-text" role="alert">
                <CircleAlert size={14} aria-hidden="true" />
                <span>{error}</span>
              </p>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={cx('ds-card-header', className)} />
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 {...props} className={cx('ds-card-title', className)} />
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p {...props} className={cx('ds-card-description', className)} />
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={cx('ds-card-content', className)} />
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={cx('ds-card-footer', className)} />
}
