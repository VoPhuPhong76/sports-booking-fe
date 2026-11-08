import type { BookingStatus } from './types'

export const bookingStatusLabels: Record<BookingStatus, string> = {
  HELD: 'Đang giữ chỗ',
  PENDING_PAYMENT: 'Chờ thanh toán',
  CONFIRMED: 'Đã xác nhận',
  CANCELLED: 'Đã hủy',
  EXPIRED: 'Đã hết hạn',
  COMPLETED: 'Đã hoàn tất',
}

export function readBookingStatus(value: string | null): BookingStatus | undefined {
  return value && Object.hasOwn(bookingStatusLabels, value) ? (value as BookingStatus) : undefined
}

export { readBookingDate } from '@/shared/utils/calendar-date'

export function formatBookingTime(value: string, timeOnly = false): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    ...(timeOnly ? {} : { dateStyle: 'short' as const }),
    timeStyle: 'short',
  }).format(new Date(value))
}

export function holdTimeRemaining(deadline: string, now: number): string {
  const seconds = Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000))
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`
}
