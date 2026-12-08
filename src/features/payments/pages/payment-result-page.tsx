import { Link, useSearchParams } from 'react-router'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  CreditCard,
  LoaderCircle,
  RefreshCw,
  XCircle,
} from 'lucide-react'
import { bookingStatusLabels, formatBookingTime } from '@/features/bookings/presentation'
import { ApiError } from '@/shared/api/errors'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { formatMoney } from '@/shared/utils/format'
import { paymentStatusLabels, refundStatusLabels } from '../presentation'
import { usePaymentResult } from '../result-query'
import {
  paymentResultId,
  paymentResultState,
  PAYMENT_RESULT_TIMEOUT,
  type PaymentResultState,
} from '../result-state'

const resultCopy: Record<PaymentResultState, { title: string; description: string; tone: string }> =
  {
    pending: {
      title: 'Đang xác minh thanh toán',
      description: 'Bạn đã quay về từ SePay. Hệ thống đang kiểm tra giao dịch và kết quả đặt sân.',
      tone: 'pending',
    },
    success: {
      title: 'Thanh toán thành công',
      description: 'Thanh toán đã được ghi nhận và lượt đặt sân đã được xác nhận.',
      tone: 'success',
    },
    review: {
      title: 'Giao dịch cần được kiểm tra',
      description:
        'Kết quả giao dịch đang cần xác minh thêm. Vui lòng chưa thực hiện thêm thanh toán.',
      tone: 'notice',
    },
    'paid-unfulfilled': {
      title: 'Đã ghi nhận thanh toán',
      description:
        'Lượt đặt sân hiện đã hủy hoặc hết hạn. Kiểm tra trạng thái hoàn tiền và chi tiết đặt sân bên dưới.',
      tone: 'notice',
    },
    expired: {
      title: 'Lượt thanh toán hoặc giữ chỗ đã hết hạn',
      description: 'Xem trạng thái giao dịch và đặt sân hiện tại bên dưới để kiểm tra kết quả.',
      tone: 'notice',
    },
    cancelled: {
      title: 'Lượt thanh toán hoặc đặt sân đã hủy',
      description:
        'Trạng thái hiện tại được hiển thị bên dưới. Việc hủy đặt sân chưa đồng nghĩa đã hoàn tiền.',
      tone: 'notice',
    },
    'booking-unavailable': {
      title: 'Chưa tải được thông tin đặt sân',
      description:
        'Đã đọc được giao dịch thanh toán, nhưng chưa thể xác nhận trạng thái đặt sân. Bạn có thể kiểm tra lại.',
      tone: 'notice',
    },
  }

export function Component() {
  const [params] = useSearchParams()
  const auth = useAuth()
  const id = paymentResultId(params.getAll('paymentId'))
  const homePath = auth.user?.roles.includes('CUSTOMER') ? '/bookings' : '/courts'
  if (!id)
    return (
      <div className="container page-container payment-result-page">
        <section
          className="payment-result-card payment-result-notice"
          aria-labelledby="payment-result-title"
        >
          <AlertCircle size={36} aria-hidden="true" />
          <h1 id="payment-result-title">Liên kết thanh toán không hợp lệ</h1>
          <p>
            Không thể xác định giao dịch từ liên kết này. Vui lòng mở lại chi tiết đặt sân để kiểm
            tra.
          </p>
          <Link className="button button-primary" to={homePath}>
            Quay lại
          </Link>
        </section>
      </div>
    )
  return <PaymentResult key={(auth.user?.id || '') + ':' + id} paymentId={id} homePath={homePath} />
}

