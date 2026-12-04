import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import { Bell, Check, CheckCheck, ChevronLeft, ChevronRight, RefreshCw, X } from 'lucide-react'
import { errorMessage } from '@/shared/api/errors'
import { useWorkspace } from '@/shared/hooks/use-workspace'
import { useNavigationIntent } from '@/shared/hooks/use-navigation-intent'
import { readUuid } from '@/shared/utils/record-filters'
import { formatBookingTime } from '@/features/bookings/presentation'
import { useNotifications, useReadNotification } from './queries'
import type { Notification } from './api'

type Props = {
  unreadCount?: number
  unreadFailed: boolean
  connected: boolean
  refreshUnread: () => void
}
type Position = { top: number; left: number; width: number; maxHeight: number }

export function NotificationDropdown({
  unreadCount,
  unreadFailed,
  connected,
  refreshUnread,
}: Props) {
  const [open, setOpen] = useState(false)
  const [page, setPage] = useState(0)
  const [position, setPosition] = useState<Position | null>(null)
  const [opening, setOpening] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const submitting = useRef(false)
  const actionVersion = useRef(0)
  const id = useId()
  const notifications = useNotifications(page, open)
  const mark = useReadNotification()
  const navigate = useNavigate()
  const workspace = useWorkspace()
  const captureNavigation = useNavigationIntent()
  const updatePosition = useCallback(() => {
    const rect = trigger.current?.getBoundingClientRect()
    if (!rect) return
    const width = Math.min(400, window.innerWidth - 24)
    const top = Math.max(12, rect.bottom + 10)
    setPosition({
      width,
      top,
      left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)),
      maxHeight: Math.max(0, window.innerHeight - top - 12),
    })
  }, [])
  const close = useCallback((restoreFocus = false) => {
    actionVersion.current++
    setOpen(false)
    if (restoreFocus) trigger.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    if (!open) return
    panel.current?.focus({ preventScroll: true })
    const outside = (event: Event) => {
      const target = event.target
      if (
        target instanceof Node &&
        !trigger.current?.contains(target) &&
        !panel.current?.contains(target)
      )
        close()
    }
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close(true)
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', keydown)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    const observer =
      typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(updatePosition)
    if (trigger.current) observer?.observe(trigger.current)
    return () => {
      observer?.disconnect()
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', keydown)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, close, updatePosition])
  useEffect(
    () => () => {
      actionVersion.current++
    },
    [],
  )
  function show() {
    mark.reset()
    setPage(0)
    updatePosition()
    setOpen(true)
  }
  async function markRead(notificationId: string | null) {
    if (submitting.current) return
    submitting.current = true
    setOpening(true)
    try {
      await mark.mutateAsync(notificationId)
    } catch {
      /* Keep the dropdown open and show the mutation error. */
    } finally {
      submitting.current = false
      setOpening(false)
    }
  }
  async function openNotification(item: Notification) {
    if (submitting.current) return
    submitting.current = true
    setOpening(true)
    const currentAction = ++actionVersion.current
    const stillHere = captureNavigation()
    const resourceId = readUuid(item.resourceId)
    const target =
      resourceId &&
      (item.resourceType === 'BOOKING'
        ? workspace.booking(resourceId)
        : item.resourceType === 'PAYMENT'
          ? workspace.payment(resourceId)
          : null)
    try {
      if (!item.readAt) await mark.mutateAsync(item.id)
      if (target && currentAction === actionVersion.current && stillHere()) {
        close()
        navigate(target)
      }
    } catch {
      /* Read errors remain visible; do not navigate after an unsuccessful read. */
    } finally {
      submitting.current = false
      setOpening(false)
    }
  }
  const count = unreadCount || 0
  const busy = mark.isPending || opening
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="notification-link"
        aria-label={'Thông báo' + (count ? `, ${count} chưa đọc` : '')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={
          connected ? 'Thông báo đang cập nhật trực tiếp' : 'Thông báo tự động kiểm tra định kỳ'
        }
        onClick={() => (open ? close() : show())}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            if (!open) show()
          }
        }}
      >
        <Bell size={20} aria-hidden="true" />
        {count > 0 && (
          <span className="notification-count" aria-hidden="true">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open &&
        position &&
        createPortal(
          <div
            ref={panel}
            id={id}
            role="dialog"
            aria-labelledby={id + '-title'}
            tabIndex={-1}
            className="notification-dropdown"
            style={position}
          >
            <div className="notification-dropdown-heading">
              <div>
                <h2 id={id + '-title'}>Thông báo</h2>
                <p>
                  {unreadCount === undefined
                    ? 'Đang tải số chưa đọc…'
                    : `${unreadCount} thông báo chưa đọc`}
                </p>
              </div>
              <button
                type="button"
                className="notification-icon-button"
                aria-label="Đóng thông báo"
                onClick={() => close(true)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="notification-dropdown-tools">
              <button
                type="button"
                disabled={notifications.isFetching}
                onClick={() => {
                  void notifications.refetch()
                  refreshUnread()
                }}
              >
                <RefreshCw size={15} aria-hidden="true" />
                Cập nhật
              </button>
              <button type="button" disabled={!count || busy} onClick={() => void markRead(null)}>
                <CheckCheck size={16} aria-hidden="true" />
                Đánh dấu tất cả đã đọc
              </button>
            </div>
            {mark.isError && (
              <p className="notification-dropdown-error" role="alert">
                {errorMessage(mark.error)}
              </p>
            )}
            {unreadFailed && (
              <p className="notification-dropdown-error" role="alert">
                Chưa tải được số chưa đọc. Bạn có thể bấm Cập nhật để thử lại.
              </p>
            )}
            <div className="notification-dropdown-content" aria-busy={notifications.isFetching}>
              {notifications.isPending ? (
                <p className="notification-dropdown-message" role="status">
                  Đang tải thông báo…
                </p>
              ) : notifications.isError ? (
                <div className="notification-dropdown-message">
                  <p role="alert">Chưa tải được thông báo.</p>
                  <button type="button" onClick={() => void notifications.refetch()}>
                    Tải lại thông báo
                  </button>
                </div>
              ) : (
                <>
                  {!notifications.data.items.length && (
                    <p className="notification-dropdown-message">Chưa có thông báo.</p>
                  )}
                  <ul className="notification-dropdown-list">
                    {notifications.data.items.map((item) => (
                      <li
                        key={item.id}
                        className={'notification-dropdown-row' + (!item.readAt ? ' unread' : '')}
                      >
                        <button
                          type="button"
                          className="notification-item"
                          disabled={busy}
                          onClick={() => void openNotification(item)}
                        >
                          <span className="notification-item-title">
                            {item.title}
                            {!item.readAt && (
                              <span className="notification-unread-dot" aria-label="Chưa đọc" />
                            )}
                          </span>
                          <span className="notification-item-body">{item.body}</span>
                          <time dateTime={item.createdAt}>{formatBookingTime(item.createdAt)}</time>
                        </button>
                        {!item.readAt && (
                          <button
                            type="button"
                            className="notification-icon-button notification-mark-read"
                            disabled={busy}
                            aria-label={'Đánh dấu đã đọc: ' + item.title}
                            onClick={() => void markRead(item.id)}
                          >
                            <Check size={16} aria-hidden="true" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            {notifications.data && notifications.data.pagination.totalPages > 1 && (
              <nav className="notification-dropdown-pagination" aria-label="Phân trang thông báo">
                <button
                  type="button"
                  className="notification-icon-button"
                  aria-label="Trang thông báo trước"
                  disabled={
                    !notifications.data.pagination.hasPrevious || notifications.isFetching || busy
                  }
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <span>
                  Trang {page + 1} / {notifications.data.pagination.totalPages}
                </span>
                <button
                  type="button"
                  className="notification-icon-button"
                  aria-label="Trang thông báo sau"
                  disabled={
                    !notifications.data.pagination.hasNext || notifications.isFetching || busy
                  }
                  onClick={() => setPage(page + 1)}
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </nav>
            )}
          </div>,
          document.body,
        )}
    </>
  )
}
