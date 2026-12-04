import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { apiStream } from '@/shared/api/client'
import { ApiError } from '@/shared/api/errors'
import { session } from '@/shared/auth/session'
import { useAuth } from '@/shared/auth/use-auth'
import { bookingKeys } from '@/features/bookings/keys'
import { paymentKeys } from '@/features/payments/keys'
import { consumeEventStream } from './event-stream'
import { notificationKeys, useUnreadNotifications } from './queries'
import { NotificationDropdown } from './notification-dropdown'

export function NotificationCenter() {
  const { user } = useAuth()
  return user ? (
    <AuthenticatedNotifications key={session.getSessionId() + ':' + user.id} userId={user.id} />
  ) : null
}
function AuthenticatedNotifications({ userId }: { userId: string }) {
  const unread = useUnreadNotifications()
  const location = useLocation()
  const client = useQueryClient()
  const [connected, setConnected] = useState(false)
  useEffect(() => {
    let stopped = false
    let controller: AbortController | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    let coalesce: ReturnType<typeof setTimeout> | undefined
    let failures = 0
    const active = () => !stopped && session.getSnapshot().user?.id === userId
    const visible = () => document.visibilityState !== 'hidden'
    function synchronize() {
      if (coalesce || !active()) return
      coalesce = setTimeout(() => {
        coalesce = undefined
        if (!active()) return
        void Promise.all([
          client.invalidateQueries({ queryKey: notificationKeys.all(userId) }),
          client.invalidateQueries({ queryKey: bookingKeys.all(userId) }),
          client.invalidateQueries({ queryKey: paymentKeys.all(userId) }),
          client.invalidateQueries({ queryKey: ['court-availability'] }),
        ])
      }, 200)
    }
    async function connect() {
      clearTimeout(retry)
      controller?.abort()
      if (!active() || document.visibilityState === 'hidden' || !navigator.onLine) return
      const current = new AbortController()
      let retryAllowed = true
      controller = current
      try {
        const response = await apiStream('/notifications/stream', current.signal)
        if (!active() || current.signal.aborted) {
          await response.body?.cancel()
          return
        }
        if (!response.body) throw new Error('Missing event stream body')
        setConnected(true)
        await consumeEventStream(response.body, current.signal, (event) => {
          if (!active()) return
          if (['ready', 'notification.sync', 'notification.changed'].includes(event.event)) {
            failures = 0
            synchronize()
          }
        })
      } catch (error) {
        if (error instanceof ApiError && [401, 403].includes(error.status)) retryAllowed = false
      } finally {
        if (controller === current && active()) {
          setConnected(false)
          if (retryAllowed && !current.signal.aborted && visible() && navigator.onLine) {
            failures++
            retry = setTimeout(
              () => void connect(),
              Math.min(30_000, 1000 * 2 ** Math.min(failures, 5)),
            )
          }
        }
      }
    }
    function resume() {
      if (document.visibilityState === 'hidden' || !navigator.onLine) {
        clearTimeout(retry)
        controller?.abort()
        setConnected(false)
      } else {
        synchronize()
        void connect()
      }
    }
    void connect()
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
    window.addEventListener('offline', resume)
    return () => {
      stopped = true
      clearTimeout(retry)
      clearTimeout(coalesce)
      controller?.abort()
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
      window.removeEventListener('offline', resume)
    }
  }, [client, userId])
  return (
    <NotificationDropdown
      key={location.key}
      unreadCount={unread.data?.unreadCount}
      unreadFailed={unread.isError}
      connected={connected}
      refreshUnread={() => void unread.refetch()}
    />
  )
}
