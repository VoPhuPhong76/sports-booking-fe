import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useQueries, useQuery } from '@tanstack/react-query'
import { ArrowRight, Clock3, Minus } from 'lucide-react'
import { useAuth } from '@/shared/auth/use-auth'
import { session } from '@/shared/auth/session'
import { withCurrentUser } from '@/shared/auth/require-user'
import { useNow } from '@/shared/hooks/use-now'
import { formatMoney } from '@/shared/utils/format'
import { paymentsApi } from '@/features/payments/api'
import { paymentKeys } from '@/features/payments/keys'
import { paymentNeedsReview } from '@/features/payments/checkout-policy'
import { bookingsApi } from '../api'
import { bookingKeys } from '../keys'
import { holdTimeRemaining } from '../presentation'
import { bookingFlowPath, pendingBookingsForUser, readPendingBookings } from '../pending-bookings'

export function PendingBookingReminder() {
  const { user, status } = useAuth()
  if (
    status !== 'authenticated' ||
    !user?.roles.includes('CUSTOMER') ||
    user.roles.includes('ADMIN')
  )
    return null
  return <CustomerReminder key={session.getSessionId() + ':' + user.id} userId={user.id} />
}

function CustomerReminder({ userId }: { userId: string }) {
  const location = useLocation()
  const inFlow = bookingFlowPath(location.pathname)
  const now = useNow()
  const [collapsedId, setCollapsedId] = useState('')
  const pending = useQuery({
    queryKey: [...bookingKeys.all(userId), 'pending-reminder'],
    queryFn: ({ signal }) => withCurrentUser(userId, () => readPendingBookings(signal)),
    enabled: !inFlow,
    staleTime: 0,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  })
  const candidates = pendingBookingsForUser(pending.data || [], userId, now)
  // Observe reads already made by checkout/result pages, without issuing more requests.
  // A just-paid or cancelled booking must not reappear from an older list snapshot.
  const details = useQueries({
    queries: candidates.map((booking) => ({
      queryKey: bookingKeys.detail(userId, booking.id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        withCurrentUser(userId, () => bookingsApi.detail(booking.id, signal)),
      enabled: false,
    })),
  })
  const payments = useQueries({
    queries: candidates.map((booking) => ({
      queryKey: paymentKeys.forBooking(userId, booking.id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        withCurrentUser(userId, () => paymentsApi.forBooking(booking.id, signal)),
      enabled: false,
    })),
  })
  const active = candidates.filter((_, index) => {
    const detail = details[index].data
    if (detail && !pendingBookingsForUser([detail], userId, now).length) return false
    return !payments[index].data?.some((payment) => payment.status === 'SUCCEEDED')
  })
  const booking = active[0]
  if (inFlow || !pending.isSuccess || !booking) return null
  const collapsed = collapsedId === booking.id
  const needsReview =
    payments[candidates.findIndex((item) => item.id === booking.id)].data?.some(paymentNeedsReview)
  const destination = '/bookings/' + encodeURIComponent(booking.id)
  return (
    <aside
      className={'pending-booking-reminder' + (collapsed ? ' collapsed' : '')}
      aria-label="Nhắc tiếp tục đặt sân"
    >
      <div className="pending-reminder-heading">
        <Clock3 size={19} aria-hidden="true" />
        {collapsed ? (
          <button
            type="button"
            className="pending-reminder-expand"
            aria-label="Mở lời nhắc đặt sân"
            aria-expanded="false"
            onClick={() => setCollapsedId('')}
          >
            Lượt đặt đang chờ
          </button>
        ) : (
          <h2>Bạn có lượt đặt chưa thanh toán</h2>
        )}
        {!collapsed && (
          <button
            type="button"
            className="pending-reminder-collapse"
            aria-label="Thu gọn lời nhắc đặt sân"
            onClick={() => setCollapsedId(booking.id)}
          >
            <Minus size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {!collapsed && (
        <>
          <p className="pending-reminder-code">
            {booking.bookingCode} · {formatMoney(booking.totalAmount)}
          </p>
          <p>
            {needsReview
              ? 'Giao dịch cần xác minh. Mở lượt đặt để kiểm tra kết quả.'
              : 'Sân đang được giữ cho bạn. Tiếp tục trước khi hết thời gian thanh toán.'}
          </p>
        </>
      )}
      <div className="pending-reminder-actions">
        <span>
          Còn{' '}
          <strong aria-label="Thời gian còn lại để thanh toán">
            {holdTimeRemaining(booking.holdExpiresAt, now)}
          </strong>
        </span>
        <Link to={destination} className="button button-primary" state={{ from: '/bookings' }}>
          {needsReview ? 'Kiểm tra lượt đặt' : 'Tiếp tục'}
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      {!collapsed && active.length > 1 && (
        <Link to="/bookings" className="pending-reminder-more">
          Xem thêm {active.length - 1} lượt đang chờ
        </Link>
      )}
    </aside>
  )
}
