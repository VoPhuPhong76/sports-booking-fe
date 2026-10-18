import type { ComponentProps } from 'react'

type Props = ComponentProps<'input'> & { label: string; error?: string }

export function FormField({ label, error, ...props }: Props) {
  const errorId = props.id ? props.id + '-error' : undefined
  return (
    <div className="form-field">
      <label htmlFor={props.id}>{label}</label>
      <input
        {...props}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
      />
      {error && (
        <p id={errorId} className="field-error">
          {error}
        </p>
      )}
    </div>
  )
}
