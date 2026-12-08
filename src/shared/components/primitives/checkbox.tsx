import { useEffect, useId, useRef, type ComponentPropsWithRef } from 'react'
import { Check, CircleAlert, LoaderCircle, Minus } from 'lucide-react'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { cx } from '../ui-utils'

export type CheckboxProps = Omit<ComponentPropsWithRef<'input'>, 'size' | 'type'> & {
  label?: string
  description?: string
  error?: string
  variant?: ControlVariant
  size?: ComponentSize
  indeterminate?: boolean
  loading?: boolean
  onCheckedChange?: (checked: boolean) => void
}

export function Checkbox({
  label,
  description,
  error,
  variant = 'primary',
  size = 'md',
  indeterminate = false,
  loading = false,
  checked,
  disabled,
  id,
  className,
  onChange,
  onCheckedChange,
  ref,
  'aria-describedby': describedBy,
  ...props
}: CheckboxProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const errorId = `${fieldId}-error`
  const innerRef = useRef<HTMLInputElement | null>(null)
  const isDisabled = Boolean(disabled || loading)

  useEffect(() => {
    if (innerRef.current) innerRef.current.indeterminate = indeterminate
  }, [indeterminate])

  const described = [describedBy, error && errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cx('ds-field', className)}>
      <label
        htmlFor={fieldId}
        className="ds-choice-item"
        data-variant={variant}
        data-size={size}
        data-disabled={isDisabled ? 'true' : undefined}
        data-invalid={error ? 'true' : undefined}
        data-indeterminate={indeterminate ? 'true' : undefined}
      >
        <input
          {...props}
          ref={(node) => {
            innerRef.current = node
            if (typeof ref === 'function') ref(node)
            else if (ref && 'current' in ref) ref.current = node
          }}
          id={fieldId}
          type="checkbox"
          checked={checked}
          disabled={isDisabled}
          aria-invalid={error ? true : undefined}
          aria-busy={loading || undefined}
          aria-checked={indeterminate ? 'mixed' : checked}
          aria-describedby={described}
          className="ds-choice-native"
          onChange={(event) => {
            onChange?.(event)
            onCheckedChange?.(event.target.checked)
          }}
        />
        <span className="ds-checkbox-box" aria-hidden="true">
          {loading ? (
            <LoaderCircle className="spin" size={12} />
          ) : indeterminate ? (
            <Minus size={13} strokeWidth={3} />
          ) : (
            <Check size={13} strokeWidth={3} />
          )}
        </span>
        {(label || description) && (
          <span className="ds-choice-copy">
            {label && <span className="ds-choice-title">{label}</span>}
            {description && <span className="ds-choice-desc">{description}</span>}
          </span>
        )}
      </label>
      {error && (
        <p id={errorId} className="ds-error-text" role="alert">
          <CircleAlert size={14} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}

export type CheckboxOption = {
  value: string
  label: string
  description?: string
  disabled?: boolean
}

export type CheckboxGroupProps = {
  label?: string
  options: CheckboxOption[]
  values: string[]
  onValuesChange: (values: string[]) => void
  variant?: ControlVariant
  size?: ComponentSize
  orientation?: 'vertical' | 'horizontal'
  disabled?: boolean
  loading?: boolean
  error?: string
  className?: string
}

export function CheckboxGroup({
  label,
  options,
  values,
  onValuesChange,
  variant = 'primary',
  size = 'md',
  orientation = 'vertical',
  disabled = false,
  loading = false,
  error,
  className,
}: CheckboxGroupProps) {
  const errorId = useId()

  function toggle(optionValue: string, nextChecked: boolean) {
    if (nextChecked) {
      if (!values.includes(optionValue)) onValuesChange([...values, optionValue])
    } else {
      onValuesChange(values.filter((v) => v !== optionValue))
    }
  }

  return (
    <fieldset
      className={cx('ds-choice-group', className)}
      disabled={disabled || loading}
      aria-describedby={error ? errorId : undefined}
    >
      {label && <legend>{label}</legend>}
      <div className="ds-choice-list" data-orientation={orientation}>
        {options.map((option) => (
          <Checkbox
            key={option.value}
            label={option.label}
            description={option.description}
            variant={variant}
            size={size}
            loading={loading}
            disabled={disabled || option.disabled}
            checked={values.includes(option.value)}
            onCheckedChange={(next) => toggle(option.value, next)}
          />
        ))}
      </div>
      {error && (
        <p id={errorId} className="ds-error-text" role="alert">
          <CircleAlert size={14} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </fieldset>
  )
}
