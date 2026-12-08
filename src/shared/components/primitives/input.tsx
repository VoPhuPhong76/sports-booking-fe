import { useId, useState, type ComponentPropsWithRef, type ReactNode } from 'react'
import { CircleAlert, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { cx } from '../ui-utils'

export type InputProps = Omit<ComponentPropsWithRef<'input'>, 'size'> & {
  label?: string
  hint?: string
  error?: string
  variant?: ControlVariant
  size?: ComponentSize
  loading?: boolean
  startIcon?: ReactNode
  endAdornment?: ReactNode
  passwordToggle?: boolean
  wrapperClassName?: string
}

export function Input({
  label,
  hint,
  error,
  variant = 'primary',
  size = 'md',
  loading = false,
  startIcon,
  endAdornment,
  passwordToggle = true,
  type = 'text',
  id,
  required,
  disabled,
  className,
  wrapperClassName,
  'aria-describedby': describedBy,
  ...props
}: InputProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`
  const [revealed, setRevealed] = useState(false)
  const isPassword = type === 'password'
  const inputType = isPassword && passwordToggle && revealed ? 'text' : type
  const isDisabled = Boolean(disabled || loading)
  const described =
    [describedBy, hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cx('ds-field', wrapperClassName)}>
      {label && (
        <label htmlFor={fieldId} className={cx('ds-label', size !== 'md' && `ds-label-${size}`)}>
          {label}
          {required && (
            <span className="ds-required" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div
        className="ds-control-box"
        data-variant={variant}
        data-size={size}
        data-invalid={error ? 'true' : undefined}
        data-disabled={isDisabled ? 'true' : undefined}
      >
        {startIcon && (
          <span className="ds-control-icon" aria-hidden="true">
            {startIcon}
          </span>
        )}
        <input
          {...props}
          id={fieldId}
          type={inputType}
          required={required}
          disabled={isDisabled}
          aria-invalid={error ? true : undefined}
          aria-busy={loading || undefined}
          aria-describedby={described}
          className={cx('ds-input-el', className)}
        />
        {loading && (
          <span className="ds-control-icon" aria-hidden="true">
            <LoaderCircle className="spin" size={size === 'sm' ? 14 : 16} />
          </span>
        )}
        {!loading && isPassword && passwordToggle && (
          <button
            type="button"
            className="ds-control-action"
            aria-label={revealed ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            aria-pressed={revealed}
            disabled={isDisabled}
            onClick={() => setRevealed((prev) => !prev)}
          >
            {revealed ? (
              <EyeOff size={16} aria-hidden="true" />
            ) : (
              <Eye size={16} aria-hidden="true" />
            )}
          </button>
        )}
        {!loading && endAdornment}
      </div>
      {hint && !error && (
        <p id={hintId} className="ds-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="ds-error-text" role="alert">
          <CircleAlert size={14} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
