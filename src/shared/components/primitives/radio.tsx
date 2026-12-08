import { useId, type ComponentPropsWithRef } from 'react'
import { CircleAlert } from 'lucide-react'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { cx } from '../ui-utils'

export type RadioProps = Omit<ComponentPropsWithRef<'input'>, 'size' | 'type'> & {
  label?: string
  description?: string
  variant?: ControlVariant
  size?: ComponentSize
  invalid?: boolean
}

export function Radio({
  label,
  description,
  variant = 'primary',
  size = 'md',
  invalid = false,
  disabled,
  id,
  className,
  ...props
}: RadioProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId

  return (
    <label
      htmlFor={fieldId}
      className={cx('ds-choice-item', className)}
      data-variant={variant}
      data-size={size}
      data-disabled={disabled ? 'true' : undefined}
      data-invalid={invalid ? 'true' : undefined}
    >
      <input
        {...props}
        id={fieldId}
        type="radio"
        disabled={disabled}
        className="ds-choice-native"
      />
      <span className="ds-radio-circle" aria-hidden="true">
        <span className="ds-radio-dot" />
      </span>
      {(label || description) && (
        <span className="ds-choice-copy">
          {label && <span className="ds-choice-title">{label}</span>}
          {description && <span className="ds-choice-desc">{description}</span>}
        </span>
      )}
    </label>
  )
}

export type RadioOption = {
  value: string
  label: string
  description?: string
  disabled?: boolean
}

export type RadioGroupProps = {
  name?: string
  label?: string
  options: RadioOption[]
  value: string
  onValueChange: (value: string) => void
  variant?: ControlVariant
  size?: ComponentSize
  orientation?: 'vertical' | 'horizontal'
  disabled?: boolean
  loading?: boolean
  error?: string
  className?: string
}

export function RadioGroup({
  name,
  label,
  options,
  value,
  onValueChange,
  variant = 'primary',
  size = 'md',
  orientation = 'vertical',
  disabled = false,
  loading = false,
  error,
  className,
}: RadioGroupProps) {
  const generatedName = useId()
  const errorId = useId()
  const groupName = name ?? generatedName
  const isDisabled = Boolean(disabled || loading)

  return (
    <fieldset
      className={cx('ds-choice-group', className)}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-describedby={error ? errorId : undefined}
    >
      {label && <legend>{label}</legend>}
      <div className="ds-choice-list" data-orientation={orientation}>
        {options.map((option) => (
          <Radio
            key={option.value}
            name={groupName}
            value={option.value}
            label={option.label}
            description={option.description}
            variant={variant}
            size={size}
            invalid={Boolean(error)}
            disabled={isDisabled || option.disabled}
            checked={value === option.value}
            onChange={() => onValueChange(option.value)}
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
