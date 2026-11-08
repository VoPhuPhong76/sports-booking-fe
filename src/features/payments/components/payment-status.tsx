import { paymentStatusLabels } from '../presentation'
import type { PaymentStatus } from '../types'

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <span className={'badge booking-status payment-status-' + status.toLowerCase()}>
      {paymentStatusLabels[status]}
    </span>
  )
}
