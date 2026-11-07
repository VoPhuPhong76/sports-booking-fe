import type { PaymentFilters } from './types'

export const paymentKeys = {
  all: (userId: string | undefined) => ['payments', userId] as const,
  list: (userId: string | undefined, filters: PaymentFilters) =>
    [...paymentKeys.all(userId), 'list', filters] as const,
  detail: (userId: string | undefined, id: string) =>
    [...paymentKeys.all(userId), 'detail', id] as const,
  forBooking: (userId: string | undefined, bookingId: string) =>
    [...paymentKeys.all(userId), 'booking', bookingId] as const,
}
