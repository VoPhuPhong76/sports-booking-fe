import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronLeft, ChevronRight, CircleAlert, LoaderCircle, X } from 'lucide-react'
import { useNow } from '@/shared/hooks/use-now'
import { Button } from '../button'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { clampFloatingPosition, cx } from '../ui-utils'

export type DatePickerProps = {
  id?: string
  name?: string
  label?: string
  hint?: string
  error?: string
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  min?: string
  max?: string
  placeholder?: string
  variant?: ControlVariant
  size?: ComponentSize
  disabled?: boolean
  loading?: boolean
  required?: boolean
  clearable?: boolean
  className?: string
  wrapperClassName?: string
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

function toIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseIsoDate(iso?: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const [y, m, d] = iso.split('-').map(Number)
  const parsed = new Date(y, m - 1, d)
  if (parsed.getFullYear() !== y || parsed.getMonth() !== m - 1 || parsed.getDate() !== d) {
    return null
  }
  return parsed
}

function formatDisplayDate(iso: string): string {
  const parsed = parseIsoDate(iso)
  if (!parsed) return iso
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parsed)
}

export function DatePicker({
  id,
  name,
  label,
  hint,
  error,
  value,
  defaultValue = '',
  onValueChange,
  min,
  max,
  placeholder = 'Chọn ngày',
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  required = false,
  clearable = true,
  className,
  wrapperClassName,
}: DatePickerProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const labelId = `${fieldId}-label`
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`
  const popoverId = `${fieldId}-calendar`
  const isDisabled = Boolean(disabled || loading)

  const [internalValue, setInternalValue] = useState(defaultValue)
  const selectedValue = value !== undefined ? value : internalValue
  const selectedDate = parseIsoDate(selectedValue)
  const now = useNow(60_000)
  const todayIso = toIsoDate(new Date(now))

  const [open, setOpen] = useState(false)
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const base = selectedDate ?? new Date()
    return new Date(base.getFullYear(), base.getMonth(), 1)
  })
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(
    null,
  )
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const setSelected = useCallback(
    (next: string) => {
      if (value === undefined) setInternalValue(next)
      onValueChange?.(next)
    },
    [value, onValueChange],
  )

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    setPosition(clampFloatingPosition(rect, { width: 308, preferredHeight: 340 }))
  }, [])

  const close = useCallback((restoreFocus = false) => {
    setOpen(false)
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
    const onKey = (event: KeyboardEvent) => {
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

  const days = useMemo(() => {
    const year = viewMonth.getFullYear()
    const month = viewMonth.getMonth()
    const firstDay = new Date(year, month, 1)
    const offset = (firstDay.getDay() + 6) % 7
    const start = new Date(year, month, 1 - offset)
    return Array.from({ length: 42 }, (_, idx) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + idx)
      const iso = toIsoDate(date)
      const outside = date.getMonth() !== month
      const outOfRange = Boolean((min && iso < min) || (max && iso > max))
      return { date, iso, outside, outOfRange }
    })
  }, [viewMonth, min, max])

  const monthHeading = new Intl.DateTimeFormat('vi-VN', {
    month: 'long',
    year: 'numeric',
  }).format(viewMonth)

  const described = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cx('ds-field ds-datepicker', wrapperClassName)}>
      {label && (
        <label
          id={labelId}
          htmlFor={fieldId}
          className={cx('ds-label', size !== 'md' && `ds-label-${size}`)}
        >
          {label}
          {required && (
            <span className="ds-required" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {name && <input type="hidden" name={name} value={selectedValue} />}
      <button
        ref={triggerRef}
        id={fieldId}
        type="button"
        disabled={isDisabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-labelledby={label ? labelId : undefined}
        aria-invalid={error ? true : undefined}
        aria-busy={loading || undefined}
        aria-describedby={described}
        className={cx('ds-control-box ds-datepicker-trigger', className)}
        data-variant={variant}
        data-size={size}
        data-invalid={error ? 'true' : undefined}
        data-disabled={isDisabled ? 'true' : undefined}
        onClick={() => {
          if (isDisabled) return
          if (!open) {
            const base = selectedDate ?? new Date()
            setViewMonth(new Date(base.getFullYear(), base.getMonth(), 1))
          }
          setOpen((prev) => !prev)
        }}
      >
        <span className={selectedValue ? undefined : 'ds-select-placeholder'}>
          {selectedValue ? formatDisplayDate(selectedValue) : placeholder}
        </span>
        <span className="ds-control-icon" aria-hidden="true">
          {loading ? <LoaderCircle className="spin" size={16} /> : <CalendarDays size={16} />}
        </span>
      </button>
      {open &&
        position &&
        createPortal(
          <div
            ref={popoverRef}
            id={popoverId}
            role="dialog"
            aria-label="Chọn ngày trên lịch"
            className="ds-datepicker-popover"
            style={{ top: position.top, left: position.left }}
          >
            <div className="ds-datepicker-header">
              <button
                type="button"
                className="ds-control-action"
                aria-label="Tháng trước"
                onClick={() =>
                  setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
                }
              >
                <ChevronLeft size={17} aria-hidden="true" />
              </button>
              <span className="ds-datepicker-month" aria-live="polite">
                {monthHeading}
              </span>
              <button
                type="button"
                className="ds-control-action"
                aria-label="Tháng sau"
                onClick={() =>
                  setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
                }
              >
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
            <div className="ds-datepicker-weekdays" aria-hidden="true">
              {WEEKDAYS.map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
            <div className="ds-datepicker-grid" role="grid" aria-label={monthHeading}>
              {days.map((day) => {
                const isSelected = selectedValue === day.iso
                const isToday = day.iso === todayIso
                return (
                  <button
                    key={day.iso}
                    type="button"
                    role="gridcell"
                    className="ds-datepicker-day"
                    aria-label={formatDisplayDate(day.iso)}
                    aria-selected={isSelected}
                    disabled={day.outOfRange}
                    data-outside={day.outside ? 'true' : undefined}
                    data-today={isToday ? 'true' : undefined}
                    onClick={() => {
                      setSelected(day.iso)
                      close(true)
                    }}
                  >
                    {day.date.getDate()}
                  </button>
                )
              })}
            </div>
            <div className="ds-datepicker-footer">
              <Button
                variant="ghost"
                size="sm"
                disabled={Boolean((min && todayIso < min) || (max && todayIso > max))}
                onClick={() => {
                  setSelected(todayIso)
                  close(true)
                }}
              >
                Hôm nay
              </Button>
              {clearable && selectedValue && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelected('')
                    close(true)
                  }}
                >
                  <X size={13} aria-hidden="true" /> Xóa
                </Button>
              )}
            </div>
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
