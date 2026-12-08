import {
  useEffect,
  useId,
  useRef,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { CircleAlert, X } from 'lucide-react'
import type { ComponentSize } from '../ui-types'
import { cx } from '../ui-utils'

export type ModalVariant = 'primary' | 'secondary' | 'outline' | 'danger'

export type ModalProps = {
  open: boolean
  onClose: () => void
  title?: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  variant?: ModalVariant
  size?: ComponentSize
  loading?: boolean
  error?: string
  closeOnBackdrop?: boolean
  closeOnEscape?: boolean
  className?: string
  'aria-label'?: string
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  variant = 'primary',
  size = 'md',
  loading = false,
  error,
  closeOnBackdrop = true,
  closeOnEscape = true,
  className,
  'aria-label': ariaLabel,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const lastFocusedRef = useRef<HTMLElement | null>(null)
  const headingId = useId()
  const descId = useId()

  useEffect(() => {
    if (!open) return
    lastFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const dialog = dialogRef.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (dialog) {
      if (typeof dialog.showModal === 'function') {
        try {
          if (!dialog.open) dialog.showModal()
        } catch {
          dialog.setAttribute('open', '')
        }
      } else {
        dialog.setAttribute('open', '')
      }
      const focusable = dialog.querySelector<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      )
      ;(focusable ?? dialog).focus({ preventScroll: true })
    }
    return () => {
      document.body.style.overflow = previousOverflow
      if (dialog) {
        if (typeof dialog.close === 'function') {
          try {
            if (dialog.open) dialog.close()
          } catch {
            dialog.removeAttribute('open')
          }
        } else {
          dialog.removeAttribute('open')
        }
      }
      lastFocusedRef.current?.focus({ preventScroll: true })
    }
  }, [open])

  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'Escape') {
      if (!closeOnEscape || loading) {
        event.preventDefault()
        return
      }
      event.preventDefault()
      onClose()
      return
    }
    if (event.key !== 'Tab') return
    const controls = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    )
    if (controls.length === 0) return
    const first = controls[0]
    const last = controls[controls.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  if (!open) return null

  return createPortal(
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-modal="true"
      aria-labelledby={title ? headingId : undefined}
      aria-label={!title ? ariaLabel || 'Hộp thoại' : undefined}
      aria-describedby={description ? descId : undefined}
      aria-busy={loading || undefined}
      className={cx('ds-modal', className)}
      data-variant={variant}
      data-size={size}
      onKeyDown={handleKeyDown}
      onCancel={(event) => {
        event.preventDefault()
        if (closeOnEscape && !loading) onClose()
      }}
      onClick={(event) => {
        if (!closeOnBackdrop || loading) return
        if (event.target === event.currentTarget) onClose()
      }}
    >
      {(title || description) && (
        <div className="ds-modal-header">
          <div>
            {title && (
              <h2 id={headingId} className="ds-modal-title">
                {title}
              </h2>
            )}
            {description && (
              <p id={descId} className="ds-modal-desc">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            className="ds-modal-close"
            aria-label="Đóng hộp thoại"
            disabled={loading}
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="ds-modal-body">{children}</div>
      {error && (
        <div className="ds-modal-error" role="alert">
          <span className="ds-error-text" style={{ color: 'inherit' }}>
            <CircleAlert size={15} aria-hidden="true" />
            <span>{error}</span>
          </span>
        </div>
      )}
      {footer && <div className="ds-modal-footer">{footer}</div>}
    </dialog>,
    document.body,
  )
}

export const Dialog = Modal

export function ModalHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={cx('ds-modal-header', className)} />
}

export function ModalBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={cx('ds-modal-body', className)} />
}

export function ModalFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={cx('ds-modal-footer', className)} />
}
