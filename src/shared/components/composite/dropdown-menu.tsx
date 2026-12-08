import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, LoaderCircle } from 'lucide-react'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { clampFloatingPosition, cx } from '../ui-utils'
import { Button, type ButtonVariant } from '../button'
import { DropdownMenuContext, useDropdownMenuContext } from './dropdown-menu-context'

export type DropdownMenuProps = {
  children: ReactNode
  variant?: ControlVariant
  size?: ComponentSize
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function DropdownMenu({
  children,
  variant = 'primary',
  size = 'md',
  open: controlledOpen,
  onOpenChange,
}: DropdownMenuProps) {
  const [internalOpen, setInternalOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen

  const setOpen = useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) setInternalOpen(next)
      onOpenChange?.(next)
    },
    [controlledOpen, onOpenChange],
  )

  return (
    <DropdownMenuContext.Provider value={{ open, setOpen, menuId, triggerRef, variant, size }}>
      {children}
    </DropdownMenuContext.Provider>
  )
}

export type DropdownMenuTriggerProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'ref'> & {
  variant?: ButtonVariant
  loading?: boolean
  showChevron?: boolean
}

export function DropdownMenuTrigger({
  children,
  variant = 'secondary',
  loading = false,
  showChevron = true,
  className,
  onClick,
  onKeyDown,
  ...props
}: DropdownMenuTriggerProps) {
  const { open, setOpen, menuId, triggerRef, size } = useDropdownMenuContext()

  return (
    <Button
      {...props}
      ref={triggerRef}
      variant={variant}
      size={size}
      busy={loading}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={open ? menuId : undefined}
      className={className}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) setOpen(!open)
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (!event.defaultPrevented && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
          event.preventDefault()
          setOpen(true)
        }
      }}
    >
      {children}
      {showChevron && <ChevronDown size={15} aria-hidden="true" />}
    </Button>
  )
}

export type DropdownMenuContentProps = {
  children: ReactNode
  align?: 'left' | 'right'
  width?: number
  className?: string
  'aria-label'?: string
}

export function DropdownMenuContent({
  children,
  align = 'left',
  width = 220,
  className,
  'aria-label': ariaLabel = 'Menu thao tác',
}: DropdownMenuContentProps) {
  const { open, setOpen, menuId, triggerRef, variant, size } = useDropdownMenuContext()
  const menuRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(
    null,
  )

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    setPosition(clampFloatingPosition(rect, { width, align, preferredHeight: 220 }))
  }, [triggerRef, width, align])

  useEffect(() => {
    if (!open) return
    updatePosition()
    const focusTimer = setTimeout(() => {
      const firstItem = menuRef.current?.querySelector<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)',
      )
      firstItem?.focus({ preventScroll: true })
    }, 0)

    const onOutside = (event: Event) => {
      const target = event.target
      if (
        target instanceof Node &&
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false)
      }
    }
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        triggerRef.current?.focus({ preventScroll: true })
      }
    }
    document.addEventListener('pointerdown', onOutside)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      clearTimeout(focusTimer)
      document.removeEventListener('pointerdown', onOutside)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, setOpen, triggerRef, updatePosition])

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'),
    )
    if (items.length === 0) return
    const current = items.findIndex((item) => item === document.activeElement)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      items[(current + 1) % items.length].focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      items[(current - 1 + items.length) % items.length].focus()
    } else if (event.key === 'Home') {
      event.preventDefault()
      items[0].focus()
    } else if (event.key === 'End') {
      event.preventDefault()
      items[items.length - 1].focus()
    }
  }

  if (!open) return null

  return createPortal(
    <div
      ref={menuRef}
      id={menuId}
      role="menu"
      aria-label={ariaLabel}
      className={cx('ds-menu-popover', className)}
      data-variant={variant}
      data-size={size}
      style={
        position
          ? { top: position.top, left: position.left, minWidth: position.width }
          : { top: 0, left: 0 }
      }
      onKeyDown={handleMenuKeyDown}
    >
      {children}
    </div>,
    document.body,
  )
}

export type DropdownMenuItemProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: ReactNode
  danger?: boolean
  loading?: boolean
  onSelect?: () => void
}

export function DropdownMenuItem({
  icon,
  danger = false,
  loading = false,
  disabled,
  onSelect,
  onClick,
  className,
  children,
  ...props
}: DropdownMenuItemProps) {
  const { setOpen, triggerRef } = useDropdownMenuContext()
  const isDisabled = Boolean(disabled || loading)

  return (
    <button
      {...props}
      type="button"
      role="menuitem"
      disabled={isDisabled}
      data-danger={danger ? 'true' : undefined}
      aria-busy={loading || undefined}
      className={cx('ds-menu-item', className)}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented) return
        onSelect?.()
        setOpen(false)
        triggerRef.current?.focus({ preventScroll: true })
      }}
    >
      {loading ? <LoaderCircle className="spin" size={15} aria-hidden="true" /> : icon}
      <span>{children}</span>
    </button>
  )
}

export function DropdownMenuSeparator() {
  return <div role="separator" className="ds-menu-separator" />
}

export function DropdownMenuLabel({ children }: { children: ReactNode }) {
  return <div className="ds-menu-label">{children}</div>
}
