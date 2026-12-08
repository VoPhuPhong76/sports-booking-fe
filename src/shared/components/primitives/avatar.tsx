import { useState, type HTMLAttributes } from 'react'
import { User } from 'lucide-react'
import { initials } from '@/shared/utils/format'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { cx } from '../ui-utils'

export type AvatarSize = ComponentSize | 'xl'
export type AvatarStatus = 'online' | 'offline' | 'busy' | 'away'

export type AvatarProps = HTMLAttributes<HTMLSpanElement> & {
  src?: string | null
  alt?: string
  name?: string
  variant?: ControlVariant
  size?: AvatarSize
  status?: AvatarStatus
  loading?: boolean
}

const statusLabels: Record<AvatarStatus, string> = {
  online: 'Đang hoạt động',
  offline: 'Ngoại tuyến',
  busy: 'Đang bận',
  away: 'Tạm vắng',
}

export function Avatar({
  src,
  alt,
  name,
  variant = 'secondary',
  size = 'md',
  status,
  loading = false,
  className,
  ...props
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = Boolean(src && src !== failedSrc && !loading)
  const fallbackText = name ? initials(name) : ''

  return (
    <span
      {...props}
      className={cx('ds-avatar', className)}
      data-variant={variant}
      data-size={size}
      aria-busy={loading || undefined}
      aria-label={!showImage ? alt || name || 'Ảnh đại diện' : undefined}
      role={!showImage ? 'img' : undefined}
    >
      <span className="ds-avatar-media">
        {loading ? (
          <span
            className="ds-skeleton"
            data-variant="circular"
            data-animated="true"
            style={{ width: '100%', height: '100%' }}
            aria-hidden="true"
          />
        ) : showImage && src ? (
          <img src={src} alt={alt || name || 'Ảnh đại diện'} onError={() => setFailedSrc(src)} />
        ) : fallbackText ? (
          <span aria-hidden="true">{fallbackText}</span>
        ) : (
          <User
            size={size === 'sm' ? 14 : size === 'lg' ? 22 : size === 'xl' ? 28 : 18}
            aria-hidden="true"
          />
        )}
      </span>
      {status && (
        <span
          className="ds-avatar-status"
          data-status={status}
          title={statusLabels[status]}
          aria-label={statusLabels[status]}
        />
      )}
    </span>
  )
}
