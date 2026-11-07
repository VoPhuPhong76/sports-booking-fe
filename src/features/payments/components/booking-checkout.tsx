import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigationIntent } from '@/shared/hooks/use-navigation-intent'
import { bookingsApi } from '@/features/bookings/api'
import { paymentsApi } from '../api'
import { withCurrentUser } from '@/shared/auth/require-user'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, ShieldCheck } from 'lucide-react'
import type { Booking } from '@/features/bookings/types'
import { bookingKeys } from '@/features/bookings/keys'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { requireCurrentUser } from '@/shared/auth/require-user'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { checkoutAction, assertCheckoutCurrent } from '../checkout-policy'
import {
  getCheckoutOperation,
  readCheckoutOperation,
  type CheckoutOperation,
} from '../checkout-operation'
import { paymentKeys } from '../keys'
import { useCreatePayment, useResumeCheckout } from '../queries'
import { clearSePayForms, submitSePayForm } from '../sepay-form'
import type { Payment, PaymentMethod } from '../types'

const checkoutMessages: Record<string, string> = {
  PAYMENT_EXPIRED: 'Đã qua hạn thanh toán. Vui lòng cập nhật lượt đặt sân.',
  PAYMENT_ALREADY_SUCCEEDED: 'Thanh toán đã được ghi nhận. Vui lòng cập nhật trạng thái đặt sân.',
  PAYMENT_BOOKING_NOT_PAYABLE:
    'Lượt đặt sân không còn chờ thanh toán. Vui lòng kiểm tra trạng thái mới nhất.',
  PAYMENT_BOOKING_CHANGED: 'Thông tin đặt sân đã thay đổi. Vui lòng cập nhật trước khi thanh toán.',
  PAYMENT_CHECKOUT_NOT_ALLOWED:
    'Lần thanh toán này chưa thể tiếp tục. Vui lòng kiểm tra trạng thái mới nhất.',
  PAYMENT_ATTEMPT_IN_PROGRESS:
    'Đã có một lần thanh toán đang chờ. Vui lòng tiếp tục lần thanh toán hiện có.',
  PAYMENT_OUTCOME_UNKNOWN: 'Kết quả giao dịch cần được xác minh. Vui lòng chưa thanh toán thêm.',
  PAYMENT_IDEMPOTENCY_REQUEST_IN_PROGRESS:
    'Yêu cầu đang được xử lý. Bạn có thể thử lại để kiểm tra kết quả.',
  PAYMENT_IDEMPOTENCY_KEY_REUSED:
    'Thông tin yêu cầu thanh toán đã thay đổi. Vui lòng cập nhật trạng thái và kiểm tra lại.',
  SEPAY_GATEWAY_NOT_CONFIGURED: 'Thanh toán SePay hiện chưa khả dụng. Vui lòng thử lại sau.',
  SEPAY_GATEWAY_UNAVAILABLE: 'SePay đang tạm gián đoạn. Vui lòng thử lại sau.',
  PAYMENT_METHOD_NOT_SUPPORTED: 'Phương thức thanh toán này chưa được hỗ trợ. Vui lòng chọn lại.',
  SESSION_CHANGED: 'Phiên đăng nhập đã thay đổi. Vui lòng kiểm tra tài khoản trước khi thanh toán.',
}

interface Props {
  booking: Booking
  payments: Payment[]
  now: number
  refreshing: boolean
  disabled?: boolean
  onBusyChange?: (busy: boolean) => void
}

export function BookingCheckout(props: Props) {
  const auth = useAuth()
  if (!auth.user?.roles.includes('CUSTOMER') || auth.user.id !== props.booking.customerId)
    return null
  return (
    <CheckoutActions key={auth.user.id + ':' + props.booking.id} {...props} userId={auth.user.id} />
  )
}

