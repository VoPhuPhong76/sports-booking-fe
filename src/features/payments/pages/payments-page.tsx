import type { FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useFilterDraft, useFilterParams } from '@/shared/hooks/use-filter-params'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { ArrowRight, CreditCard, RefreshCw, SlidersHorizontal } from 'lucide-react'
import { readBookingDate, formatBookingTime } from '@/features/bookings/presentation'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { ManagementNav } from '@/shared/components/management-nav'
import { EmptyState, ErrorState } from '@/shared/components/page-state'
import { ResultsRegion } from '@/shared/components/results-region'
import { RecordPagination } from '@/shared/components/record-pagination'
import { formatMoney, readPage } from '@/shared/utils/format'
import {
  filterProblem,
  formFilters,
  paymentDateRange,
  readUuid,
} from '@/shared/utils/record-filters'
import { PaymentStatusBadge } from '../components/payment-status'
import { paymentNeedsReview } from '../checkout-policy'
import { paymentStatusLabels, readPaymentStatus } from '../presentation'
import { usePayments } from '../queries'
import { useWorkspace } from '@/shared/hooks/use-workspace'

export function Component() {
  return <PaymentListPage />
}

export function PaymentListPage({ managed = false }: { managed?: boolean }) {
  const workspace = useWorkspace()
  const { user } = useAuth()
  const location = useLocation()
  const [params, setParams] = useFilterParams()
  const status = readPaymentStatus(params.get('status'))
  const bookingId = readUuid(params.get('bookingId'))
  const customerId = managed ? readUuid(params.get('customerId')) : user?.id
  const page = readPage(params.get('page'))
  const problem =
    filterProblem(params, {
      status: readPaymentStatus,
      bookingId: readUuid,
      from: readBookingDate,
      to: readBookingDate,
      ...(managed ? { customerId: readUuid } : {}),
    }) ||
    (params.get('from') && params.get('to') && params.get('from')! > params.get('to')!
      ? 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.'
      : null)
  const payments = usePayments(
    {
      status,
      bookingId,
      customerId,
      ...paymentDateRange(params.get('from'), params.get('to')),
      page,
      size: 20,
    },
    !problem,
  )
  usePageLoading(payments.isLoading)
  const filtered = Boolean(
    status ||
    bookingId ||
    params.get('from') ||
    params.get('to') ||
    (managed && customerId) ||
    problem,
  )
  const draft = useFilterDraft({
    status: status || '',
    bookingId: params.get('bookingId') || '',
    customerId: managed ? params.get('customerId') || '' : '',
    from: params.get('from') || '',
    to: params.get('to') || '',
  })

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setParams(formFilters(event.currentTarget))
  }
  function changePage(nextPage: number) {
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      if (nextPage > 0) next.set('page', String(nextPage))
      else next.delete('page')
      return next
    })
  }

  return (
    <div className="container page-container payments-page">
      {managed && !workspace.admin && !workspace.provider && <ManagementNav />}
      <div className="booking-page-heading">
        <div className="page-heading">
          <p className="eyebrow">
            <CreditCard size={16} aria-hidden="true" /> THANH TOÁN SÂN VIỆT
          </p>
          <h1>{managed ? 'Quản lý thanh toán' : 'Lịch sử thanh toán'}</h1>
          <p className="muted">
            {managed
              ? user?.roles.includes('ADMIN')
                ? 'Theo dõi các thanh toán trong hệ thống.'
                : 'Theo dõi các thanh toán trong phạm vi tài khoản và sân của bạn.'
              : 'Xem các thanh toán của bạn và lịch sử xử lý từng giao dịch.'}
          </p>
        </div>
        <Button
          variant="secondary"
          busy={payments.isFetching}
          disabled={Boolean(problem)}
          onClick={() => void payments.refetch()}
        >
          <RefreshCw size={16} aria-hidden="true" /> Cập nhật
        </Button>
      </div>
      <form
        className="booking-filters record-filters"
        onSubmit={applyFilters}
        aria-label="Lọc thanh toán"
      >
        <div className="form-field">
          <label htmlFor="payment-filter-status">Trạng thái</label>
          <select id="payment-filter-status" name="status" {...draft.field('status')}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(paymentStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="payment-filter-booking">ID booking</label>
          <input
            id="payment-filter-booking"
            name="bookingId"
            {...draft.field('bookingId')}
            placeholder="UUID booking"
          />
        </div>
        {managed && (
          <div className="form-field">
            <label htmlFor="payment-filter-customer">ID khách hàng</label>
            <input
              id="payment-filter-customer"
              name="customerId"
              {...draft.field('customerId')}
              placeholder="UUID khách hàng"
            />
          </div>
        )}
        <div className="form-field">
          <label htmlFor="payment-filter-from">Từ ngày</label>
          <input id="payment-filter-from" type="date" name="from" {...draft.field('from')} />
        </div>
        <div className="form-field">
          <label htmlFor="payment-filter-to">Đến hết ngày</label>
          <input id="payment-filter-to" type="date" name="to" {...draft.field('to')} />
        </div>
        <Button type="submit" variant="secondary">
          <SlidersHorizontal size={16} aria-hidden="true" /> Áp dụng
        </Button>
        {filtered && (
          <Button
            variant="ghost"
            onClick={() => {
              draft.clear()
              setParams({})
            }}
          >
            Xóa bộ lọc
          </Button>
        )}
        <p className="record-filter-hint">Lọc theo ngày tạo thanh toán, giờ Việt Nam (GMT+7).</p>
      </form>
      {problem && (
        <p className="checkout-error filter-error" role="alert">
          {problem}
        </p>
      )}
      {!problem && (
        <ResultsRegion
          label="Kết quả thanh toán"
          pending={payments.isPending}
          updating={payments.isFetching && !payments.isPending}
          previous={payments.isPlaceholderData}
          loadingLabel="Đang tải lịch sử thanh toán…"
        >
          {payments.isError && (
            <ErrorState error={payments.error} onRetry={() => void payments.refetch()} />
          )}
          {payments.isSuccess && (
            <>
              <p className="booking-results-count" role="status">
                {payments.data.pagination.totalElements} thanh toán
                {filtered ? ' phù hợp bộ lọc' : ''}
              </p>
              {payments.data.items.length ? (
                <div className="booking-list">
                  {payments.data.items.map((payment) => (
                    <article className="booking-card payment-card" key={payment.id}>
                      <div className="booking-card-main">
                        <PaymentStatusBadge status={payment.status} />
                        {paymentNeedsReview(payment) && (
                          <span className="badge payment-review">Cần kiểm tra</span>
                        )}
                        <h2>
                          <Link
                            className="record-id"
                            to={workspace.payment(payment.id)}
                            state={{ from: location.pathname + location.search }}
                          >
                            Thanh toán {payment.id}
                          </Link>
                        </h2>
                        <p className="record-id">
                          Booking:{' '}
                          <Link
                            to={workspace.booking(payment.bookingId)}
                            state={{ from: location.pathname + location.search }}
                          >
                            {payment.bookingId}
                          </Link>
                        </p>
                        <p className="booking-created">
                          Tạo lúc {formatBookingTime(payment.createdAt)}
                        </p>
                        {payment.settledAt && (
                          <p className="booking-created">
                            Ghi nhận lúc {formatBookingTime(payment.settledAt)}
                          </p>
                        )}
                        {payment.refunds.length > 0 && (
                          <p className="muted">
                            Có {payment.refunds.length} yêu cầu hoàn tiền · Xem chi tiết để kiểm tra
                            trạng thái
                          </p>
                        )}
                      </div>
                      <div className="booking-card-action">
                        <strong>{formatMoney(payment.amount)}</strong>
                        <Link
                          className="button button-secondary"
                          to={workspace.payment(payment.id)}
                          state={{ from: location.pathname + location.search }}
                        >
                          Xem thanh toán <ArrowRight size={16} aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title={filtered ? 'Chưa có thanh toán phù hợp' : 'Chưa có thanh toán'}
                  description={
                    workspace.admin
                      ? 'Chưa có dữ liệu thanh toán theo phạm vi này. Thử đổi bộ lọc hoặc cập nhật danh sách.'
                      : 'Các thanh toán sẽ xuất hiện tại đây sau khi tạo checkout. Bạn có thể thay đổi bộ lọc để tìm lại.'
                  }
                />
              )}
              <RecordPagination
                pagination={payments.data.pagination}
                page={payments.data.pagination.page}
                disabled={payments.isPlaceholderData}
                onChange={changePage}
                label="Phân trang thanh toán"
              />
            </>
          )}
        </ResultsRegion>
      )}
    </div>
  )
}
