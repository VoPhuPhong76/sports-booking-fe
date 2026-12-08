import { useMemo, useState } from 'react'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { Link } from 'react-router'
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock3,
  CreditCard,
  ImagePlus,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react'
import { useAuth } from '@/shared/auth/use-auth'
import { ApiError, errorMessage } from '@/shared/api/errors'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Modal,
  Skeleton,
  toast,
} from '@/shared/components'
import { useNow } from '@/shared/hooks/use-now'
import { formatMoney } from '@/shared/utils/format'
import { bookingDate } from '@/features/courts/schedule'
import { BookingStatusBadge } from '@/features/bookings/components/booking-status'
import { formatBookingTime } from '@/features/bookings/presentation'
import { useBookings, useCompleteBooking } from '@/features/bookings/queries'
import type { Booking } from '@/features/bookings/types'
import { PaymentStatusBadge } from '@/features/payments/components/payment-status'
import { paymentNeedsReview } from '@/features/payments/checkout-policy'
import { usePayments } from '@/features/payments/queries'
import { PublishCourtButton } from '../components/publish-court-button'
import { useOwnedCourts } from '../queries'

const courtStatusConfig = {
  ACTIVE: { label: 'Đã công bố', variant: 'success' as const },
  DRAFT: { label: 'Bản nháp', variant: 'warning' as const },
  INACTIVE: { label: 'Ngừng hoạt động', variant: 'neutral' as const },
}

function bookingEarliestSlot(booking: Booking): string {
  if (!booking.slots.length) return booking.createdAt
  return [...booking.slots].sort((a, b) => a.startAt.localeCompare(b.startAt))[0].startAt
}

function canCompleteBooking(booking: Booking, now: number): boolean {
  return (
    booking.status === 'CONFIRMED' &&
    booking.slots.length > 0 &&
    booking.slots.every((slot) => Date.parse(slot.endAt) <= now)
  )
}

