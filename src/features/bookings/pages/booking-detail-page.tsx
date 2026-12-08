import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CalendarDays, Clock3, CreditCard, MapPin } from 'lucide-react'
import { useCourt } from '@/features/courts/queries'
import { useBookingPayments } from '@/features/payments/queries'
import { paymentKeys } from '@/features/payments/keys'
import { BookingCheckout } from '@/features/payments/components/booking-checkout'
import { paymentStatusLabels, refundStatusLabels } from '@/features/payments/presentation'
import { ApiError } from '@/shared/api/errors'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { ErrorState, SectionLoadingState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { useNow } from '@/shared/hooks/use-now'
import { formatMoney } from '@/shared/utils/format'
import { recordReturnPath } from '@/shared/utils/record-filters'
import { useBooking } from '../queries'
import { formatBookingTime, holdTimeRemaining } from '../presentation'
import { BookingStatusBadge } from '../components/booking-status'
import { BookingCancellation } from '../components/booking-cancellation'
import { BookingCompletion } from '../components/booking-completion'
import { BookingReview } from '@/features/reviews/booking-review'
import type { Booking, BookingSlot } from '../types'
import { bookingKeys } from '../keys'
import { useWorkspace } from '@/shared/hooks/use-workspace'

function CourtSlots({ courtId, slots }: { courtId: string; slots: BookingSlot[] }) {
  const workspace = useWorkspace()
  const court = useCourt(courtId)
  usePageLoading(court.isLoading)
  return (
    <section className="booking-court-group" aria-label="Sân và khung giờ đã đặt">
      {court.data ? (
        <>
          <h3>
            {workspace.admin ? (
              court.data.name
            ) : (
              <Link to={'/courts/' + encodeURIComponent(courtId)}>{court.data.name}</Link>
            )}
          </h3>
          <p className="location">
            <MapPin size={15} aria-hidden="true" />{' '}
            {[court.data.address, court.data.ward, court.data.city].filter(Boolean).join(', ')}
          </p>
        </>
      ) : (
        <p className="muted">
          {court.isPending ? 'Đang tải thông tin sân…' : 'Thông tin sân hiện chưa khả dụng.'}
        </p>
      )}
      <ul className="booking-detail-slots">
        {[...slots]
          .sort((a, b) => a.startAt.localeCompare(b.startAt))
          .map((slot) => (
            <li key={slot.id}>
              <CalendarDays size={18} aria-hidden="true" />
              <div>
                <time dateTime={slot.startAt}>{formatBookingTime(slot.startAt)}</time>
                <span> – {formatBookingTime(slot.endAt, true)}</span>
                <small>
                  {slot.status === 'CANCELLED' || slot.status === 'EXPIRED'
                    ? 'Khung giờ không còn được giữ'
                    : 'Giờ Việt Nam · GMT+7'}
                </small>
              </div>
              <strong>{formatMoney(slot.priceAmount)}</strong>
            </li>
          ))}
      </ul>
    </section>
  )
}

function BookingPayments({
  booking,
  now,
  disabled,
  onBusyChange,
}: {
  booking: Booking
  now: number
  disabled: boolean
  onBusyChange: (busy: boolean) => void
}) {
  const workspace = useWorkspace()
  const payments = useBookingPayments(booking.id)
  usePageLoading(payments.isLoading)
  return (
    <section
      className="content-panel booking-payment-panel"
      aria-labelledby="booking-payments-title"
    >
      <CreditCard size={22} aria-hidden="true" />
      <h2 id="booking-payments-title">Thanh toán</h2>
      {payments.isPending && <SectionLoadingState label="Đang tải thông tin thanh toán…" />}
      {payments.isError && (
        <ErrorState
          error={payments.error}
          title="Chưa tải được thanh toán"
          onRetry={() => void payments.refetch()}
        />
      )}
      {payments.isSuccess && !payments.data.length && (
        <p>Lượt đặt sân này chưa có giao dịch thanh toán.</p>
      )}
      {payments.data?.map((payment) => {
        const review =
          payment.transactions.some((item) => item.resolutionStatus === 'REVIEW_REQUIRED') ||
          payment.attempts.some((item) => item.status === 'UNKNOWN')
        return (
          <div className="booking-payment-item" key={payment.id}>
            <Link to={workspace.payment(payment.id)}>Xem chi tiết thanh toán</Link>
            <p>
              <strong>{paymentStatusLabels[payment.status]}</strong>
            </p>
            <p>
              Số tiền: <strong>{formatMoney(payment.amount)}</strong>
            </p>
            {payment.settledAt && (
              <p>
                Ghi nhận lúc{' '}
                <time dateTime={payment.settledAt}>{formatBookingTime(payment.settledAt)}</time>
              </p>
            )}
            {payment.refunds.map((refund) => (
              <p key={refund.id}>
                Hoàn tiền: {formatMoney(refund.amount)} · {refundStatusLabels[refund.status]}
              </p>
            ))}
            {review && (
              <p className="booking-notice">
                Giao dịch đang cần kiểm tra. Vui lòng chưa thực hiện thêm thanh toán.
              </p>
            )}
          </div>
        )
      })}
      {payments.isSuccess && !workspace.admin && !workspace.provider && (
        <BookingCheckout
          booking={booking}
          payments={payments.data}
          now={now}
          refreshing={payments.isFetching}
          disabled={disabled}
          onBusyChange={onBusyChange}
        />
      )}
    </section>
  )
}

export function Component() {
  const workspace = useWorkspace()
  const { id = '' } = useParams()
  const auth = useAuth()
  const location = useLocation()
  const booking = useBooking(id)
  usePageLoading(booking.isLoading)
  const client = useQueryClient()
  const now = useNow()
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelBusy, setCancelBusy] = useState(false)
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [completeBusy, setCompleteBusy] = useState(false)
  async function refreshStatus() {
    await Promise.all([
      client.invalidateQueries({ queryKey: bookingKeys.detail(auth.user?.id, id) }),
      client.invalidateQueries({ queryKey: paymentKeys.forBooking(auth.user?.id, id) }),
    ])
  }
  const backPath = recordReturnPath(
    location.state,
    workspace.admin || workspace.provider
      ? workspace.bookings
      : auth.user?.roles.includes('PROVIDER')
        ? '/provider/bookings'
        : '/bookings',
  )
  const backLabel =
    workspace.admin ||
    workspace.provider ||
    backPath.startsWith('/management') ||
    backPath.startsWith('/provider')
      ? 'Quay lại quản lý'
      : backPath.startsWith('/payments')
        ? 'Lịch sử thanh toán'
        : 'Lịch đặt của tôi'
  if (booking.isPending) return <SectionLoadingState label="Đang tải lượt đặt sân…" />
  if (!booking.data)
    return (
      <div className="container page-container">
        <Link to={backPath} className="back-link">
          <ArrowLeft size={16} aria-hidden="true" />
          {backLabel}
        </Link>
        <ErrorState
          error={booking.error}
          title={
            booking.error instanceof ApiError && booking.error.status === 404
              ? 'Không tìm thấy lượt đặt sân'
              : 'Chưa tải được lượt đặt sân'
          }
          onRetry={() => void booking.refetch()}
        />
      </div>
    )
  const data = booking.data
  const awaitingPayment = data.status === 'HELD' || data.status === 'PENDING_PAYMENT'
  const deadlinePassed = Date.parse(data.holdExpiresAt) <= now
  const courtIds = [...new Set(data.slots.map((slot) => slot.courtId))]
  const cancelled = data.status === 'CANCELLED'

  return (
    <article className="container page-container booking-detail-page">
      <Link to={backPath} className="back-link">
        <ArrowLeft size={16} aria-hidden="true" />
        {backLabel}
      </Link>
      <div className="booking-page-heading booking-detail-heading">
        <div className="page-heading">
          <p className="eyebrow">LỊCH HẸN TRÊN SÂN</p>
          <h1>Chi tiết đặt sân</h1>
          <p className="muted">
            Mã đặt sân: <strong className="booking-code">{data.bookingCode}</strong>
          </p>
        </div>
        <div className="booking-detail-actions">
          <BookingStatusBadge status={data.status} />
          <Button
            variant="secondary"
            busy={booking.isFetching}
            disabled={cancelBusy || checkoutBusy || completeBusy}
            onClick={() => void refreshStatus()}
          >
            Cập nhật trạng thái
          </Button>
        </div>
      </div>
      {booking.isError && (
        <ErrorState
          error={booking.error}
          title="Chưa cập nhật được trạng thái mới nhất"
          onRetry={() => void refreshStatus()}
        />
      )}
      {awaitingPayment && (
        <section
          className={'booking-hold-notice' + (deadlinePassed ? ' deadline-passed' : '')}
          aria-labelledby="booking-hold-title"
        >
          <Clock3 size={24} aria-hidden="true" />
          <div>
            <h2 id="booking-hold-title">
              {deadlinePassed ? 'Đã qua hạn thanh toán' : 'Sân đang được giữ tạm thời'}
            </h2>
            <p>
              {deadlinePassed
                ? 'Vui lòng cập nhật trạng thái để kiểm tra kết quả đặt sân.'
                : 'Lượt đặt sân chưa được xác nhận. Hạn giữ chỗ:'}{' '}
              <time dateTime={data.holdExpiresAt}>{formatBookingTime(data.holdExpiresAt)}</time>
            </p>
          </div>
          {!deadlinePassed && (
            <div className="booking-countdown">
              <span>Còn lại</span>
              <strong aria-label="Thời gian giữ chỗ còn lại">
                {holdTimeRemaining(data.holdExpiresAt, now)}
              </strong>
            </div>
          )}
        </section>
      )}
      <div className="booking-detail-layout">
        <section
          className="content-panel booking-slots-panel"
          aria-labelledby="booking-slots-title"
        >
          <h2 id="booking-slots-title">Sân và khung giờ đã đặt</h2>
          {courtIds.map((courtId) => (
            <CourtSlots
              key={courtId}
              courtId={courtId}
              slots={data.slots.filter((slot) => slot.courtId === courtId)}
            />
          ))}
          {!data.slots.length && <p>Chưa có thông tin khung giờ.</p>}
          {cancelled && data.cancellationReason && (
            <div className="booking-cancellation">
              <h3>Lý do hủy</h3>
              <p className="preserve-lines">{data.cancellationReason}</p>
              {data.cancelledAt && <p>Hủy lúc {formatBookingTime(data.cancelledAt)}</p>}
            </div>
          )}
          <BookingCancellation
            booking={data}
            open={cancelOpen}
            disabled={checkoutBusy || completeBusy || booking.isFetching || booking.isError}
            onOpenChange={setCancelOpen}
            onBusyChange={setCancelBusy}
          />
          <BookingCompletion
            booking={data}
            now={now}
            disabled={
              cancelOpen || cancelBusy || checkoutBusy || booking.isFetching || booking.isError
            }
            onBusyChange={setCompleteBusy}
          />
        </section>
        <div className="booking-detail-sidebar">
          <section className="booking-summary" aria-labelledby="booking-cost-title">
            <h2 id="booking-cost-title">Thông tin đặt sân</h2>
            <dl className="booking-meta">
              <div>
                <dt>Số khung giờ</dt>
                <dd>{data.slots.length}</dd>
              </div>
              <div>
                <dt>Ngày đặt</dt>
                <dd>{formatBookingTime(data.createdAt)}</dd>
              </div>
              {data.confirmedAt && (
                <div>
                  <dt>Xác nhận lúc</dt>
                  <dd>{formatBookingTime(data.confirmedAt)}</dd>
                </div>
              )}
              {data.completedAt && (
                <div>
                  <dt>Hoàn tất lúc</dt>
                  <dd>{formatBookingTime(data.completedAt)}</dd>
                </div>
              )}
            </dl>
            <div className="booking-total">
              <span>Tổng tiền</span>
              <strong>{formatMoney(data.totalAmount)}</strong>
            </div>
            {cancelled && (
              <p>
                Hủy lượt đặt sân chưa đồng nghĩa đã hoàn tiền. Xem trạng thái thanh toán bên dưới.
              </p>
            )}
          </section>
          <BookingPayments
            booking={data}
            now={now}
            disabled={
              cancelOpen || cancelBusy || completeBusy || booking.isFetching || booking.isError
            }
            onBusyChange={setCheckoutBusy}
          />
        </div>
      </div>
      {(data.status === 'EXPIRED' || cancelled || data.status === 'COMPLETED') &&
        !workspace.admin &&
        !workspace.provider &&
        courtIds.length === 1 &&
        auth.user?.id === data.customerId && (
          <Link
            className="button button-secondary booking-rebook"
            to={'/courts/' + encodeURIComponent(courtIds[0])}
          >
            Chọn lịch mới tại sân này
          </Link>
        )}
      <BookingReview booking={data} />
    </article>
  )
}
