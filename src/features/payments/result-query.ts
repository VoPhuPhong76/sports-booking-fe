import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { bookingsApi } from '@/features/bookings/api'
import { bookingKeys } from '@/features/bookings/keys'
import { requireCurrentUser, withCurrentUser } from '@/shared/auth/require-user'
import { session } from '@/shared/auth/session'
import { useAuth } from '@/shared/auth/use-auth'
import { useNow } from '@/shared/hooks/use-now'
import { ApiError } from '@/shared/api/errors'
import { paymentsApi } from './api'
import { paymentKeys } from './keys'
import {
  PAYMENT_RESULT_INTERVAL,
  PAYMENT_RESULT_TIMEOUT,
  paymentResultState,
  type PaymentResultSnapshot,
} from './result-state'
import type { Payment } from './types'

export class PaymentResultTimeout extends Error {
  constructor() {
    super('Payment result checking window ended')
    this.name = 'PaymentResultTimeout'
  }
}

// One polling round reads both resources under a single abort/deadline budget.
export async function readPaymentResult(
  userId: string | undefined,
  paymentId: string,
  signal: AbortSignal,
  deadline: number,
): Promise<PaymentResultSnapshot> {
  signal.throwIfAborted()
  const remaining = deadline - Date.now()
  if (remaining <= 0) throw new PaymentResultTimeout()
  const controller = new AbortController()
  const abort = () => controller.abort(signal.reason)
  signal.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(() => controller.abort(new PaymentResultTimeout()), remaining)
  let rejectAborted: () => void = () => {}
  const aborted = new Promise<never>((_resolve, reject) => {
    rejectAborted = () => reject(controller.signal.reason)
  })
  controller.signal.addEventListener('abort', rejectAborted, { once: true })
  try {
    const reading = withCurrentUser(userId, async () => {
      const payment = await paymentsApi.detail(paymentId, controller.signal)
      controller.signal.throwIfAborted()
      requireCurrentUser(userId)
      if (payment.id.toLowerCase() !== paymentId.toLowerCase())
        throw new ApiError(
          502,
          'INVALID_RESPONSE',
          'Dữ liệu thanh toán chưa khớp với giao dịch cần kiểm tra.',
        )
      if (Date.now() >= deadline) throw new PaymentResultTimeout()
      try {
        const booking = await bookingsApi.detail(payment.bookingId, controller.signal)
        controller.signal.throwIfAborted()
        if (booking.id.toLowerCase() !== payment.bookingId.toLowerCase())
          throw new ApiError(
            502,
            'INVALID_RESPONSE',
            'Dữ liệu đặt sân chưa khớp với giao dịch thanh toán.',
          )
        if (Date.now() >= deadline) throw new PaymentResultTimeout()
        return { payment, booking, bookingError: null }
      } catch (error) {
        controller.signal.throwIfAborted()
        if (error instanceof PaymentResultTimeout || Date.now() >= deadline)
          throw new PaymentResultTimeout()
        // Preserve a verified financial read even when booking details are unavailable.
        return { payment, booking: null, bookingError: error }
      }
    })
    // Auth refresh is shared by the HTTP client and may outlive this polling window.
    // Stop waiting at the deadline; the aborted signal also prevents a late GET retry.
    return await Promise.race([reading, aborted])
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
    controller.signal.removeEventListener('abort', rejectAborted)
  }
}

function nextResultCheck(
  data: PaymentResultSnapshot | undefined,
  error: unknown,
  deadline: number,
) {
  const remaining = deadline - Date.now()
  return !error && data && paymentResultState(data) === 'pending' && remaining > 0
    ? Math.min(PAYMENT_RESULT_INTERVAL, remaining)
    : false
}

export function usePaymentResult(paymentId: string) {
  const auth = useAuth()
  const userId = auth.user?.id
  const client = useQueryClient()
  const now = useNow()
  const [checking, setChecking] = useState(() => ({ round: 0, startedAt: Date.now() }))
  const deadline = checking.startedAt + PAYMENT_RESULT_TIMEOUT
  const timedOut = now >= deadline
  const query = useQuery({
    // Keep this composite result separate from PaymentResponse cache entries/invalidation.
    queryKey: ['payment-result', userId, paymentId, checking.round],
    queryFn: ({ signal }) => readPaymentResult(userId, paymentId, signal, deadline),
    enabled: auth.status === 'authenticated' && Boolean(paymentId) && !timedOut,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => nextResultCheck(query.state.data, query.state.error, deadline),
  })

  useEffect(() => {
    const snapshot = query.data
    if (!snapshot || !userId || session.getSnapshot().user?.id !== userId) return
    client.setQueryData(paymentKeys.detail(userId, paymentId), snapshot.payment)
    client.setQueryData<Payment[]>(
      paymentKeys.forBooking(userId, snapshot.payment.bookingId),
      (previous) =>
        previous?.some((payment) => payment.id === snapshot.payment.id)
          ? previous.map((payment) =>
              payment.id === snapshot.payment.id ? snapshot.payment : payment,
            )
          : [...(previous || []), snapshot.payment],
    )
    if (snapshot.booking)
      client.setQueryData(bookingKeys.detail(userId, snapshot.booking.id), snapshot.booking)
    // Refresh list eligibility on the next visit without spawning another polling loop.
    void client.invalidateQueries({ queryKey: bookingKeys.all(userId), refetchType: 'none' })
    void client.invalidateQueries({ queryKey: paymentKeys.all(userId), refetchType: 'none' })
  }, [client, paymentId, query.data, userId])

  function checkAgain() {
    const startedAt = Date.now()
    if (!query.isFetching) setChecking((previous) => ({ round: previous.round + 1, startedAt }))
  }

  return {
    ...query,
    timedOut: query.error instanceof PaymentResultTimeout || (!query.error && timedOut),
    secondsRemaining: Math.max(0, Math.ceil((deadline - now) / 1000)),
    checkAgain,
  }
}
