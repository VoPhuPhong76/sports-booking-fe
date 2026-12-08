import { useId, useState, type ChangeEvent, type ComponentPropsWithRef } from 'react'
import { CircleAlert, LoaderCircle } from 'lucide-react'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { cx } from '../ui-utils'

export type TextareaProps = Omit<ComponentPropsWithRef<'textarea'>, 'size'> & {
  label?: string
  hint?: string
  error?: string
  variant?: ControlVariant
  size?: ComponentSize
  loading?: boolean
  showCount?: boolean
  wrapperClassName?: string
}

export function Textarea({
  label,
  hint,
  error,
  variant = 'primary',
  size = 'md',
  loading = false,
  showCount = false,
  maxLength,
  id,
  required,
  disabled,
  value,
  defaultValue,
  onChange,
  className,
  wrapperClassName,
  'aria-describedby': describedBy,
  ...props
}: TextareaProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`
  const [uncontrolledLength, setUncontrolledLength] = useState(() =>
    typeof defaultValue === 'string' ? defaultValue.length : 0,
  )
  const currentLength = typeof value === 'string' ? value.length : uncontrolledLength
  const isDisabled = Boolean(disabled || loading)
  const described =
    [describedBy, hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    if (value === undefined) setUncontrolledLength(event.target.value.length)
    onChange?.(event)
  }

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
        className="ds-control-box ds-textarea-box"
        data-variant={variant}
        data-size={size}
        data-invalid={error ? 'true' : undefined}
        data-disabled={isDisabled ? 'true' : undefined}
      >
        <textarea
          {...props}
          id={fieldId}
          value={value}
          defaultValue={defaultValue}
          maxLength={maxLength}
          required={required}
          disabled={isDisabled}
          aria-invalid={error ? true : undefined}
          aria-busy={loading || undefined}
          aria-describedby={described}
          onChange={handleChange}
          className={cx('ds-textarea-el', className)}
        />
        {loading && (
          <span className="ds-control-icon" aria-hidden="true">
            <LoaderCircle className="spin" size={16} />
          </span>
        )}
      </div>
      {(hint || error || showCount || maxLength !== undefined) && (
        <div className="ds-textarea-footer">
          <div>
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
          {(showCount || maxLength !== undefined) && (
            <span
              className="ds-char-count"
              data-over={maxLength !== undefined && currentLength > maxLength ? 'true' : undefined}
            >
              {currentLength}
              {maxLength !== undefined ? ` / ${maxLength}` : ''}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
