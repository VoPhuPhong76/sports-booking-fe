import type { CSSProperties, HTMLAttributes } from 'react'
import type { ComponentSize } from '../ui-types'
import { cx } from '../ui-utils'

export type SkeletonVariant = 'text' | 'circular' | 'rectangular' | 'rounded'

export type SkeletonProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: SkeletonVariant
  size?: ComponentSize
  width?: number | string
  height?: number | string
  animated?: boolean
}

export function Skeleton({
  variant = 'text',
  size = 'md',
  width,
  height,
  animated = true,
  className,
  style,
  ...props
}: SkeletonProps) {
  const mergedStyle: CSSProperties = {
    width: typeof width === 'number' ? `${width}px` : width,
    height:
      typeof height === 'number'
        ? `${height}px`
        : (height ?? (variant === 'circular' ? '40px' : undefined)),
    ...style,
  }
  return (
    <span
      aria-hidden="true"
      {...props}
      className={cx('ds-skeleton', className)}
      data-variant={variant}
      data-size={size}
      data-animated={animated ? 'true' : 'false'}
      style={mergedStyle}
    />
  )
}

export type SkeletonGroupProps = HTMLAttributes<HTMLDivElement> & {
  lines?: number
  size?: ComponentSize
  animated?: boolean
  label?: string
}

export function SkeletonGroup({
  lines = 3,
  size = 'md',
  animated = true,
  label = 'Đang tải nội dung…',
  className,
  ...props
}: SkeletonGroupProps) {
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      {...props}
      className={cx('ds-skeleton-group', className)}
    >
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          variant="text"
          size={size}
          animated={animated}
          width={index === lines - 1 && lines > 1 ? '68%' : '100%'}
        />
      ))}
    </div>
  )
}
