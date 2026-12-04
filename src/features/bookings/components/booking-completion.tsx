import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { bookingKeys } from '../keys'
import { useCompleteBooking } from '../queries'
import type { Booking } from '../types'

export function BookingCompletion({
  booking,
  now,
  disabled,
  onBusyChange,
}: {
  booking: Booking
  now: number
  disabled: boolean
  onBusyChange: (busy: boolean) => void
}) {
  const { user } = useAuth()
  const complete = useCompleteBooking()
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const submitting = useRef(false)
  if (
    !user?.roles.some((role) => role === 'PROVIDER' || role === 'ADMIN') ||
    booking.status !== 'CONFIRMED'
  )
    return null
  const ended =
    booking.slots.length > 0 && booking.slots.every((slot) => Date.parse(slot.endAt) <= now)
  async function submit() {
    if (submitting.current || complete.isPending || disabled || !ended) return
    submitting.current = true
    onBusyChange(true)
    setMessage('')
    try {
      await complete.mutateAsync(booking.id)
      setOpen(false)
    } catch (error) {
      setMessage(
        error instanceof ApiError && error.code === 'BOOKING_COMPLETION_NOT_ALLOWED'
          ? 'Chỉ hoàn tất lượt đã xác nhận sau khi tất cả khung giờ kết thúc. Vui lòng kiểm tra trạng thái mới nhất.'
          : errorMessage(error),
      )
      await client.invalidateQueries({ queryKey: bookingKeys.detail(user?.id, booking.id) })
    } finally {
      submitting.current = false
      onBusyChange(false)
    }
  }
  return (
    <section className="workflow-panel" aria-label="Hoàn tất lượt đặt sân">
      <h2>Hoàn tất buổi chơi</h2>
      <p>
        {ended
          ? 'Xác nhận khách đã sử dụng sân để hoàn tất lượt đặt và mở quyền đánh giá.'
          : 'Có thể hoàn tất sau khi tất cả khung giờ đã kết thúc.'}
      </p>
      {open ? (
        <div className="workflow-stack">
          <p>Xác nhận hoàn tất lượt {booking.bookingCode}?</p>
          <div className="workflow-actions">
            <Button busy={complete.isPending} disabled={disabled} onClick={() => void submit()}>
              Xác nhận hoàn tất
            </Button>
            <Button
              variant="secondary"
              disabled={complete.isPending}
              onClick={() => setOpen(false)}
            >
              Quay lại
            </Button>
          </div>
        </div>
      ) : (
        <Button disabled={!ended || disabled} onClick={() => setOpen(true)}>
          Hoàn tất lượt đặt
        </Button>
      )}
      {message && <p role="alert">{message}</p>}
    </section>
  )
}
