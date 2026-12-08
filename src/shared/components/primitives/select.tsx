import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, CircleAlert, LoaderCircle, Search, X } from 'lucide-react'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { clampFloatingPosition, cx } from '../ui-utils'

export type SelectOption = {
  value: string
  label: string
  disabled?: boolean
}

type BaseSelectProps = {
  label?: string
  hint?: string
  error?: string
  variant?: ControlVariant
  size?: ComponentSize
  loading?: boolean
  required?: boolean
  disabled?: boolean
  placeholder?: string
  options?: SelectOption[]
  wrapperClassName?: string
  id?: string
}

export type SingleSelectProps = BaseSelectProps &
  Omit<ComponentPropsWithRef<'select'>, 'size' | 'multiple' | 'children'> & {
    multiple?: false
    children?: ReactNode
    onValueChange?: (value: string) => void
  }

export type MultiSelectProps = BaseSelectProps & {
  multiple: true
  values: string[]
  onValuesChange: (values: string[]) => void
  options: SelectOption[]
  searchable?: boolean
  searchPlaceholder?: string
  emptyText?: string
  className?: string
  'aria-describedby'?: string
}

export type SelectProps = SingleSelectProps | MultiSelectProps

export function Select(props: SelectProps) {
  if (props.multiple) {
    return <MultiSelect {...props} />
  }
  return <SingleSelect {...props} />
}

