import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { Button } from '@/shared/components/button'
import { useNavigationIntent } from '@/shared/hooks/use-navigation-intent'
import { useCreateBooking } from '../queries'
import { readPendingHolds, discardHoldOperation, recordHoldResult } from '../hold-operation'
import type { CreateBookingVariables } from '../types'

export function HoldRecovery({ userId, courtId }: { userId: string; courtId: string }) {
  const [operations, setOperations] = useState(() => readPendingHolds(userId, courtId))
  const [message, setMessage] = useState('')
  const create = useCreateBooking()
  const navigate = useNavigate()
  const captureNavigation = useNavigationIntent()
  async function recover(operation: CreateBookingVariables) {
    if (create.isPending) return
    const stillHere = captureNavigation()
    setMessage('')
    try {
      const booking = await create.mutateAsync(operation)
      recordHoldResult(
        userId,
        operation,
        booking.id,
        ['CANCELLED', 'EXPIRED', 'COMPLETED'].includes(booking.status),
      )
      if (stillHere()) navigate('/bookings/' + encodeURIComponent(booking.id))
    } catch (error) {
      if (!stillHere()) return
      setMessage(errorMessage(error))
      if (
        error instanceof ApiError &&
        error.status >= 400 &&
        error.status < 500 &&
        !['IDEMPOTENCY_REQUEST_IN_PROGRESS', 'SESSION_CHANGED', 'AUTHENTICATION_REQUIRED'].includes(
          error.code,
        )
      ) {
        discardHoldOperation(userId, operation)
        setOperations((previous) =>
          previous.filter((item) => item.idempotencyKey !== operation.idempotencyKey),
        )
      }
    }
  }
  if (!operations.length && !message) return null
  return (
    <section className="content-panel workflow-panel" aria-label="Khôi phục giữ chỗ">
      <h2>Kiểm tra yêu cầu giữ chỗ trước</h2>
      <p>
        Có yêu cầu chưa nhận được kết quả. Kiểm tra lại để mở lượt đặt đã tạo, kể cả khi khung giờ
        đang được giữ.
      </p>
      {operations.map((operation) => (
        <div key={operation.idempotencyKey} className="workflow-stack">
          <p>
            {operation.request.slots
              .map(
                (slot) =>
                  `${slot.date} · ${slot.startTime.slice(0, 5)}–${slot.endTime.slice(0, 5)}`,
              )
              .join(', ')}
          </p>
          <Button busy={create.isPending} onClick={() => void recover(operation)}>
            Kiểm tra yêu cầu giữ chỗ
          </Button>
        </div>
      ))}
      {message && <p role="alert">{message}</p>}
    </section>
  )
}
