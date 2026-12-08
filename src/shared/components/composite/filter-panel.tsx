import { useState, type FormEvent, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, CircleAlert, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Button } from '../button'
import { Badge } from '../primitives/badge'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { cx } from '../ui-utils'

export type ActiveFilterChip = {
  key: string
  label: string
  onRemove: () => void
}

export type FilterPanelProps = {
  title?: string
  children: ReactNode
  onApply?: () => void
  onReset?: () => void
  applyLabel?: string
  resetLabel?: string
  activeCount?: number
  chips?: ActiveFilterChip[]
  variant?: ControlVariant
  size?: ComponentSize
  loading?: boolean
  disabled?: boolean
  error?: string
  collapsible?: boolean
  defaultCollapsed?: boolean
  className?: string
}

export function FilterPanel({
  title = 'Bộ lọc',
  children,
  onApply,
  onReset,
  applyLabel = 'Áp dụng',
  resetLabel = 'Xóa bộ lọc',
  activeCount = 0,
  chips = [],
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  error,
  collapsible = true,
  defaultCollapsed = false,
  className,
}: FilterPanelProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const isDisabled = Boolean(disabled || loading)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isDisabled) onApply?.()
  }

  return (
    <form
      className={cx('ds-filter-panel', className)}
      data-variant={variant}
      data-size={size}
      aria-busy={loading || undefined}
      onSubmit={handleSubmit}
    >
      <div className="ds-filter-header">
        <div className="ds-filter-title-row">
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span>{title}</span>
          {activeCount > 0 && (
            <Badge variant="secondary" size="sm">
              {activeCount}
            </Badge>
          )}
        </div>
        {collapsible && (
          <Button
            variant="ghost"
            size="sm"
            className="ds-filter-toggle"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((prev) => !prev)}
          >
            {collapsed ? (
              <>
                Mở rộng <ChevronDown size={14} aria-hidden="true" />
              </>
            ) : (
              <>
                Thu gọn <ChevronUp size={14} aria-hidden="true" />
              </>
            )}
          </Button>
        )}
      </div>

      <div
        className={cx('ds-filter-grid', collapsible && 'ds-filter-collapsible')}
        data-collapsed={collapsible && collapsed ? 'true' : undefined}
      >
        {children}
      </div>

      {chips.length > 0 && (
        <div className="ds-filter-chips" role="group" aria-label="Bộ lọc đang chọn">
          {chips.map((chip) => (
            <Badge
              key={chip.key}
              variant="outline"
              size="sm"
              disabled={isDisabled}
              removeLabel={`Bỏ lọc ${chip.label}`}
              onRemove={chip.onRemove}
            >
              {chip.label}
            </Badge>
          ))}
        </div>
      )}

      {error && (
        <p className="ds-error-text" role="alert">
          <CircleAlert size={14} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      {(onApply || onReset) && (
        <div className="ds-filter-actions">
          {onReset && (
            <Button
              variant="ghost"
              size={size === 'lg' ? 'md' : 'sm'}
              disabled={isDisabled}
              onClick={onReset}
            >
              <RotateCcw size={14} aria-hidden="true" /> {resetLabel}
            </Button>
          )}
          {onApply && (
            <Button
              type="submit"
              variant="secondary"
              size={size === 'lg' ? 'md' : 'sm'}
              busy={loading}
              disabled={disabled}
            >
              {applyLabel}
            </Button>
          )}
        </div>
      )}
    </form>
  )
}
