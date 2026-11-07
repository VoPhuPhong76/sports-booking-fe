import { useRef, useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { Button } from '@/shared/components/button'
import { FormField } from '@/shared/components/form-field'
import type { IdentityField } from './form-fields'

export function IdentityForm({
  name,
  schema,
  fields,
  submitLabel,
  onSubmit,
  children,
  disabled = false,
}: {
  name: string
  schema: z.ZodType<Record<string, string>, Record<string, string>>
  fields: IdentityField[]
  submitLabel: string
  onSubmit: (values: Record<string, string>) => Promise<void>
  children?: ReactNode
  disabled?: boolean
}) {
  const [failure, setFailure] = useState('')
  const submitting = useRef(false)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Record<string, string>>({
    resolver: zodResolver(schema),
    defaultValues: Object.fromEntries(
      fields.map((field) => [field.name, field.defaultValue ?? '']),
    ),
  })
  async function submit(values: Record<string, string>) {
    if (submitting.current) return
    submitting.current = true
    setFailure('')
    try {
      await onSubmit(values)
    } catch (error) {
      setFailure(errorMessage(error))
      if (error instanceof ApiError)
        for (const [key, message] of Object.entries(error.fieldErrors ?? {})) {
          if (fields.some((field) => field.name === key)) setError(key, { message })
        }
    } finally {
      submitting.current = false
    }
  }
  return (
    <form
      aria-label={name}
      noValidate
      onSubmit={(event) => {
        void handleSubmit(submit)(event)
      }}
    >
      <fieldset disabled={disabled || isSubmitting} className="identity-fieldset">
        {fields.map(({ name: fieldName, ...field }) => (
          <FormField
            key={fieldName}
            {...field}
            id={name + '-' + fieldName}
            {...register(fieldName)}
            error={errors[fieldName]?.message}
          />
        ))}
        {children}
        <Button type="submit" busy={isSubmitting}>
          {submitLabel}
        </Button>
      </fieldset>
      {failure && (
        <p role="alert" className="auth-alert">
          {failure}
        </p>
      )}
    </form>
  )
}
