import type { PaymentRefundStatus, PaymentStatus } from './types'

export const paymentStatusLabels: Record<PaymentStatus, string> = {
  PENDING: 'Chờ thanh toán',
  SUCCEEDED: 'Đã thanh toán',
  EXPIRED: 'Đã hết hạn',
  CANCELLED: 'Đã hủy',
}

export const refundStatusLabels: Record<PaymentRefundStatus, string> = {
  REQUESTED: 'Đã yêu cầu',
  PROCESSING: 'Đang xử lý',
  COMPLETED: 'Đã hoàn tiền',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy yêu cầu',
}

export function readPaymentStatus(value: string | null): PaymentStatus | undefined {
  return value && Object.hasOwn(paymentStatusLabels, value) ? (value as PaymentStatus) : undefined
}

export function paymentMethodLabel(value: string): string {
  return (
    (
      {
        BANK_TRANSFER: 'Chuyển khoản ngân hàng',
        NAPAS_BANK_TRANSFER: 'Chuyển khoản qua NAPAS',
      } as Record<string, string>
    )[value] || value
  )
}

export const attemptStatusLabels = {
  PREPARED: 'Đã chuẩn bị',
  PENDING: 'Đang chờ',
  UNKNOWN: 'Chưa xác định',
  SUCCEEDED: 'Thành công',
  FAILED: 'Không thành công',
  CANCELLED: 'Đã hủy',
  EXPIRED: 'Hết hạn',
}

export const resolutionStatusLabels = {
  PENDING: 'Chờ xử lý',
  APPLIED: 'Đã ghi nhận',
  REVIEW_REQUIRED: 'Cần kiểm tra',
  RESOLVED: 'Đã xử lý',
}
