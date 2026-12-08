import { useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '@/shared/auth/use-auth'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { Button } from '@/shared/components/button'
import { ErrorState, SectionLoadingState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { ImageUploader } from '@/shared/uploads/image-uploader'
import { formatMoney } from '@/shared/utils/format'
import { readUuid } from '@/shared/utils/record-filters'
import { formatBookingTime } from '@/features/bookings/presentation'
import {
  completeRefundSchema,
  paymentAdminApi,
  type CompleteRefund,
  type Refund,
} from '../admin-api'
import { useAdminPaymentMutation, useRefund } from '../admin-queries'
import {
  clearAdminOperation,
  readAdminOperation,
  saveAdminOperation,
  uncertainAdminResult,
  type AdminOperation,
} from '../admin-operation'
import { refundStatusLabels } from '../presentation'

export function Component() {
  const { id = '' } = useParams()
  const validId = readUuid(id)
  const query = useRefund(validId || '')
  usePageLoading(query.isLoading)
  const { user } = useAuth()
  return (
    <div className="workflow-stack refund-detail-page">
      <Link to="/admin/refunds">← Quản lý hoàn tiền</Link>
      <h1>Chi tiết hoàn tiền</h1>
      {!validId ? (
        <p role="alert">Mã hoàn tiền không hợp lệ.</p>
      ) : query.isPending ? (
        <SectionLoadingState label="Đang tải chi tiết hoàn tiền…" />
      ) : (
        <>
          {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
          {query.data && user && (
            <RefundDetails
              key={user.id + ':' + id}
              refund={query.data}
              userId={user.id}
              disabled={query.isFetching || query.isError}
              refresh={() => void query.refetch()}
            />
          )}
        </>
      )}
    </div>
  )
}

function RefundDetails({
  refund,
  userId,
  disabled,
  refresh,
}: {
  refund: Refund
  userId: string
  disabled: boolean
  refresh: () => void
}) {
  const [decision, setDecision] = useState<'processing' | 'rejection' | 'cancellation' | null>(null)
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const change = useAdminPaymentMutation((action: 'processing' | 'rejection' | 'cancellation') =>
    action === 'processing'
      ? paymentAdminApi.startRefund(refund.id, refund.version)
      : paymentAdminApi.decideRefund(refund.id, action, refund.version, reason.trim()),
  )
  const submitting = useRef(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!decision || submitting.current || disabled) return
    if (decision !== 'processing' && (!reason.trim() || reason.trim().length > 1000)) {
      setMessage('Nhập lý do từ 1 đến 1000 ký tự.')
      return
    }
    submitting.current = true
    setMessage('')
    try {
      await change.mutateAsync(decision)
      setDecision(null)
      setReason('')
    } catch (error) {
      setMessage(
        error instanceof ApiError && error.code === 'OPTIMISTIC_LOCK_CONFLICT'
          ? 'Yêu cầu đã được người khác cập nhật. Kiểm tra trạng thái mới nhất trước khi xác nhận lại.'
          : errorMessage(error),
      )
    } finally {
      submitting.current = false
    }
  }
  return (
    <>
      <section className="content-panel workflow-panel">
        <div className="workflow-heading">
          <h2>{formatMoney(refund.amount)}</h2>
          <span className="badge">{refundStatusLabels[refund.status]}</span>
        </div>
        <p>{refund.reason}</p>
        <dl className="booking-meta">
          <div>
            <dt>Tạo lúc</dt>
            <dd>{formatBookingTime(refund.createdAt)}</dd>
          </div>
          {refund.processingStartedAt && (
            <div>
              <dt>Bắt đầu xử lý</dt>
              <dd>{formatBookingTime(refund.processingStartedAt)}</dd>
            </div>
          )}
          {refund.completedAt && (
            <div>
              <dt>Hoàn tất lúc</dt>
              <dd>{formatBookingTime(refund.completedAt)}</dd>
            </div>
          )}
          {refund.refundReference && (
            <div>
              <dt>Mã chuyển tiền</dt>
              <dd>{refund.refundReference}</dd>
            </div>
          )}
          {refund.evidenceAssetId && (
            <div>
              <dt>Mã chứng từ</dt>
              <dd className="record-id">{refund.evidenceAssetId}</dd>
            </div>
          )}
        </dl>
        {refund.adminNote && <p className="preserve-lines">Ghi chú nội bộ: {refund.adminNote}</p>}
        <Link to={'/admin/payments/' + encodeURIComponent(refund.paymentId)}>
          Xem thanh toán gốc
        </Link>
        <Button variant="secondary" disabled={disabled || change.isPending} onClick={refresh}>
          Cập nhật hoàn tiền
        </Button>
      </section>
      {refund.status === 'REQUESTED' && (
        <section className="content-panel workflow-panel" aria-label="Xử lý yêu cầu hoàn tiền">
          <h2>Xử lý yêu cầu</h2>
          {!decision ? (
            <div className="workflow-actions">
              <Button
                disabled={disabled || change.isPending}
                onClick={() => setDecision('processing')}
              >
                Bắt đầu xử lý
              </Button>
              <Button
                variant="secondary"
                disabled={disabled || change.isPending}
                onClick={() => setDecision('rejection')}
              >
                Từ chối yêu cầu
              </Button>
              <Button
                variant="danger"
                disabled={disabled || change.isPending}
                onClick={() => setDecision('cancellation')}
              >
                Hủy yêu cầu hoàn tiền
              </Button>
            </div>
          ) : (
            <form onSubmit={(event) => void submit(event)} className="workflow-stack">
              <p>
                {decision === 'processing'
                  ? 'Xác nhận bắt đầu xử lý? Sau bước này chỉ có thể ghi nhận hoàn tất chuyển tiền.'
                  : decision === 'rejection'
                    ? 'Xác nhận từ chối yêu cầu hoàn tiền?'
                    : 'Xác nhận hủy yêu cầu hoàn tiền?'}
              </p>
              {decision !== 'processing' && (
                <label className="form-field">
                  Lý do quyết định
                  <textarea
                    aria-label="Lý do quyết định"
                    required
                    maxLength={1000}
                    disabled={disabled || change.isPending}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
              )}
              <div className="workflow-actions">
                <Button type="submit" busy={change.isPending} disabled={disabled}>
                  Xác nhận{' '}
                  {decision === 'processing'
                    ? 'xử lý'
                    : decision === 'rejection'
                      ? 'từ chối'
                      : 'hủy hoàn tiền'}
                </Button>
                <Button
                  variant="secondary"
                  disabled={change.isPending}
                  onClick={() => setDecision(null)}
                >
                  Quay lại
                </Button>
              </div>
            </form>
          )}
          {message && <p role="alert">{message}</p>}
        </section>
      )}
      {refund.status === 'PROCESSING' && (
        <RefundCompletion refund={refund} userId={userId} disabled={disabled || change.isPending} />
      )}
    </>
  )
}

function RefundCompletion({
  refund,
  userId,
  disabled,
}: {
  refund: Refund
  userId: string
  disabled: boolean
}) {
  const scope = 'refund-complete:' + refund.id
  const [operation, setOperation] = useState<AdminOperation<CompleteRefund> | null>(() =>
    readAdminOperation(userId, scope, completeRefundSchema),
  )
  const [reference, setReference] = useState(operation?.request.refundReference || '')
  const [note, setNote] = useState(operation?.request.adminNote || '')
  const [evidence, setEvidence] = useState<string | null>(
    operation?.request.evidenceAssetId || null,
  )
  const [confirmed, setConfirmed] = useState(false)
  const [evidenceBusy, setEvidenceBusy] = useState(false)
  const [message, setMessage] = useState('')
  const submitting = useRef(false)
  const complete = useAdminPaymentMutation((op: AdminOperation<CompleteRefund>) =>
    paymentAdminApi.completeRefund(refund.id, op.request, op.idempotencyKey),
  )
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || disabled || evidenceBusy) return
    const parsed = completeRefundSchema.safeParse({
      version: refund.version,
      refundReference: reference,
      adminNote: note || null,
      evidenceAssetId: evidence,
    })
    if ((!parsed.success || !confirmed) && !operation) {
      setMessage('Nhập mã chuyển tiền và xác nhận đã chuyển tiền trước khi hoàn tất.')
      return
    }
    const op = operation || saveAdminOperation(userId, scope, parsed.data!)
    setOperation(op)
    submitting.current = true
    setMessage('')
    try {
      await complete.mutateAsync(op)
      clearAdminOperation(userId, scope, op.idempotencyKey)
    } catch (error) {
      setMessage(
        error instanceof ApiError && error.code === 'REFUND_EVIDENCE_INVALID'
          ? 'Chứng từ không hợp lệ hoặc đã hết hạn. Tải lại ảnh cho đúng yêu cầu hoàn tiền.'
          : errorMessage(error),
      )
      if (!uncertainAdminResult(error)) {
        clearAdminOperation(userId, scope, op.idempotencyKey)
        setOperation(null)
      }
    } finally {
      submitting.current = false
    }
  }
  return (
    <section className="content-panel workflow-panel" aria-label="Ghi nhận hoàn tất hoàn tiền">
      <h2>Ghi nhận đã chuyển tiền</h2>
      <p>
        Chỉ xác nhận sau khi đã chuyển {formatMoney(refund.amount)} cho khách. Hệ thống lưu kết quả
        và chứng từ chuyển tiền.
      </p>
      {operation && (
        <p role="status">
          Kết quả lần xác nhận trước chưa rõ. Thử lại sẽ giữ nguyên thông tin và mã yêu cầu.
        </p>
      )}
      <form onSubmit={(event) => void submit(event)} className="workflow-stack">
        <fieldset
          className="workflow-fields"
          disabled={disabled || complete.isPending || Boolean(operation)}
        >
          <label className="form-field">
            Mã chuyển tiền
            <input
              required
              maxLength={255}
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </label>
          <label className="form-field">
            Ghi chú nội bộ
            <textarea
              aria-label="Ghi chú nội bộ"
              maxLength={2000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
        </fieldset>
        {!operation && (
          <ImageUploader
            scope={{ purpose: 'REFUND_EVIDENCE', resourceId: refund.id }}
            onBusyChange={setEvidenceBusy}
            disabled={disabled || complete.isPending}
            onUploaded={async (image) => {
              setEvidence(image.uploadId)
            }}
          />
        )}
        {evidence && (
          <p role="status">
            Đã tải chứng từ. Chứng từ chưa gắn với yêu cầu sẽ hết hạn sau 15 phút từ lúc bắt đầu
            tải.
          </p>
        )}
        {!operation && (
          <label className="workflow-check">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={disabled || complete.isPending}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            Tôi xác nhận đã chuyển tiền cho khách
          </label>
        )}
        {message && <p role="alert">{message}</p>}
        <Button
          type="submit"
          busy={complete.isPending}
          disabled={disabled || evidenceBusy || (!operation && !confirmed)}
        >
          {operation ? 'Kiểm tra lại kết quả hoàn tiền' : 'Xác nhận hoàn tất hoàn tiền'}
        </Button>
      </form>
    </section>
  )
}
