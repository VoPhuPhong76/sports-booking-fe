import type { BookingStatus } from '../types'
import { bookingStatusLabels } from '../presentation'

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span className={'badge booking-status booking-status-' + status.toLowerCase()}>
      {bookingStatusLabels[status]}
    </span>
  )
}