function SingleSelect({
  label,
  hint,
  error,
  variant = 'primary',
  size = 'md',
  loading = false,
  required,
  disabled,
  placeholder,
  options,
  children,
  onValueChange,
  onChange,
  id,
  className,
  wrapperClassName,
  'aria-describedby': describedBy,
  ...rest
}: SingleSelectProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`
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
        <select
          {...rest}
          id={fieldId}
          required={required}
          disabled={isDisabled}
          aria-invalid={error ? true : undefined}
          aria-busy={loading || undefined}
          aria-describedby={described}
          className={cx('ds-input-el ds-select-native', className)}
          onChange={(event) => {
            onChange?.(event)
            onValueChange?.(event.target.value)
          }}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options
            ? options.map((option) => (
                <option key={option.value} value={option.value} disabled={option.disabled}>
                  {option.label}
                </option>
              ))
            : children}
        </select>
        <span className="ds-select-chevron" aria-hidden="true">
          {loading ? <LoaderCircle className="spin" size={16} /> : <ChevronDown size={16} />}
        </span>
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

function MultiSelect({
  label,
  hint,
  error,
  variant = 'primary',
  size = 'md',
  loading = false,
  required,
  disabled,
  placeholder = 'Chọn nhiều giá trị…',
  options,
  values,
  onValuesChange,
  searchable = true,
  searchPlaceholder = 'Tìm lựa chọn…',
  emptyText = 'Không tìm thấy lựa chọn phù hợp.',
  id,
  className,
  wrapperClassName,
  'aria-describedby': describedBy,
}: MultiSelectProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const labelId = `${fieldId}-label`
  const listboxId = `${fieldId}-listbox`
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`
  const isDisabled = Boolean(disabled || loading)
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [highlighted, setHighlighted] = useState(0)
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(
    null,
  )
  const triggerRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return options
    return options.filter((opt) => opt.label.toLowerCase().includes(q))
  }, [options, search])

  const selectedOptions = useMemo(
    () => options.filter((opt) => values.includes(opt.value)),
    [options, values],
  )

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    setPosition(
      clampFloatingPosition(rect, { width: Math.max(rect.width, 240), preferredHeight: 280 }),
    )
  }, [])

  const close = useCallback((restoreFocus = false) => {
    setOpen(false)
    setSearch('')
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    if (!open) return
    updatePosition()
    const onOutside = (event: Event) => {
      const target = event.target
      if (
        target instanceof Node &&
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        close()
      }
    }
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close(true)
      }
    }
    document.addEventListener('pointerdown', onOutside)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      document.removeEventListener('pointerdown', onOutside)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, close, updatePosition])

  function toggleValue(optionValue: string) {
    if (isDisabled) return
    if (values.includes(optionValue)) {
      onValuesChange(values.filter((v) => v !== optionValue))
    } else {
      onValuesChange([...values, optionValue])
    }
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (isDisabled) return
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        setHighlighted(0)
        setOpen(true)
      } else if (filtered[highlighted] && !filtered[highlighted].disabled) {
        toggleValue(filtered[highlighted].value)
      }
    } else if (event.key === 'ArrowUp' && open) {
      event.preventDefault()
      setHighlighted((prev) => Math.max(0, prev - 1))
    }
  }

  const described =
    [describedBy, hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cx('ds-field ds-multiselect', wrapperClassName)}>
      {label && (
        <span id={labelId} className={cx('ds-label', size !== 'md' && `ds-label-${size}`)}>
          {label}
          {required && (
            <span className="ds-required" aria-hidden="true">
              *
            </span>
          )}
        </span>
      )}
      <div
        ref={triggerRef}
        id={fieldId}
        role="combobox"
        tabIndex={isDisabled ? -1 : 0}
        aria-labelledby={label ? labelId : undefined}
        aria-label={!label ? placeholder : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-invalid={error ? true : undefined}
        aria-disabled={isDisabled || undefined}
        aria-busy={loading || undefined}
        aria-describedby={described}
        className={cx('ds-control-box ds-select-trigger', className)}
        data-variant={variant}
        data-size={size}
        data-invalid={error ? 'true' : undefined}
        data-disabled={isDisabled ? 'true' : undefined}
        onClick={() => {
          if (!isDisabled) setOpen((prev) => !prev)
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <div className="ds-select-value-area">
          {selectedOptions.length === 0 ? (
            <span className="ds-select-placeholder">{placeholder}</span>
          ) : (
            selectedOptions.map((item) => (
              <span key={item.value} className="ds-select-chip">
                <span>{item.label}</span>
                <button
                  type="button"
                  aria-label={`Bỏ chọn ${item.label}`}
                  disabled={isDisabled}
                  onClick={(event) => {
                    event.stopPropagation()
                    toggleValue(item.value)
                  }}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </span>
            ))
          )}
        </div>
        <span className="ds-control-icon" aria-hidden="true">
          {loading ? <LoaderCircle className="spin" size={16} /> : <ChevronDown size={16} />}
        </span>
      </div>
      {open &&
        position &&
        createPortal(
          <div
            ref={popoverRef}
            className="ds-select-popover"
            style={{ top: position.top, left: position.left, width: position.width }}
          >
            {searchable && (
              <div className="ds-select-search-wrap">
                <div className="ds-control-box" data-size="sm" data-variant="secondary">
                  <Search size={14} className="ds-control-icon" aria-hidden="true" />
                  <input
                    type="search"
                    className="ds-input-el"
                    value={search}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    onChange={(event) => {
                      setSearch(event.target.value)
                      setHighlighted(0)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'ArrowDown') {
                        event.preventDefault()
                        setHighlighted((prev) => Math.min(filtered.length - 1, prev + 1))
                      } else if (event.key === 'ArrowUp') {
                        event.preventDefault()
                        setHighlighted((prev) => Math.max(0, prev - 1))
                      } else if (event.key === 'Enter' && filtered[highlighted]) {
                        event.preventDefault()
                        if (!filtered[highlighted].disabled)
                          toggleValue(filtered[highlighted].value)
                      }
                    }}
                  />
                </div>
              </div>
            )}
            <ul
              id={listboxId}
              role="listbox"
              aria-multiselectable="true"
              aria-labelledby={label ? labelId : undefined}
              className="ds-select-options"
            >
              {filtered.length === 0 ? (
                <li className="ds-select-empty">{emptyText}</li>
              ) : (
                filtered.map((option, index) => {
                  const selected = values.includes(option.value)
                  return (
                    <li key={option.value} role="presentation">
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        disabled={option.disabled}
                        data-highlighted={index === highlighted ? 'true' : undefined}
                        className="ds-select-option"
                        onClick={() => toggleValue(option.value)}
                      >
                        <span className="ds-checkbox-box" aria-hidden="true">
                          {selected && <Check size={13} />}
                        </span>
                        <span>{option.label}</span>
                      </button>
                    </li>
                  )
                })
              )}
            </ul>
          </div>,
          document.body,
        )}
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
