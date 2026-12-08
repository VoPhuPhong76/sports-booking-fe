import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, CheckCircle2, Info, LoaderCircle, X, XCircle } from 'lucide-react'
import type { ComponentSize } from '../ui-types'
import { cx } from '../ui-utils'
import { dismissToast, type ToastRecord, type ToastVariant } from './toast-store'
import { useToast } from './use-toast'

function ToastIcon({ variant, loading }: { variant: ToastVariant; loading?: boolean }) {
  if (loading) return <LoaderCircle className="spin" size={18} aria-hidden="true" />
  switch (variant) {
    case 'success':
      return <CheckCircle2 size={18} aria-hidden="true" />
    case 'warning':
      return <AlertTriangle size={18} aria-hidden="true" />
    case 'error':
      return <XCircle size={18} aria-hidden="true" />
    default:
      return <Info size={18} aria-hidden="true" />
  }
}

export type ToastItemProps = {
  item: ToastRecord
  onDismiss?: (id: string) => void
  className?: string
}

export function ToastItem({ item, onDismiss = dismissToast, className }: ToastItemProps) {
  const isAlert = item.variant === 'error' || item.variant === 'warning'
  return (
    <div
      role={isAlert ? 'alert' : 'status'}
      aria-live={isAlert ? 'assertive' : 'polite'}
      aria-busy={item.loading || undefined}
      className={cx('ds-toast', className)}
      data-variant={item.variant}
      data-size={item.size}
    >
      <span className="ds-toast-icon">
        <ToastIcon variant={item.variant} loading={item.loading} />
      </span>
      <div className="ds-toast-content">
        <p className="ds-toast-title">{item.title}</p>
        {item.description && <p className="ds-toast-desc">{item.description}</p>}
      </div>
      <button
        type="button"
        className="ds-toast-close"
        aria-label="Đóng thông báo"
        onClick={() => onDismiss(item.id)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  )
}

export type ToastViewportProps = {
  size?: ComponentSize
  className?: string
}

export function ToastViewport({ size, className }: ToastViewportProps) {
  const { toasts, dismiss } = useToast()
  if (toasts.length === 0) return null

  return createPortal(
    <div className={cx('ds-toast-viewport', className)} aria-label="Thông báo hệ thống">
      {toasts.map((item) => (
        <ToastItem key={item.id} item={size ? { ...item, size } : item} onDismiss={dismiss} />
      ))}
    </div>,
    document.body,
  )
}

export function ToastProvider({ children, size }: { children: ReactNode; size?: ComponentSize }) {
  return (
    <>
      {children}
      <ToastViewport size={size} />
    </>
  )
}
