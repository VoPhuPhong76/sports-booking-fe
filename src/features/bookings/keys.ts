import type { BookingFilters, MyBookingFilters } from './types'

export const bookingKeys = {
  all: (userId: string | undefined) => ['bookings', userId] as const,
  mine: (userId: string | undefined, filters: MyBookingFilters) =>
    [...bookingKeys.all(userId), 'mine', filters] as const,
  list: (userId: string | undefined, filters: BookingFilters) =>
    [...bookingKeys.all(userId), 'list', filters] as const,
  detail: (userId: string | undefined, id: string) =>
    [...bookingKeys.all(userId), 'detail', id] as const,
}
