import { useId, type ComponentPropsWithRef } from 'react'
import { CircleAlert, LoaderCircle } from 'lucide-react'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { cx } from '../ui-utils'

export type SwitchProps = Omit<ComponentPropsWithRef<'button'>, 'onChange'> & {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label?: string
  description?: string
  error?: string
  variant?: ControlVariant
  size?: ComponentSize
  loading?: boolean
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  error,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  id,
  className,
  'aria-describedby': describedBy,
  ...props
}: SwitchProps) {
  const generatedId = useId()
  const switchId = id ?? generatedId
  const labelId = `${switchId}-label`
  const errorId = `${switchId}-error`
  const isDisabled = Boolean(disabled || loading)
  const described = [describedBy, error && errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cx('ds-field', className)}>
      <div className="ds-switch-row" data-disabled={isDisabled ? 'true' : undefined}>
        <button
          {...props}
          id={switchId}
          type="button"
          role="switch"
          aria-checked={checked}
          aria-labelledby={label ? labelId : undefined}
          aria-busy={loading || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
          disabled={isDisabled}
          className="ds-switch"
          data-variant={variant}
          data-size={size}
          data-invalid={error ? 'true' : undefined}
          onClick={() => onCheckedChange(!checked)}
        >
          <span className="ds-switch-thumb" aria-hidden="true">
            {loading && <LoaderCircle className="spin" size={size === 'sm' ? 10 : 12} />}
          </span>
        </button>
        {(label || description) && (
          <label htmlFor={switchId} id={labelId} className="ds-choice-copy">
            {label && <span className="ds-choice-title">{label}</span>}
            {description && <span className="ds-choice-desc">{description}</span>}
          </label>
        )}
      </div>
      {error && (
        <p id={errorId} className="ds-error-text" role="alert">
          <CircleAlert size={14} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
