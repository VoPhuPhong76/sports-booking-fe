import { useId, type ComponentProps } from 'react'
import { CircleAlert, type LucideIcon } from 'lucide-react'

type Props = ComponentProps<'input'> & { label: string; error?: string; icon?: LucideIcon }

export function FormField({
  label,
  error,
  icon: Icon,
  id,
  'aria-describedby': describedBy,
  ...props
}: Props) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const errorId = fieldId + '-error'
  return (
    <div className="form-field">
      <label htmlFor={fieldId}>{label}</label>
      <div className="form-input-wrap">
        {Icon && <Icon size={18} aria-hidden="true" />}
        <input
          {...props}
          id={fieldId}
          aria-invalid={Boolean(error)}
          aria-describedby={[describedBy, error && errorId].filter(Boolean).join(' ') || undefined}
        />
      </div>
      {error && (
        <p id={errorId} className="field-error">
          <CircleAlert size={14} aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  )
}