function CheckoutActions({
  booking,
  payments,
  now,
  refreshing,
  userId,
  disabled = false,
  onBusyChange,
}: Props & { userId: string }) {
  const client = useQueryClient()
  const captureNavigation = useNavigationIntent()
  const create = useCreatePayment()
  const resume = useResumeCheckout()
  const [operation, setOperation] = useState<CheckoutOperation | null>(() =>
    readCheckoutOperation(userId, booking.id),
  )
  const [method, setMethod] = useState<PaymentMethod | ''>(
    () => operation?.request.paymentMethod || '',
  )
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [message, setMessage] = useState('')
  const submitting = useRef(false)
  const mounted = useRef(true)
  const action = checkoutAction(booking, payments, now)

  async function refresh() {
    await Promise.all([
      client.invalidateQueries({ queryKey: bookingKeys.detail(userId, booking.id) }),
      client.invalidateQueries({ queryKey: paymentKeys.forBooking(userId, booking.id) }),
    ])
  }

  useEffect(() => {
    mounted.current = true
    function restoredPage(event: PageTransitionEvent) {
      if (!event.persisted) return
      clearSePayForms()
      submitting.current = false
      setBusy(false)
      onBusyChange?.(false)
      void Promise.all([
        client.invalidateQueries({ queryKey: bookingKeys.detail(userId, booking.id) }),
        client.invalidateQueries({ queryKey: paymentKeys.forBooking(userId, booking.id) }),
      ])
    }
    window.addEventListener('pageshow', restoredPage)
    return () => {
      mounted.current = false
      window.removeEventListener('pageshow', restoredPage)
      clearSePayForms()
      onBusyChange?.(false)
    }
  }, [client, userId, booking.id, onBusyChange])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || disabled || refreshing || action.kind === 'blocked') return
    const stillHere = captureNavigation()
    submitting.current = true
    setBusy(true)
    onBusyChange?.(true)
    setMessage('')
    try {
      requireCurrentUser(userId)
      let checkout
      if (action.kind === 'resume') {
        checkout = await resume.mutateAsync(action.paymentId)
      } else {
        const next = getCheckoutOperation(
          userId,
          booking.id,
          method,
          action.previousAttemptId,
          operation,
        )
        setOperation(next)
        checkout = await create.mutateAsync(next)
      }
      if (!stillHere()) return
      requireCurrentUser(userId)
      // An invalidation may leave stale data after a failed refetch. Require fresh reads.
      const [latestBooking, latestPayments] = await withCurrentUser(userId, () =>
        Promise.all([bookingsApi.detail(booking.id), paymentsApi.forBooking(booking.id)]),
      )
      if (!stillHere()) return
      assertCheckoutCurrent(checkout, latestBooking, latestPayments)
      submitSePayForm(checkout.checkout)
    } catch (error) {
      if (!mounted.current) return
      const unknownResult =
        !(error instanceof ApiError) ||
        error.status >= 500 ||
        error.code === 'PAYMENT_IDEMPOTENCY_REQUEST_IN_PROGRESS'
      setUncertain(unknownResult)
      setMessage(
        error instanceof ApiError
          ? checkoutMessages[error.code] || errorMessage(error)
          : 'Chưa nhận được kết quả thanh toán. Vui lòng thử lại với yêu cầu hiện tại.',
      )
      await refresh()
      if (!mounted.current) return
      submitting.current = false
      setBusy(false)
      onBusyChange?.(false)
    } finally {
      if (mounted.current && !stillHere()) {
        submitting.current = false
        setBusy(false)
        onBusyChange?.(false)
      }
    }
  }

  if (action.kind === 'blocked') {
    return (
      <>
        {message && (
          <p className="checkout-error" role="alert">
            {message}
          </p>
        )}
        {action.message && <p className="booking-notice checkout-note">{action.message}</p>}
      </>
    )
  }

  return (
    <form
      className="booking-checkout"
      onSubmit={(event) => void submit(event)}
      aria-label="Thanh toán qua SePay"
    >
      {action.kind === 'create' && (
        <div className="form-field">
          <label htmlFor={'checkout-method-' + booking.id}>Phương thức thanh toán</label>
          <select
            id={'checkout-method-' + booking.id}
            value={method}
            disabled={disabled || refreshing || busy || uncertain}
            onChange={(event) => {
              setMethod(event.target.value as PaymentMethod | '')
              setMessage('')
            }}
          >
            <option value="">Chọn khi đến SePay</option>
            <option value="BANK_TRANSFER">Chuyển khoản ngân hàng</option>
            <option value="NAPAS_BANK_TRANSFER">Chuyển khoản qua NAPAS</option>
          </select>
        </div>
      )}
      {message && (
        <p className="checkout-error" role="alert">
          {message}
        </p>
      )}
      {uncertain && (
        <p className="checkout-note">Yêu cầu trước sẽ được kiểm tra lại khi bạn thử tiếp.</p>
      )}
      <Button className="full-width" type="submit" busy={busy} disabled={disabled || refreshing}>
        {busy
          ? 'Đang chuyển đến SePay…'
          : action.kind === 'resume'
            ? 'Tiếp tục thanh toán'
            : uncertain
              ? 'Thử lại thanh toán'
              : 'Thanh toán qua SePay'}
        {!busy && <ArrowUpRight size={16} aria-hidden="true" />}
      </Button>
      <p className="checkout-explanation">
        <ShieldCheck size={16} aria-hidden="true" /> Bạn sẽ thanh toán tại SePay. Sân được xác nhận
        sau khi hệ thống ghi nhận thanh toán.
      </p>
    </form>
  )
}
