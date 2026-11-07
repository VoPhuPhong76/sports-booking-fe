import type { Booking } from '@/features/bookings/types'
import { paymentNeedsReview } from './checkout-policy'
import type { Payment } from './types'

export const PAYMENT_RESULT_INTERVAL = 3000
export const PAYMENT_RESULT_TIMEOUT = 60_000

export interface PaymentResultSnapshot {
  payment: Payment
  booking: Booking | null
  bookingError: unknown | null
}

export type PaymentResultState =
  | 'pending'
  | 'success'
  | 'review'
  | 'paid-unfulfilled'
  | 'expired'
  | 'cancelled'
  | 'booking-unavailable'

export function paymentResultState(snapshot: PaymentResultSnapshot): PaymentResultState {
  const { payment, booking } = snapshot
  if (paymentNeedsReview(payment)) return 'review'
  if (!booking) return 'booking-unavailable'
  if (payment.status === 'SUCCEEDED') {
    return booking.status === 'CONFIRMED' || booking.status === 'COMPLETED'
      ? 'success'
      : booking.status === 'CANCELLED' || booking.status === 'EXPIRED'
        ? 'paid-unfulfilled'
        : 'pending'
  }
  if (payment.status === 'CANCELLED' || booking.status === 'CANCELLED') return 'cancelled'
  if (payment.status === 'EXPIRED' || booking.status === 'EXPIRED') return 'expired'
  if (booking.status === 'COMPLETED') return 'review'
  // Passing a local deadline is not proof that an on-time IPN cannot still settle.
  return 'pending'
}

export function paymentResultId(values: string[]): string | null {
  if (
    values.length !== 1 ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(values[0])
  )
    return null
  return values[0].toLowerCase()
}
