import { bookingsApi } from './api'
import type { Booking } from './types'

export async function readPendingBookings(signal?: AbortSignal): Promise<Booking[]> {
  const readStatus = async (status: 'HELD' | 'PENDING_PAYMENT') => {
    const first = await bookingsApi.mine({ status, page: 0, size: 100 }, signal)
    const items = [...first.items]
    // Lists are ordered by creation time, so inspect every page before choosing the earliest deadline.
    for (let page = 1; page < first.pagination.totalPages; page++) {
      signal?.throwIfAborted()
      const next = await bookingsApi.mine({ status, page, size: 100 }, signal)
      items.push(...next.items)
      if (!next.pagination.hasNext) break
    }
    return items
  }
  const [held, pending] = await Promise.all([readStatus('HELD'), readStatus('PENDING_PAYMENT')])
  return [...held, ...pending]
}

export function pendingBookingsForUser(
  bookings: Booking[],
  userId: string,
  now: number,
): Booking[] {
  const unique = new Map<string, Booking>()
  for (const booking of bookings) {
    const current = unique.get(booking.id)
    if (!current || booking.version > current.version) unique.set(booking.id, booking)
  }
  return [...unique.values()]
    .filter(
      (booking) =>
        booking.customerId === userId &&
        (booking.status === 'HELD' || booking.status === 'PENDING_PAYMENT') &&
        Date.parse(booking.holdExpiresAt) > now,
    )
    .sort(
      (a, b) =>
        Date.parse(a.holdExpiresAt) - Date.parse(b.holdExpiresAt) || a.id.localeCompare(b.id),
    )
}

export function bookingFlowPath(pathname: string): boolean {
  return /^\/(courts|bookings|payments)\/[^/]+\/?$/.test(pathname)
}