function PaymentResult({ paymentId, homePath }: { paymentId: string; homePath: string }) {
  const result = usePaymentResult(paymentId)
  usePageLoading(result.isLoading)
  const snapshot = result.data
  const state = snapshot ? paymentResultState(snapshot) : 'pending'
  const waiting = state === 'pending' && !result.isError && !result.timedOut
  const error = result.isError && !result.timedOut
  const notFound = result.error instanceof ApiError && result.error.status === 404
  const copy = error
    ? {
        title: notFound ? 'Không tìm thấy thanh toán' : 'Chưa kiểm tra được thanh toán',
        description: notFound
          ? 'Không có giao dịch có thể truy cập bằng liên kết và tài khoản này.'
          : 'Chưa kết nối được để kiểm tra kết quả mới nhất. Vui lòng thử lại.',
        tone: 'notice',
      }
    : result.timedOut && state === 'pending'
      ? {
          title: 'Chưa có kết quả cuối cùng',
          description:
            'Đã hết thời gian tự động kiểm tra. Bạn có thể kiểm tra lại hoặc xem chi tiết đặt sân.',
          tone: 'notice',
        }
      : resultCopy[state]
  const Icon = waiting
    ? LoaderCircle
    : state === 'success' && !error
      ? CheckCircle2
      : state === 'cancelled'
        ? XCircle
        : AlertCircle
  const payment = snapshot?.payment
  const booking = snapshot?.booking
  const busy = result.isFetching

  return (
    <div className="container page-container payment-result-page">
      <section
        className={'payment-result-card payment-result-' + copy.tone}
        aria-labelledby="payment-result-title"
      >
        <div className="payment-result-icon">
          <Icon size={34} className={waiting ? 'spin' : undefined} aria-hidden="true" />
        </div>
        <p className="eyebrow">KẾT QUẢ THANH TOÁN</p>
        <div role="status" aria-live="polite" aria-atomic="true">
          <h1 id="payment-result-title">{copy.title}</h1>
          <p>{copy.description}</p>
        </div>
        {Boolean(snapshot?.bookingError) && (
          <p className="payment-result-warning" role="alert">
            Chưa tải được chi tiết đặt sân. Trạng thái thanh toán bên dưới vẫn là dữ liệu đã nhận từ
            hệ thống.
          </p>
        )}
        {waiting && (
          <div className="payment-result-progress">
            <div>
              <Clock3 size={15} aria-hidden="true" />
              <span>Tự động kiểm tra mỗi 3 giây · còn tối đa {result.secondsRemaining} giây</span>
            </div>
            <progress
              max={PAYMENT_RESULT_TIMEOUT / 1000}
              value={Math.max(0, PAYMENT_RESULT_TIMEOUT / 1000 - result.secondsRemaining)}
              aria-label="Thời gian kiểm tra thanh toán"
            />
          </div>
        )}
        {payment && (
          <div className="payment-result-details">
            <div className="payment-result-amount">
              <CreditCard size={20} aria-hidden="true" />
              <span>Số tiền thanh toán</span>
              <strong>{formatMoney(payment.amount)}</strong>
            </div>
            <dl>
              <div>
                <dt>Trạng thái thanh toán</dt>
                <dd>{paymentStatusLabels[payment.status]}</dd>
              </div>
              {booking && (
                <>
                  <div>
                    <dt>Mã đặt sân</dt>
                    <dd className="booking-code">{booking.bookingCode}</dd>
                  </div>
                  <div>
                    <dt>Trạng thái đặt sân</dt>
                    <dd>{bookingStatusLabels[booking.status]}</dd>
                  </div>
                </>
              )}
              {payment.settledAt && (
                <div>
                  <dt>Ghi nhận thanh toán</dt>
                  <dd>
                    <time dateTime={payment.settledAt}>{formatBookingTime(payment.settledAt)}</time>
                  </dd>
                </div>
              )}
              {payment.refunds.map((refund) => (
                <div key={refund.id}>
                  <dt>Hoàn tiền</dt>
                  <dd>
                    {formatMoney(refund.amount)} · {refundStatusLabels[refund.status]}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="payment-result-updated">
              Cập nhật gần nhất:{' '}
              <time dateTime={new Date(result.dataUpdatedAt).toISOString()}>
                {formatBookingTime(new Date(result.dataUpdatedAt).toISOString())}
              </time>
            </p>
          </div>
        )}
        <div className="payment-result-actions">
          {payment && (
            <Link
              className="button button-primary"
              to={'/bookings/' + encodeURIComponent(payment.bookingId)}
            >
              Xem chi tiết đặt sân <ArrowRight size={16} aria-hidden="true" />
            </Link>
          )}
          <Button
            variant={payment ? 'secondary' : 'primary'}
            busy={busy}
            onClick={result.checkAgain}
          >
            <RefreshCw size={16} aria-hidden="true" />
            Kiểm tra lại
          </Button>
          {payment && (
            <Link className="text-link" to={'/payments/' + encodeURIComponent(payment.id)}>
              Xem chi tiết thanh toán
            </Link>
          )}
          <Link className="text-link" to={homePath}>
            Quay lại {homePath === '/bookings' ? 'lịch đặt của tôi' : 'danh sách sân'}
          </Link>
        </div>
      </section>
    </div>
  )
}
