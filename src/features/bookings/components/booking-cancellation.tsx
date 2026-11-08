import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { paymentKeys } from '@/features/payments/keys'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { bookingKeys } from '../keys'
import { useCancelBooking } from '../queries'
import type { Booking } from '../types'

interface Props {
  booking: Booking
  open: boolean
  disabled: boolean
  onOpenChange: (open: boolean) => void
  onBusyChange: (busy: boolean) => void
}

export function BookingCancellation(props: Props) {
  const { user } = useAuth()
  // GET booking and cancellation share the same resource access policy on BE.
  const authorized =
    user &&
    (user.roles.includes('ADMIN') ||
      user.roles.includes('PROVIDER') ||
      (user.roles.includes('CUSTOMER') && user.id === props.booking.customerId))
  if (!authorized) return null
  return <CancellationForm key={user.id + ':' + props.booking.id} {...props} userId={user.id} />
}

function CancellationForm({
  booking,
  open,
  disabled,
  onOpenChange,
  onBusyChange,
  userId,
}: Props & { userId: string }) {
  const cancel = useCancelBooking()
  const client = useQueryClient()
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const submitting = useRef(false)
  const mounted = useRef(true)
  const reasonInput = useRef<HTMLTextAreaElement>(null)
  const cancellable = ['HELD', 'PENDING_PAYMENT', 'CONFIRMED'].includes(booking.status)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      onBusyChange(false)
    }
  }, [onBusyChange])
  useEffect(() => {
    if (open) reasonInput.current?.focus()
  }, [open])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || disabled || !cancellable) return
    const trimmed = reason.trim()
    if (!trimmed || trimmed.length > 500) {
      setMessage('Vui lòng nhập lý do hủy từ 1 đến 500 ký tự.')
      reasonInput.current?.focus()
      return
    }
    submitting.current = true
    onBusyChange(true)
    setMessage('')
    try {
      await cancel.mutateAsync({
        bookingId: booking.id,
        request: { version: booking.version, reason: trimmed },
      })
      if (mounted.current) onOpenChange(false)
    } catch (error) {
      if (!mounted.current) return
      setMessage(
        error instanceof ApiError && error.code === 'OPTIMISTIC_LOCK_CONFLICT'
          ? 'Thông tin đặt sân đã thay đổi. Kiểm tra trạng thái mới nhất trước khi xác nhận hủy lại.'
          : error instanceof ApiError && error.code === 'BOOKING_CANCELLATION_NOT_ALLOWED'
            ? 'Trạng thái hiện tại không cho phép hủy. Vui lòng kiểm tra thông tin mới nhất.'
            : error instanceof ApiError && error.status < 500
              ? errorMessage(error)
              : 'Chưa xác định được kết quả hủy. Hệ thống sẽ kiểm tra lại trạng thái trước khi bạn thử lại.',
      )
      // A failed response may still have committed. Read before offering another action;
      // an unsuccessful refresh disables actions in the parent until a fresh read succeeds.
      await Promise.all([
        client.invalidateQueries({ queryKey: bookingKeys.detail(userId, booking.id) }),
        client.invalidateQueries({ queryKey: paymentKeys.forBooking(userId, booking.id) }),
      ])
    } finally {
      submitting.current = false
      if (mounted.current) onBusyChange(false)
    }
  }

  if (!cancellable)
    return booking.status === 'CANCELLED' ? (
      <p className="booking-notice" role="status">
        Lượt đặt sân đã được hủy. Trạng thái thanh toán được hiển thị riêng bên dưới.
      </p>
    ) : null

  return (
    <section className="content-panel booking-cancel-panel" aria-label="Hủy lượt đặt sân">
      <h2>Thay đổi kế hoạch?</h2>
      <p>Hủy sẽ giải phóng khung giờ. Thao tác này không tự động hoàn tiền.</p>
      {!open ? (
        <Button
          id="booking-cancel-trigger"
          variant="secondary"
          disabled={disabled}
          onClick={() => onOpenChange(true)}
        >
          Hủy lượt đặt sân
        </Button>
      ) : (
        <form onSubmit={(event) => void submit(event)} aria-label="Xác nhận hủy lượt đặt sân">
          <p>
            Bạn muốn hủy lượt đặt <strong>{booking.bookingCode}</strong>?
          </p>
          <div className="form-field">
            <label htmlFor="cancellation-reason">Lý do hủy</label>
            <textarea
              id="cancellation-reason"
              ref={reasonInput}
              value={reason}
              maxLength={500}
              disabled={cancel.isPending || disabled}
              rows={3}
              aria-describedby={message ? 'cancellation-message' : undefined}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
          {message && (
            <p id="cancellation-message" className="checkout-error" role="alert">
              {message}
            </p>
          )}
          <div className="booking-cancel-actions">
            <Button
              variant="secondary"
              disabled={cancel.isPending}
              onClick={() => {
                onOpenChange(false)
                requestAnimationFrame(() =>
                  document.getElementById('booking-cancel-trigger')?.focus(),
                )
              }}
            >
              Giữ lịch đặt
            </Button>
            <Button variant="danger" type="submit" busy={cancel.isPending} disabled={disabled}>
              Xác nhận hủy
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
