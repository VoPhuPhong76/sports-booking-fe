import { Link, useLocation, useParams } from 'react-router'
import { ArrowLeft, ArrowRight, RefreshCw } from 'lucide-react'
import { formatBookingTime } from '@/features/bookings/presentation'
import { ApiError } from '@/shared/api/errors'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { EmptyState, ErrorState, SectionLoadingState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { formatMoney } from '@/shared/utils/format'
import { readUuid, recordReturnPath } from '@/shared/utils/record-filters'
import { PaymentStatusBadge } from '../components/payment-status'
import { paymentNeedsReview } from '../checkout-policy'
import {
  attemptStatusLabels,
  paymentMethodLabel,
  refundStatusLabels,
  resolutionStatusLabels,
} from '../presentation'
import { usePayment } from '../queries'
import { useWorkspace } from '@/shared/hooks/use-workspace'
import { PaymentAdminActions } from '../components/payment-admin-actions'

export function Component() {
  const workspace = useWorkspace()
  const { id = '' } = useParams()
  const { user } = useAuth()
  const location = useLocation()
  const validId = readUuid(id)
  const query = usePayment(validId || '')
  usePageLoading(query.isLoading)
  const managed = user?.roles.some((role) => role === 'PROVIDER' || role === 'ADMIN')
  const backPath = recordReturnPath(
    location.state,
    workspace.admin || workspace.provider
      ? workspace.payments
      : managed
        ? '/provider/payments'
        : '/payments',
  )
  return (
    <article className="container page-container payment-detail-page">
      <Link className="back-link" to={backPath}>
        <ArrowLeft size={16} aria-hidden="true" /> Quay lại danh sách
      </Link>
      {!validId ? (
        <EmptyState
          title="Mã thanh toán không hợp lệ"
          description="Vui lòng mở thanh toán từ danh sách để xem chi tiết."
        />
      ) : query.isPending ? (
        <SectionLoadingState label="Đang tải chi tiết thanh toán…" />
      ) : query.isError ? (
        <ErrorState
          error={query.error}
          title={
            query.error instanceof ApiError && query.error.status === 404
              ? 'Không tìm thấy thanh toán'
              : 'Chưa tải được thanh toán'
          }
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <div className="booking-page-heading">
            <div className="page-heading">
              <p className="eyebrow">LỊCH SỬ GIAO DỊCH</p>
              <h1>Chi tiết thanh toán</h1>
              <p className="muted record-id">ID thanh toán: {query.data.id}</p>
            </div>
            <Button
              variant="secondary"
              busy={query.isFetching}
              onClick={() => void query.refetch()}
            >
              <RefreshCw size={16} aria-hidden="true" /> Cập nhật trạng thái
            </Button>
          </div>
          <section
            className="booking-summary payment-detail-summary"
            aria-label="Thông tin thanh toán"
          >
            <PaymentStatusBadge status={query.data.status} />
            <dl className="booking-meta">
              <div>
                <dt>Số tiền</dt>
                <dd>
                  <strong>{formatMoney(query.data.amount)}</strong>
                </dd>
              </div>
              <div>
                <dt>Tạo lúc</dt>
                <dd>{formatBookingTime(query.data.createdAt)}</dd>
              </div>
              <div>
                <dt>Hạn thanh toán</dt>
                <dd>{formatBookingTime(query.data.expiresAt)}</dd>
              </div>
              {query.data.settledAt && (
                <div>
                  <dt>Ghi nhận lúc</dt>
                  <dd>{formatBookingTime(query.data.settledAt)}</dd>
                </div>
              )}
              <div>
                <dt>Cập nhật lúc</dt>
                <dd>{formatBookingTime(query.data.updatedAt)}</dd>
              </div>
            </dl>
            <p className="record-id payment-booking-reference">Booking: {query.data.bookingId}</p>
            <Link
              className="button button-secondary"
              to={workspace.booking(query.data.bookingId)}
              state={{ from: backPath }}
            >
              Xem booking và thao tác <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <p className="checkout-explanation">
              Thanh toán và đặt sân có trạng thái riêng. Hủy booking không đồng nghĩa đã hoàn tiền.
            </p>
          </section>
          {paymentNeedsReview(query.data) && (
            <p className="booking-notice payment-review-notice" role="status">
              Giao dịch cần được kiểm tra. Vui lòng chưa thực hiện thêm thanh toán.
            </p>
          )}
          <PaymentAdminActions payment={query.data} disabled={query.isFetching || query.isError} />
          <section
            className="content-panel payment-history-section"
            aria-labelledby="payment-attempts-title"
          >
            <h2 id="payment-attempts-title">Các lần thanh toán</h2>
            {!query.data.attempts.length && <p className="muted">Chưa có lần thanh toán.</p>}
            {[...query.data.attempts]
              .sort((a, b) => b.attemptNumber - a.attemptNumber)
              .map((attempt) => (
                <article className="payment-history-item" key={attempt.id}>
                  <div className="payment-history-heading">
                    <h3>
                      Lần {attempt.attemptNumber} · {attempt.provider}
                    </h3>
                    <span className="badge">{attemptStatusLabels[attempt.status]}</span>
                  </div>
                  <dl className="booking-meta">
                    <div>
                      <dt>Số tiền</dt>
                      <dd>{formatMoney(attempt.amount)}</dd>
                    </div>
                    <div>
                      <dt>Mã hóa đơn</dt>
                      <dd className="record-id">{attempt.invoiceNumber}</dd>
                    </div>
                    <div>
                      <dt>Tạo lúc</dt>
                      <dd>{formatBookingTime(attempt.createdAt)}</dd>
                    </div>
                    {attempt.paymentMethod && (
                      <div>
                        <dt>Phương thức</dt>
                        <dd>{paymentMethodLabel(attempt.paymentMethod)}</dd>
                      </div>
                    )}
                    {attempt.providerOrderStatus && (
                      <div>
                        <dt>Trạng thái từ SePay</dt>
                        <dd>{attempt.providerOrderStatus}</dd>
                      </div>
                    )}
                  </dl>
                </article>
              ))}
          </section>
          <section
            className="content-panel payment-history-section"
            aria-labelledby="payment-transactions-title"
          >
            <h2 id="payment-transactions-title">Giao dịch ghi nhận</h2>
            {!query.data.transactions.length && (
              <p className="muted">Chưa có giao dịch được ghi nhận.</p>
            )}
            {query.data.transactions.map((transaction) => (
              <article className="payment-history-item" key={transaction.id}>
                <div className="payment-history-heading">
                  <h3 className="record-id">{transaction.providerTransactionId}</h3>
                  <span className="badge">
                    {resolutionStatusLabels[transaction.resolutionStatus]}
                  </span>
                </div>
                <dl className="booking-meta">
                  <div>
                    <dt>Số tiền</dt>
                    <dd>{formatMoney(transaction.amount)}</dd>
                  </div>
                  <div>
                    <dt>Loại giao dịch</dt>
                    <dd>{transaction.transactionType}</dd>
                  </div>
                  <div>
                    <dt>Trạng thái từ SePay</dt>
                    <dd>{transaction.providerStatus}</dd>
                  </div>
                  <div>
                    <dt>Hệ thống nhận lúc</dt>
                    <dd>{formatBookingTime(transaction.receivedAt)}</dd>
                  </div>
                  {transaction.occurredAt && (
                    <div>
                      <dt>Phát sinh lúc</dt>
                      <dd>{formatBookingTime(transaction.occurredAt)}</dd>
                    </div>
                  )}
                </dl>
                {transaction.resolutionReason && (
                  <p className="preserve-lines record-id">
                    Ghi chú xử lý: {transaction.resolutionReason}
                  </p>
                )}
              </article>
            ))}
          </section>
          <section
            className="content-panel payment-history-section"
            aria-labelledby="payment-refunds-title"
          >
            <h2 id="payment-refunds-title">Hoàn tiền</h2>
            {!query.data.refunds.length && (
              <p className="muted">Chưa có yêu cầu hoàn tiền được ghi nhận.</p>
            )}
            {query.data.refunds.map((refund) => (
              <article className="payment-history-item" key={refund.id}>
                <div className="payment-history-heading">
                  <h3>{formatMoney(refund.amount)}</h3>
                  <span className="badge">{refundStatusLabels[refund.status]}</span>
                </div>
                <p>Tạo lúc {formatBookingTime(refund.createdAt)}</p>
                {refund.completedAt && <p>Hoàn tất lúc {formatBookingTime(refund.completedAt)}</p>}
              </article>
            ))}
          </section>
        </>
      )}
    </article>
  )
}
