import { useEffect, useState, type FormEvent } from 'react'
import { Search, X } from 'lucide-react'
import { Button } from '../button'
import { Input } from '../primitives/input'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { cx } from '../ui-utils'

export type SearchBarProps = {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  onSearch?: (value: string) => void
  placeholder?: string
  label?: string
  submitLabel?: string
  showSubmit?: boolean
  embedded?: boolean
  clearable?: boolean
  debounceMs?: number
  variant?: ControlVariant
  size?: ComponentSize
  loading?: boolean
  disabled?: boolean
  error?: string
  className?: string
  id?: string
}

export function SearchBar({
  value,
  defaultValue = '',
  onValueChange,
  onSearch,
  placeholder = 'Tìm kiếm…',
  label,
  submitLabel = 'Tìm kiếm',
  showSubmit = true,
  embedded = false,
  clearable = true,
  debounceMs = 0,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  error,
  className,
  id,
}: SearchBarProps) {
  const [internal, setInternal] = useState(defaultValue)
  const current = value !== undefined ? value : internal

  useEffect(() => {
    if (!debounceMs || !onSearch) return
    const handle = setTimeout(() => {
      onSearch(current)
    }, debounceMs)
    return () => clearTimeout(handle)
  }, [current, debounceMs, onSearch])

  function updateValue(next: string) {
    if (value === undefined) setInternal(next)
    onValueChange?.(next)
  }

  function handleSubmit(event: FormEvent<HTMLElement>) {
    event.preventDefault()
    if (!disabled && !loading) onSearch?.(current)
  }

  const Container = embedded ? 'div' : 'form'

  return (
    <Container
      role="search"
      className={cx('ds-searchbar', className)}
      onSubmit={embedded ? undefined : handleSubmit}
      onKeyDown={
        embedded
          ? (event) => {
              if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
                handleSubmit(event)
              }
            }
          : undefined
      }
    >
      <Input
        id={id}
        type="search"
        label={label}
        aria-label={!label ? placeholder : undefined}
        value={current}
        placeholder={placeholder}
        variant={variant}
        size={size}
        loading={loading}
        disabled={disabled}
        error={error}
        startIcon={<Search size={size === 'sm' ? 15 : 17} />}
        endAdornment={
          clearable &&
          current && (
            <button
              type="button"
              className="ds-control-action"
              aria-label="Xóa từ khóa"
              disabled={disabled || loading}
              onClick={() => {
                updateValue('')
                onSearch?.('')
              }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )
        }
        onChange={(event) => updateValue(event.target.value)}
      />
      {showSubmit && (
        <Button
          type={embedded ? 'button' : 'submit'}
          onClick={embedded ? handleSubmit : undefined}
          size={size}
          variant="primary"
          busy={loading}
          disabled={disabled}
        >
          {submitLabel}
        </Button>
      )}
    </Container>
  )
}
