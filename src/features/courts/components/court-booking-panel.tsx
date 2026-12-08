import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { CalendarDays, Clock3, Info } from 'lucide-react'
import { useNavigationIntent } from '@/shared/hooks/use-navigation-intent'
import { useCreateBooking } from '@/features/bookings/queries'
import {
  getHoldOperation,
  recordHoldResult,
  discardHoldOperation,
} from '@/features/bookings/hold-operation'
import { HoldRecovery } from '@/features/bookings/components/hold-recovery'
import type { CreateBookingVariables } from '@/features/bookings/types'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { useAuth } from '@/shared/auth/use-auth'
import type { AuthSnapshot } from '@/shared/auth/types'
import { Button } from '@/shared/components/button'
import { EmptyState, ErrorState } from '@/shared/components/page-state'
import { ResultsRegion } from '@/shared/components/results-region'
import { useNow } from '@/shared/hooks/use-now'
import { formatMoney } from '@/shared/utils/format'
import { useCourtAvailability } from '../queries'
import {
  bookingDate,
  MAX_BOOKING_SLOTS,
  scheduleDate,
  slotKey,
  slotUnavailableReason,
} from '../schedule'

const bookingMessages: Record<string, string> = {
  BOOKING_SLOT_UNAVAILABLE:
    'Một hoặc nhiều khung giờ vừa chọn không còn đặt được. Vui lòng chọn khung giờ khác.',
  BOOKING_SLOT_NOT_BOOKABLE:
    'Giờ mở cửa hoặc giá sân đã thay đổi. Vui lòng kiểm tra lịch và chọn lại.',
  INVALID_BOOKING_SLOTS: 'Lựa chọn chưa hợp lệ hoặc đã qua giờ bắt đầu. Vui lòng chọn lại.',
  IDEMPOTENCY_REQUEST_IN_PROGRESS:
    'Yêu cầu đang được xử lý. Vui lòng thử lại để kiểm tra kết quả giữ chỗ.',
  IDEMPOTENCY_KEY_REUSED:
    'Chưa xác định được kết quả giữ chỗ. Vui lòng tải lại trang để kiểm tra lựa chọn.',
  SESSION_CHANGED: 'Phiên đăng nhập đã thay đổi. Vui lòng kiểm tra tài khoản và thử lại.',
}

export function CourtBookingPanel({ courtId }: { courtId: string }) {
  const auth = useAuth()
  return (
    <>
      {auth.user?.roles.includes('CUSTOMER') && (
        <HoldRecovery key={auth.user.id + ':' + courtId} userId={auth.user.id} courtId={courtId} />
      )}
      <CourtSlotPicker
        key={courtId + ':' + (auth.user?.id || 'guest')}
        courtId={courtId}
        auth={auth}
      />
    </>
  )
}