export function Component() {
  const { user } = useAuth()
  const now = useNow(60_000)
  const today = bookingDate(now)

  const courts = useOwnedCourts(0)
  const todayBookings = useBookings({ date: today, page: 0, size: 20 })
  const heldBookings = useBookings({ status: 'HELD', page: 0, size: 1 })
  const pendingBookings = useBookings({ status: 'PENDING_PAYMENT', page: 0, size: 1 })
  const succeededPayments = usePayments({ status: 'SUCCEEDED', page: 0, size: 1 })
  const recentPayments = usePayments({ page: 0, size: 5 })
  usePageLoading(
    courts.isLoading ||
      todayBookings.isLoading ||
      heldBookings.isLoading ||
      pendingBookings.isLoading ||
      succeededPayments.isLoading ||
      recentPayments.isLoading,
  )

  const completeBooking = useCompleteBooking()
  const [completingTarget, setCompletingTarget] = useState<Booking | null>(null)
  const [completeError, setCompleteError] = useState('')

  const courtItems = useMemo(() => courts.data?.items ?? [], [courts.data])
  const courtMap = useMemo(
    () => new Map(courtItems.map((court) => [court.id, court])),
    [courtItems],
  )

  const activeCount = courtItems.filter((item) => item.status === 'ACTIVE').length
  const draftOrNoImageCourts = courtItems.filter(
    (item) => item.status === 'DRAFT' || item.images.length === 0,
  )

  const sortedTodayBookings = useMemo(() => {
    const items = todayBookings.data?.items ?? []
    return [...items].sort((a, b) => bookingEarliestSlot(a).localeCompare(bookingEarliestSlot(b)))
  }, [todayBookings.data])

  const pendingAttentionCount =
    (heldBookings.data?.pagination.totalElements ?? 0) +
    (pendingBookings.data?.pagination.totalElements ?? 0)

  const refreshing =
    courts.isFetching ||
    todayBookings.isFetching ||
    heldBookings.isFetching ||
    pendingBookings.isFetching ||
    recentPayments.isFetching

  function refreshAll() {
    void Promise.all([
      courts.refetch(),
      todayBookings.refetch(),
      heldBookings.refetch(),
      pendingBookings.refetch(),
      succeededPayments.refetch(),
      recentPayments.refetch(),
    ])
  }

  async function handleConfirmComplete() {
    if (!completingTarget || completeBooking.isPending) return
    setCompleteError('')
    try {
      await completeBooking.mutateAsync(completingTarget.id)
      toast.success(
        'Đã hoàn tất buổi chơi',
        `Lượt đặt ${completingTarget.bookingCode} đã chuyển sang Hoàn tất.`,
      )
      setCompletingTarget(null)
    } catch (error) {
      setCompleteError(
        error instanceof ApiError && error.code === 'BOOKING_COMPLETION_NOT_ALLOWED'
          ? 'Chỉ hoàn tất lượt đã xác nhận sau khi tất cả khung giờ kết thúc.'
          : errorMessage(error),
      )
    }
  }

  return (
    <section className="provider-stack" aria-label="Tổng quan kênh chủ sân">
      <div className="provider-header">
        <div className="page-heading">
          <p className="eyebrow">KÊNH CHỦ SÂN</p>
          <h1>Xin chào, {user?.fullName || 'Chủ sân'}</h1>
          <p className="muted">
            Theo dõi sân đang quản lý, lịch đặt hôm nay ({today}) và trạng thái thanh toán.
          </p>
        </div>
        <div className="provider-header-actions">
          <Button variant="secondary" busy={refreshing} onClick={refreshAll}>
            <RefreshCw size={16} aria-hidden="true" /> Cập nhật
          </Button>
          <Link className="button button-primary" to="/provider/courts/new">
            <Plus size={16} aria-hidden="true" /> Tạo sân mới
          </Link>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="provider-kpi-grid" aria-label="Chỉ số vận hành">
        <Card size="sm">
          <CardContent className="provider-kpi-card">
            <div className="provider-kpi-top">
              <span>Sân đang quản lý</span>
              <span className="provider-kpi-icon">
                <MapPin size={17} aria-hidden="true" />
              </span>
            </div>
            <div className="provider-kpi-value">
              {courts.isPending ? (
                <Skeleton width={64} height={32} />
              ) : (
                (courts.data?.pagination.totalElements ?? '—')
              )}
            </div>
            <div className="provider-kpi-foot">
              <span>
                {courts.data
                  ? `${activeCount} đang công bố · ${draftOrNoImageCourts.length} cần hoàn thiện`
                  : 'Danh sách sân sở hữu'}
              </span>
              <Link className="text-link" to="/provider/courts">
                Xem sân
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardContent className="provider-kpi-card">
            <div className="provider-kpi-top">
              <span>Lượt đặt hôm nay</span>
              <span className="provider-kpi-icon">
                <CalendarCheck2 size={17} aria-hidden="true" />
              </span>
            </div>
            <div className="provider-kpi-value">
              {todayBookings.isPending ? (
                <Skeleton width={64} height={32} />
              ) : (
                (todayBookings.data?.pagination.totalElements ?? '—')
              )}
            </div>
            <div className="provider-kpi-foot">
              <span>Ngày {today}</span>
              <Link className="text-link" to={`/provider/bookings?date=${today}`}>
                Chi tiết
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardContent className="provider-kpi-card">
            <div className="provider-kpi-top">
              <span>Giữ chỗ / Chờ thanh toán</span>
              <span className="provider-kpi-icon">
                <Clock3 size={17} aria-hidden="true" />
              </span>
            </div>
            <div className="provider-kpi-value">
              {heldBookings.isPending || pendingBookings.isPending ? (
                <Skeleton width={64} height={32} />
              ) : heldBookings.data && pendingBookings.data ? (
                pendingAttentionCount
              ) : (
                '—'
              )}
            </div>
            <div className="provider-kpi-foot">
              <span>
                {heldBookings.data && pendingBookings.data
                  ? `${heldBookings.data.pagination.totalElements} giữ chỗ · ${pendingBookings.data.pagination.totalElements} chờ TT`
                  : 'Đang kiểm tra…'}
              </span>
              <Link className="text-link" to="/provider/bookings?status=PENDING_PAYMENT">
                Theo dõi
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardContent className="provider-kpi-card">
            <div className="provider-kpi-top">
              <span>Thanh toán thành công</span>
              <span className="provider-kpi-icon">
                <CreditCard size={17} aria-hidden="true" />
              </span>
            </div>
            <div className="provider-kpi-value">
              {succeededPayments.isPending ? (
                <Skeleton width={64} height={32} />
              ) : (
                (succeededPayments.data?.pagination.totalElements ?? '—')
              )}
            </div>
            <div className="provider-kpi-foot">
              <span>Giao dịch đã ghi nhận</span>
              <Link className="text-link" to="/provider/payments">
                Thanh toán
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Operational Grid */}
      <div className="provider-dashboard-grid">
        {/* Left column: Today's bookings + Quick actions */}
        <div className="provider-stack">
          <Card>
            <CardHeader>
              <div className="provider-section-head">
                <div>
                  <CardTitle>Lịch đặt sân hôm nay</CardTitle>
                  <CardDescription>
                    Các lượt đặt diễn ra trong ngày {today}. Bạn có thể xác nhận hoàn tất ngay sau
                    khi khung giờ kết thúc.
                  </CardDescription>
                </div>
                <Link className="text-link" to={`/provider/bookings?date=${today}`}>
                  Xem tất cả <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {todayBookings.isPending ? (
                <Card loading size="sm" variant="secondary">
                  Đang tải…
                </Card>
              ) : todayBookings.isError ? (
                <ErrorState
                  error={todayBookings.error}
                  onRetry={() => void todayBookings.refetch()}
                />
              ) : sortedTodayBookings.length === 0 ? (
                <EmptyState
                  title="Hôm nay chưa có lượt đặt sân"
                  description="Khi khách đặt khung giờ trong ngày hôm nay, danh sách sẽ hiển thị tại đây."
                />
              ) : (
                <ul className="provider-list">
                  {sortedTodayBookings.slice(0, 8).map((booking) => {
                    const slots = [...booking.slots].sort((a, b) =>
                      a.startAt.localeCompare(b.startAt),
                    )
                    const courtName = slots[0] ? courtMap.get(slots[0].courtId)?.name : undefined
                    const completable = canCompleteBooking(booking, now)
                    return (
                      <li key={booking.id} className="provider-list-item">
                        <div className="provider-list-main">
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              flexWrap: 'wrap',
                            }}
                          >
                            <BookingStatusBadge status={booking.status} />
                            <strong>{booking.bookingCode}</strong>
                            {courtName && <span className="muted">· {courtName}</span>}
                          </div>
                          {slots[0] && (
                            <span className="muted" style={{ fontSize: '0.82rem' }}>
                              {formatBookingTime(slots[0].startAt)} –{' '}
                              {formatBookingTime(slots[slots.length - 1].endAt, true)} ·{' '}
                              {slots.length} khung giờ
                            </span>
                          )}
                        </div>
                        <div className="provider-list-actions">
                          <strong>{formatMoney(booking.totalAmount)}</strong>
                          {completable && (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => {
                                setCompleteError('')
                                setCompletingTarget(booking)
                              }}
                            >
                              <CheckCircle2 size={14} aria-hidden="true" /> Hoàn tất
                            </Button>
                          )}
                          <Link
                            className="button button-secondary button-sm"
                            to={`/provider/bookings/${booking.id}`}
                            state={{ from: '/provider' }}
                          >
                            Chi tiết
                          </Link>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="provider-section-head">
                <div>
                  <CardTitle>Giao dịch thanh toán gần đây</CardTitle>
                  <CardDescription>
                    Theo dõi nhanh thanh toán mới nhất và các giao dịch cần kiểm tra.
                  </CardDescription>
                </div>
                <Link className="text-link" to="/provider/payments">
                  Quản lý thanh toán <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {recentPayments.isPending ? (
                <Skeleton width="100%" height={80} variant="rounded" />
              ) : recentPayments.isError ? (
                <ErrorState
                  error={recentPayments.error}
                  onRetry={() => void recentPayments.refetch()}
                />
              ) : recentPayments.data.items.length === 0 ? (
                <EmptyState
                  title="Chưa có giao dịch thanh toán"
                  description="Thanh toán từ các lượt đặt sân của bạn sẽ hiển thị tại đây."
                />
              ) : (
                <ul className="provider-list">
                  {recentPayments.data.items.map((payment) => (
                    <li key={payment.id} className="provider-list-item">
                      <div className="provider-list-main">
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          <PaymentStatusBadge status={payment.status} />
                          {paymentNeedsReview(payment) && (
                            <Badge variant="warning" size="sm">
                              Cần kiểm tra
                            </Badge>
                          )}
                        </div>
                        <span className="muted" style={{ fontSize: '0.8rem' }}>
                          Tạo lúc {formatBookingTime(payment.createdAt)}
                        </span>
                      </div>
                      <div className="provider-list-actions">
                        <strong>{formatMoney(payment.amount)}</strong>
                        <Link
                          className="button button-outline button-sm"
                          to={`/provider/payments/${payment.id}`}
                          state={{ from: '/provider' }}
                        >
                          Xem
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right column: Courts needing setup & Quick access by court */}
        <div className="provider-stack">
          {draftOrNoImageCourts.length > 0 && (
            <Card variant="secondary">
              <CardHeader>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertCircle size={18} color="var(--ds-warning)" aria-hidden="true" />
                  <CardTitle>Sân cần hoàn thiện</CardTitle>
                </div>
                <CardDescription>
                  Các sân đang ở trạng thái nháp hoặc chưa có hình ảnh đại diện.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="provider-list">
                  {draftOrNoImageCourts.slice(0, 4).map((court) => (
                    <li
                      key={court.id}
                      className="provider-list-item"
                      style={{ background: '#fff' }}
                    >
                      <div className="provider-list-main">
                        <Link
                          className="provider-court-link"
                          to={`/provider/courts/${court.id}/edit`}
                        >
                          {court.name}
                        </Link>
                        <span className="muted" style={{ fontSize: '0.78rem' }}>
                          {court.status === 'DRAFT' ? 'Chưa công bố' : 'Chưa có ảnh'} ·{' '}
                          {court.images.length}/10 ảnh
                        </span>
                      </div>
                      <div className="provider-list-actions">
                        <PublishCourtButton
                          court={court}
                          size="sm"
                          variant="primary"
                          label="Công bố"
                        />
                        <Link
                          className="button button-outline button-sm"
                          to={`/provider/courts/${court.id}/edit`}
                        >
                          <Pencil size={14} aria-hidden="true" /> Sửa sân
                        </Link>
                        <Link
                          className="button button-secondary button-sm"
                          to={`/provider/courts/${court.id}/images`}
                        >
                          <ImagePlus size={14} aria-hidden="true" /> Quản lý ảnh
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div className="provider-section-head">
                <div>
                  <CardTitle>Truy cập nhanh theo sân</CardTitle>
                  <CardDescription>
                    Mở nhanh lịch khung giờ hôm nay, đánh giá hoặc booking của từng sân.
                  </CardDescription>
                </div>
                <Link className="text-link" to="/provider/courts">
                  Tất cả sân
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {courts.isPending ? (
                <Skeleton width="100%" height={120} variant="rounded" />
              ) : courts.isError ? (
                <ErrorState error={courts.error} onRetry={() => void courts.refetch()} />
              ) : courtItems.length === 0 ? (
                <EmptyState
                  title="Bạn chưa có sân nào"
                  description="Hãy tạo sân đầu tiên để bắt đầu nhận lịch đặt và quản lý khung giờ."
                />
              ) : (
                <ul className="provider-list">
                  {courtItems.slice(0, 5).map((court) => {
                    const statusInfo = courtStatusConfig[court.status]
                    return (
                      <li key={court.id} className="provider-list-item">
                        <div className="provider-list-main">
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              flexWrap: 'wrap',
                            }}
                          >
                            <Link
                              className="provider-court-link"
                              to={`/provider/courts/${court.id}/edit`}
                            >
                              {court.name}
                            </Link>
                            <Badge variant={statusInfo.variant} size="sm">
                              {statusInfo.label}
                            </Badge>
                          </div>
                          <span className="muted" style={{ fontSize: '0.78rem' }}>
                            {court.sportName} · {court.city}
                          </span>
                        </div>
                        <div className="provider-list-actions">
                          <Link
                            className="button button-secondary button-sm"
                            to={`/provider/courts/${court.id}/edit`}
                          >
                            Sửa thông tin
                          </Link>
                          <Link
                            className="button button-outline button-sm"
                            to={`/provider/schedule?courtId=${court.id}&date=${today}`}
                          >
                            Lịch hôm nay
                          </Link>
                          <Link
                            className="button button-ghost button-sm"
                            to={`/provider/reviews?courtId=${court.id}`}
                          >
                            Đánh giá
                          </Link>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
            {courtItems.length > 0 && (
              <CardFooter>
                <Link className="button button-secondary button-sm" to="/provider/schedule">
                  Xem lưới khung giờ theo ngày
                </Link>
                <Link className="button button-ghost button-sm" to="/provider/reviews">
                  Trả lời đánh giá
                </Link>
              </CardFooter>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={Boolean(completingTarget)}
        onClose={() => setCompletingTarget(null)}
        title="Xác nhận hoàn tất buổi chơi"
        description={
          completingTarget
            ? `Xác nhận khách đã sử dụng sân cho lượt đặt ${completingTarget.bookingCode}? Sau khi hoàn tất, khách hàng có thể gửi đánh giá.`
            : undefined
        }
        loading={completeBooking.isPending}
        error={completeError}
        footer={
          <>
            <Button
              variant="secondary"
              disabled={completeBooking.isPending}
              onClick={() => setCompletingTarget(null)}
            >
              Đóng
            </Button>
            <Button busy={completeBooking.isPending} onClick={() => void handleConfirmComplete()}>
              Xác nhận hoàn tất
            </Button>
          </>
        }
      >
        {completingTarget && (
          <p className="muted" style={{ fontSize: '0.88rem' }}>
            Tổng tiền lượt đặt: <strong>{formatMoney(completingTarget.totalAmount)}</strong> ·{' '}
            {completingTarget.slots.length} khung giờ.
          </p>
        )}
      </Modal>
    </section>
  )
}
