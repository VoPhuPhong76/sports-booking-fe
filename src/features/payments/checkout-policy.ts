import type { Booking } from '@/features/bookings/types'
import { ApiError } from '@/shared/api/errors'
import type { Payment, PaymentCheckoutResponse } from './types'

export type CheckoutAction =
  | { kind: 'create'; previousAttemptId: string | null }
  | { kind: 'resume'; paymentId: string }
  | { kind: 'blocked'; message?: string }

export function checkoutAction(booking: Booking, payments: Payment[], now: number): CheckoutAction {
  if (booking.status !== 'HELD' && booking.status !== 'PENDING_PAYMENT') return { kind: 'blocked' }
  if (!(Date.parse(booking.holdExpiresAt) > now)) {
    return { kind: 'blocked', message: 'Đã qua hạn thanh toán của lượt đặt sân này.' }
  }
  if (!payments.length) return { kind: 'create', previousAttemptId: null }
  const payment = payments[0]
  if (payment.status === 'SUCCEEDED') return { kind: 'blocked' }
  if (payment.status !== 'PENDING' || !(Date.parse(payment.expiresAt) > now)) {
    return { kind: 'blocked', message: 'Lượt thanh toán này không còn hiệu lực.' }
  }
  if (paymentNeedsReview(payment)) {
    return {
      kind: 'blocked',
      message: 'Kết quả giao dịch cần được xác minh trước khi thanh toán tiếp.',
    }
  }
  if (payment.canResumeCheckout) return { kind: 'resume', paymentId: payment.id }
  const active = payment.attempts.some((attempt) =>
    ['PREPARED', 'PENDING', 'UNKNOWN'].includes(attempt.status),
  )
  const latest = [...payment.attempts].sort((a, b) => b.attemptNumber - a.attemptNumber)[0]
  if (
    !active &&
    latest &&
    ['FAILED', 'CANCELLED'].includes(latest.status) &&
    latest.providerOrderId &&
    latest.providerOrderStatus
  ) {
    return { kind: 'create', previousAttemptId: latest.id }
  }
  return {
    kind: 'blocked',
    message: 'Chưa thể tiếp tục thanh toán. Vui lòng cập nhật trạng thái để kiểm tra.',
  }
}

export function paymentNeedsReview(payment: Payment): boolean {
  return (
    payment.attempts.some((attempt) => attempt.status === 'UNKNOWN') ||
    payment.transactions.some((transaction) => transaction.resolutionStatus === 'REVIEW_REQUIRED')
  )
}

// Recheck the latest read models after mutation invalidation and before browser navigation.
export function assertCheckoutCurrent(
  checkout: PaymentCheckoutResponse,
  booking: Booking,
  payments: Payment[],
  now: number = Date.now(),
) {
  if (payments.some((payment) => payment.status === 'SUCCEEDED')) {
    throw new ApiError(409, 'PAYMENT_ALREADY_SUCCEEDED', 'Thanh toán đã được ghi nhận.')
  }
  if (booking.status !== 'HELD' && booking.status !== 'PENDING_PAYMENT') {
    throw new ApiError(409, 'PAYMENT_BOOKING_NOT_PAYABLE', 'Lượt đặt sân không còn chờ thanh toán.')
  }
  if (!(Date.parse(checkout.expiresAt) > now) || !(Date.parse(booking.holdExpiresAt) > now)) {
    throw new ApiError(409, 'PAYMENT_EXPIRED', 'Đã qua hạn thanh toán.')
  }
  if (payments.some(paymentNeedsReview)) {
    throw new ApiError(409, 'PAYMENT_OUTCOME_UNKNOWN', 'Giao dịch đang cần xác minh.')
  }
  if (
    checkout.status !== 'PENDING' ||
    checkout.currency !== booking.currency ||
    checkout.amount !== booking.totalAmount ||
    Date.parse(checkout.expiresAt) !== Date.parse(booking.holdExpiresAt)
  ) {
    throw new ApiError(409, 'PAYMENT_BOOKING_CHANGED', 'Thông tin thanh toán đã thay đổi.')
  }
  const payment = payments.find((item) => item.id === checkout.paymentId)
  if (payment && (payment.status !== 'PENDING' || !payment.canResumeCheckout)) {
    throw new ApiError(409, 'PAYMENT_CHECKOUT_NOT_ALLOWED', 'Checkout không còn hiệu lực.')
  }
}