function CourtSlotPicker({ courtId, auth }: { courtId: string; auth: AuthSnapshot }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const captureNavigation = useNavigationIntent()
  const now = useNow(30_000)
  const [submitError, setSubmitError] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const [operation, setOperation] = useState<CreateBookingVariables | null>(null)
  const submitting = useRef(false)
  const [sending, setSending] = useState(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const create = useCreateBooking()
  const today = bookingDate(now)
  const lockedOperation = create.isPending || uncertain ? operation : null
  const date = lockedOperation?.request.slots[0]?.date || scheduleDate(params.get('date'), today)
  const availability = useCourtAvailability(courtId, date)
  const requestedSlots = new Set(
    lockedOperation
      ? lockedOperation.request.slots.map(slotKey)
      : (params.get('slots') || '').split(','),
  )
  const selected = (availability.data?.slots || [])
    .filter((slot) => requestedSlots.has(slotKey(slot)) && !slotUnavailableReason(slot, date, now))
    .slice(0, MAX_BOOKING_SLOTS)
  const total = selected.reduce((sum, slot) => sum + (slot.totalPrice ?? 0), 0)
  const isCustomer = Boolean(auth.user?.roles.includes('CUSTOMER'))
  const locked = sending || uncertain

  function changeDate(value: string) {
    if (locked) return
    setSubmitError('')
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        next.set('date', scheduleDate(value, today))
        next.delete('slots')
        return next
      },
      { preventScrollReset: true },
    )
  }

  function toggleSlot(key: string) {
    if (locked) return
    const nextSelection = new Set(selected.map(slotKey))
    if (nextSelection.has(key)) nextSelection.delete(key)
    else if (nextSelection.size < MAX_BOOKING_SLOTS) nextSelection.add(key)
    setSubmitError('')
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        next.set('date', date)
        if (nextSelection.size) next.set('slots', [...nextSelection].sort().join(','))
        else next.delete('slots')
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || auth.status === 'restoring') return
    if (!auth.user) {
      navigate('/login', { state: { from: location.pathname + location.search } })
      return
    }
    if (!isCustomer) return
    const currentSlots = selected
    if (!uncertain && (!currentSlots.length || availability.isFetching || availability.isError)) {
      setSubmitError('Vui lòng chọn khung giờ còn hợp lệ trước khi đặt sân.')
      return
    }
    submitting.current = true
    setSending(true)
    setSubmitError('')
    let submittedOperation: CreateBookingVariables | null = null
    // A lazy destination may still be loading while this panel remains mounted.
    const stillOnBookingScreen = captureNavigation()
    try {
      const nextOperation =
        uncertain && operation
          ? operation
          : await getHoldOperation(
              auth.user.id,
              {
                courtId,
                slots: currentSlots.map(({ startTime, endTime }) => ({ date, startTime, endTime })),
              },
              operation,
            )
      if (!stillOnBookingScreen()) return
      submittedOperation = nextOperation
      setOperation(nextOperation)
      const booking = await create.mutateAsync(nextOperation)
      const terminal = ['CANCELLED', 'EXPIRED', 'COMPLETED'].includes(booking.status)
      recordHoldResult(auth.user.id, nextOperation, booking.id, terminal)
      if (!stillOnBookingScreen()) return
      setUncertain(false)
      if (terminal) {
        setOperation(null)
        setSubmitError('Lượt đặt trước đã kết thúc. Kiểm tra lịch rồi bấm Đặt sân để tạo lượt mới.')
        void availability.refetch()
        return
      }
      navigate('/bookings/' + encodeURIComponent(booking.id))
    } catch (error) {
      if (!stillOnBookingScreen()) return
      const unknownResult =
        !(error instanceof ApiError) ||
        error.status >= 500 ||
        error.code === 'IDEMPOTENCY_REQUEST_IN_PROGRESS'
      setUncertain(unknownResult && Boolean(submittedOperation))
      if (
        !unknownResult &&
        submittedOperation &&
        error instanceof ApiError &&
        !['SESSION_CHANGED', 'AUTHENTICATION_REQUIRED'].includes(error.code)
      ) {
        discardHoldOperation(auth.user.id, submittedOperation)
        setOperation(null)
      }
      setSubmitError(
        error instanceof ApiError
          ? bookingMessages[error.code] || errorMessage(error)
          : submittedOperation
            ? 'Chưa nhận được kết quả giữ chỗ. Vui lòng thử lại với lựa chọn này.'
            : 'Chưa kiểm tra được lượt đặt trước. Vui lòng thử lại.',
      )
      if (
        error instanceof ApiError &&
        ['BOOKING_SLOT_UNAVAILABLE', 'BOOKING_SLOT_NOT_BOOKABLE', 'INVALID_BOOKING_SLOTS'].includes(
          error.code,
        )
      ) {
        setParams(
          (previous) => {
            const next = new URLSearchParams(previous)
            next.delete('slots')
            return next
          },
          { replace: true, preventScrollReset: true },
        )
        void availability.refetch()
      }
    } finally {
      submitting.current = false
      if (mounted.current) setSending(false)
    }
  }

  return (
    <section className="court-booking" aria-labelledby="court-booking-title">
      <div className="booking-heading">
        <div>
          <span className="eyebrow">
            <CalendarDays size={16} aria-hidden="true" /> HẸN LỊCH RA SÂN
          </span>
          <h2 id="court-booking-title">Chọn lịch chơi của bạn</h2>
          <p>Chọn ngày và khung giờ phù hợp, rồi đặt sân để giữ chỗ.</p>
        </div>
        <span className="booking-timezone">
          <Clock3 size={15} aria-hidden="true" /> Giờ Việt Nam · GMT+7
        </span>
      </div>
      <form className="booking-form" onSubmit={(event) => void submit(event)}>
        <div className="booking-schedule">
          <div className="booking-date-row">
            <div className="form-field">
              <label htmlFor="booking-date">Ngày chơi</label>
              <input
                id="booking-date"
                type="date"
                value={date}
                min={today}
                disabled={locked}
                onChange={(event) => changeDate(event.target.value)}
              />
            </div>
            <p>Chọn tối đa {MAX_BOOKING_SLOTS} khung giờ trong ngày.</p>
          </div>
          <ResultsRegion
            fullPage
            label="Lịch khung giờ"
            layout="slots"
            pending={availability.isPending}
            updating={availability.isFetching && !availability.isPending}
            loadingLabel="Đang tải lịch sân…"
          >
            {availability.isError && (
              <ErrorState
                error={availability.error}
                title="Chưa tải được lịch sân"
                onRetry={() => void availability.refetch()}
              />
            )}
            {availability.isSuccess && !availability.data.slots.length && (
              <EmptyState
                title="Chưa có lịch cho ngày này"
                description="Bạn thử chọn ngày khác để xem giờ chơi và giá sân."
              />
            )}
            {availability.isSuccess && availability.data.slots.length > 0 && (
              <fieldset
                className="booking-slot-fieldset"
                disabled={locked || availability.isFetching}
              >
                <legend>Khung giờ chơi</legend>
                <div className="booking-slot-grid">
                  {availability.data.slots.map((slot) => {
                    const key = slotKey(slot)
                    const chosen = selected.some((item) => slotKey(item) === key)
                    const reason = slotUnavailableReason(slot, date, now)
                    const atLimit = selected.length >= MAX_BOOKING_SLOTS && !chosen
                    return (
                      <button
                        type="button"
                        key={key}
                        className="booking-slot"
                        aria-pressed={chosen}
                        disabled={Boolean(reason) || atLimit}
                        onClick={() => toggleSlot(key)}
                      >
                        <span className="booking-slot-time">
                          {slot.startTime.slice(0, 5)} – {slot.endTime.slice(0, 5)}
                        </span>
                        <span className="booking-slot-price">
                          {reason ||
                            (slot.totalPrice !== null
                              ? formatMoney(slot.totalPrice)
                              : 'Chưa có giá')}
                        </span>
                        <span className="booking-slot-indicator" aria-hidden="true">
                          {reason ? '−' : chosen ? '✓' : '+'}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            )}
          </ResultsRegion>
          <p className="booking-availability-note">
            <Info size={16} aria-hidden="true" /> Lịch cập nhật trạng thái giữ chỗ và đặt sân mỗi 30
            giây. Khung giờ được kiểm tra lại khi bạn đặt sân.
          </p>
        </div>
        <aside className="booking-summary" aria-labelledby="booking-summary-title">
          <h3 id="booking-summary-title">Lựa chọn của bạn</h3>
          <p className="booking-selection-count" role="status">
            Đã chọn {selected.length} khung giờ
          </p>
          {selected.length > 0 ? (
            <ul className="booking-selected-list">
              {selected.map((slot) => (
                <li key={slotKey(slot)}>
                  <span>
                    {slot.startTime.slice(0, 5)} – {slot.endTime.slice(0, 5)}
                  </span>
                  <strong>{formatMoney(slot.totalPrice ?? 0)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p>Chọn khung giờ bên cạnh để xem tạm tính.</p>
          )}
          <div className="booking-total">
            <span>Tạm tính</span>
            <strong>{formatMoney(total)}</strong>
          </div>
          <p>Giá cuối cùng và hạn giữ chỗ sẽ được xác nhận khi đặt sân.</p>
          {submitError && (
            <p className="booking-submit-error" role="alert">
              {submitError}
            </p>
          )}
          {uncertain && (
            <p className="booking-pending-note">
              Giữ nguyên lựa chọn và thử lại để kiểm tra yêu cầu trước, tránh tạo thêm lượt đặt sân.
            </p>
          )}
          {auth.user && !isCustomer && (
            <p className="booking-pending-note">Tính năng đặt sân dành cho tài khoản khách hàng.</p>
          )}
          <Button
            type="submit"
            className="full-width"
            busy={sending || auth.status === 'restoring'}
            disabled={
              (!uncertain &&
                (!selected.length || availability.isFetching || !availability.isSuccess)) ||
              Boolean(auth.user && !isCustomer)
            }
          >
            {sending
              ? 'Đang giữ chỗ…'
              : uncertain
                ? 'Thử lại giữ chỗ'
                : auth.user
                  ? 'Đặt sân'
                  : 'Đăng nhập để đặt sân'}
          </Button>
        </aside>
      </form>
    </section>
  )
}
