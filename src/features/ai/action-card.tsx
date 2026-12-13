import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Clock3, ExternalLink, ShieldCheck } from 'lucide-react'
import { useNow } from '@/shared/hooks/use-now'
import { bookingKeys } from '@/features/bookings/keys'
import {
  bookingStatusLabels,
  readBookingStatus,
  formatBookingTime,
} from '@/features/bookings/presentation'
import { paymentKeys } from '@/features/payments/keys'
import { aiApi, aiError, aiKeys } from './api'
import type { Action } from './schemas'

const titles = {
  CREATE_BOOKING: 'Đề xuất đặt sân',
  CANCEL_BOOKING: 'Đề xuất hủy đặt sân',
  PAYMENT_CHECKOUT: 'Đề xuất thanh toán',
}
const statuses = {
  PENDING_CONFIRMATION: 'Chờ bạn xác nhận',
  EXECUTED: 'Đã thực hiện',
  REJECTED: 'Đã từ chối',
  EXPIRED: 'Đã hết hạn',
  STALE: 'Thông tin đã thay đổi',
  FAILED: 'Chưa thực hiện được',
}
export function ActionCard({
  proposal,
  user,
  customer,
}: {
  proposal: Action
  user: string
  customer: boolean
}) {
  const client = useQueryClient()
  const now = useNow()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [review, setReview] = useState(false)
  const [uncertain, setUncertain] = useState<'confirm' | 'reject' | null>(null)
  const operation = useRef<AbortController | null>(null)
  useEffect(() => () => operation.current?.abort(), [])
  const state = useQuery({
    queryKey: aiKeys.action(user, proposal.actionId),
    queryFn: ({ signal }) => aiApi.action(user, proposal.actionId, signal),
    enabled: customer,
    retry: false,
    staleTime: 0,
  })
  const action = state.data?.action ?? proposal
  const expired = Date.parse(action.expiresAt) <= now
  const pending = action.status === 'PENDING_CONFIRMATION' && !expired
  const summary = action.data
  const receipt = state.data?.result
  const status = expired && action.status === 'PENDING_CONFIRMATION' ? 'EXPIRED' : action.status
  const bookingStatus = readBookingStatus(summary?.bookingStatus ?? null)

  async function decide(decision: 'confirm' | 'reject') {
    if (operation.current || !pending || !customer || (uncertain && uncertain !== decision)) return
    const controller = new AbortController()
    operation.current = controller
    setBusy(true)
    setError('')
    try {
      const result = await aiApi.decide(user, action.actionId, decision, controller.signal)
      controller.signal.throwIfAborted()
      client.setQueryData(aiKeys.action(user, action.actionId), result)
      setReview(false)
      setUncertain(null)
      void client.invalidateQueries({ queryKey: bookingKeys.all(user) })
      void client.invalidateQueries({ queryKey: paymentKeys.all(user) })
    } catch (cause) {
      if (controller.signal.aborted) return
      setError(aiError(cause))
      setUncertain(decision)
      // Resolve lost responses or decisions from another tab before offering another action.
      const updated = await state.refetch()
      if (updated.data?.action.status !== 'PENDING_CONFIRMATION' && updated.data) {
        setUncertain(null)
        setReview(false)
      }
    } finally {
      if (operation.current === controller) {
        operation.current = null
        setBusy(false)
      }
    }
  }
  return (
    <section className="ai-action" aria-label={titles[action.type]}>
      <div className="ai-action-heading">
        <ShieldCheck size={17} aria-hidden="true" />
        <strong>{titles[action.type]}</strong>
      </div>
      <span className={'ai-action-status ai-action-status-' + status.toLowerCase()}>
        {status === 'EXECUTED' && <Check size={13} aria-hidden="true" />}
        {statuses[status]}
      </span>
      {summary ? (
        <>
          {(summary.courtName || summary.bookingCode) && (
            <p>
              <strong>{summary.courtName || summary.bookingCode}</strong>
            </p>
          )}
          {summary.slots.map((slot, i) => (
            <p key={i} className="ai-slot">
              {slot.date.split('-').reverse().join('/')} · {slot.startTime.slice(0, 5)}–
              {slot.endTime.slice(0, 5)}
            </p>
          ))}
          {summary.totalAmount !== null && (
            <p className="ai-price">
              {new Intl.NumberFormat('vi-VN', {
                style: 'currency',
                currency: summary.currency || 'VND',
              }).format(summary.totalAmount)}
            </p>
          )}
          {bookingStatus && <p>Trạng thái lượt đặt: {bookingStatusLabels[bookingStatus]}</p>}
          {summary.paymentMethod && <p>Phương thức: {summary.paymentMethod}</p>}
          {summary.checkoutMode && (
            <p>
              {summary.checkoutMode === 'RESUME'
                ? 'Tiếp tục lần thanh toán hiện có'
                : 'Tạo lần thanh toán mới'}
            </p>
          )}
          {summary.cancellationReason && <p>Lý do hủy: {summary.cancellationReason}</p>}
          {summary.notice && <p className="ai-note">{summary.notice}</p>}
        </>
      ) : (
        <p>Không đọc được nội dung đề xuất. Hãy yêu cầu trợ lý tạo đề xuất mới.</p>
      )}
      {pending && (
        <p className="ai-note">
          <Clock3 size={13} aria-hidden="true" /> Hết hạn lúc {formatBookingTime(action.expiresAt)}{' '}
          (giờ Việt Nam)
        </p>
      )}
      {status === 'EXECUTED' && receipt && (
        <div className="ai-receipt">
          {receipt.bookingCode && (
            <p>
              Mã đặt sân: <strong>{receipt.bookingCode}</strong>
            </p>
          )}
          {(receipt.totalAmount !== undefined || receipt.amount !== undefined) && (
            <p>
              Số tiền thực hiện:{' '}
              <strong>
                {new Intl.NumberFormat('vi-VN', {
                  style: 'currency',
                  currency: receipt.currency || summary?.currency || 'VND',
                }).format(receipt.totalAmount ?? receipt.amount!)}
              </strong>
            </p>
          )}
          {receipt.status === 'HELD' && <p>Đã giữ chỗ, đang chờ thanh toán.</p>}
          {receipt.holdExpiresAt && (
            <p>Giữ chỗ đến {formatBookingTime(receipt.holdExpiresAt)} (giờ Việt Nam)</p>
          )}
          {receipt.expiresAt && (
            <p>Hạn thanh toán: {formatBookingTime(receipt.expiresAt)} (giờ Việt Nam)</p>
          )}
          {action.type === 'CANCEL_BOOKING' && (
            <p>Đã hủy đặt sân. Khoản tiền đã thu không tự động được hoàn.</p>
          )}
          {action.type === 'PAYMENT_CHECKOUT' && (
            <p>Đã chuẩn bị thanh toán; giao dịch chưa được xác nhận thành công.</p>
          )}
          {receipt.bookingId && (
            <a className="ai-text-link" href={'/bookings/' + receipt.bookingId}>
              Xem lượt đặt <ExternalLink size={13} aria-hidden="true" />
            </a>
          )}
          {receipt.paymentId && (
            <a className="ai-text-link" href={'/payments/' + receipt.paymentId}>
              Tiếp tục thanh toán <ExternalLink size={13} aria-hidden="true" />
            </a>
          )}
        </div>
      )}
      {['EXPIRED', 'STALE', 'FAILED'].includes(status) && (
        <p className="ai-note">Hãy nhờ trợ lý kiểm tra lại và tạo đề xuất mới.</p>
      )}
      {!customer && pending && (
        <p className="ai-note">Cần tài khoản khách hàng để xác nhận đề xuất.</p>
      )}
      {customer && pending && summary && (
        <>
          {review && (
            <p className="ai-note">
              {action.type === 'CANCEL_BOOKING'
                ? 'Bạn xác nhận hủy lượt đặt với thông tin trên?'
                : 'Bạn xác nhận thực hiện đúng đề xuất và số tiền trên?'}
            </p>
          )}
          <div className="ai-action-buttons">
            <button
              type="button"
              className="ai-primary"
              disabled={busy || state.isPending || state.isError || uncertain === 'reject'}
              onClick={() =>
                review || uncertain === 'confirm' ? void decide('confirm') : setReview(true)
              }
            >
              {busy
                ? 'Đang xử lý…'
                : review || uncertain === 'confirm'
                  ? 'Xác nhận thực hiện'
                  : 'Xem và xác nhận'}
            </button>
            <button
              type="button"
              className="ai-secondary"
              disabled={busy || state.isPending || state.isError || uncertain === 'confirm'}
              onClick={() => void decide('reject')}
            >
              Từ chối
            </button>
          </div>
        </>
      )}
      {(error || state.isError) && (
        <p className="ai-error" role="alert">
          {error || aiError(state.error)}
        </p>
      )}
      {customer && (
        <button
          type="button"
          className="ai-text-link"
          disabled={busy || state.isFetching}
          onClick={() => void state.refetch()}
        >
          Cập nhật trạng thái
        </button>
      )}
    </section>
  )
}
