import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { session } from '@/shared/auth/session'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { Button } from '@/shared/components/button'
import { formatMoney } from '@/shared/utils/format'
import { useNow } from '@/shared/hooks/use-now'
import { useNavigationIntent } from '@/shared/hooks/use-navigation-intent'
import { bookingKeys } from '@/features/bookings/keys'
import { paymentKeys } from '../keys'
import type { Payment } from '../types'
import { createRefundSchema, paymentAdminApi, type CreateRefund } from '../admin-api'
import { useAdminPaymentMutation } from '../admin-queries'
import {
  clearAdminOperation,
  readAdminOperation,
  saveAdminOperation,
  uncertainAdminResult,
  type AdminOperation,
} from '../admin-operation'

export function PaymentAdminActions({
  payment,
  disabled,
}: {
  payment: Payment
  disabled: boolean
}) {
  const { user } = useAuth()
  if (!user?.roles.includes('ADMIN')) return null
  return (
    <div className="workflow-stack">
      <Reconciliation
        key={user.id + ':' + payment.id}
        payment={payment}
        userId={user.id}
        disabled={disabled}
      />
      <RefundCreation
        key={'refund:' + user.id + ':' + payment.id}
        payment={payment}
        userId={user.id}
        disabled={disabled}
      />
    </div>
  )
}

function Reconciliation({
  payment,
  userId,
  disabled,
}: {
  payment: Payment
  userId: string
  disabled: boolean
}) {
  const client = useQueryClient()
  const [message, setMessage] = useState('')
  const [checkingUntil, setCheckingUntil] = useState(0)
  const submitting = useRef(false)
  const now = useNow()
  const reconcile = useAdminPaymentMutation((id: string) => paymentAdminApi.reconcile(id))
  const latest = [...payment.attempts].sort((a, b) => b.attemptNumber - a.attemptNumber)[0]
  const cooldown = latest?.nextReconcileAt ? Date.parse(latest.nextReconcileAt) > now : false
  useEffect(() => {
    if (!checkingUntil) return
    const timer = setInterval(() => {
      if (Date.now() >= checkingUntil) {
        setCheckingUntil(0)
        return
      }
      if (document.visibilityState !== 'visible' || session.getSnapshot().user?.id !== userId)
        return
      void Promise.all([
        client.invalidateQueries({ queryKey: paymentKeys.detail(userId, payment.id) }),
        client.invalidateQueries({ queryKey: bookingKeys.all(userId) }),
      ])
    }, 3000)
    return () => clearInterval(timer)
  }, [checkingUntil, client, userId, payment.id])
  async function submit() {
    if (submitting.current || reconcile.isPending || disabled || cooldown) return
    submitting.current = true
    setMessage('')
    try {
      await reconcile.mutateAsync(payment.id)
      setMessage(
        'Đã gửi yêu cầu đối soát. Hệ thống đang kiểm tra kết quả xử lý; yêu cầu được tiếp nhận chưa đồng nghĩa thanh toán thành công.',
      )
      setCheckingUntil(Date.now() + 60_000)
    } catch (error) {
      setMessage(errorMessage(error))
    } finally {
      submitting.current = false
    }
  }
  return (
    <section className="content-panel workflow-panel" aria-label="Đối soát thanh toán">
      <h2>Đối soát với SePay</h2>
      <p>Tra cứu lần thanh toán gần nhất khi giao dịch cần xác minh hoặc chưa nhận được kết quả.</p>
      <Button
        variant="secondary"
        busy={reconcile.isPending}
        disabled={disabled || !latest || cooldown || now < checkingUntil}
        onClick={() => void submit()}
      >
        Đối soát thanh toán
      </Button>
      {cooldown && <p>Vui lòng chờ đến lượt đối soát tiếp theo.</p>}
      {now < checkingUntil && <p role="status">Đang cập nhật kết quả đối soát…</p>}
      {message && <p role={reconcile.isError ? 'alert' : 'status'}>{message}</p>}
    </section>
  )
}

function RefundCreation({
  payment,
  userId,
  disabled,
}: {
  payment: Payment
  userId: string
  disabled: boolean
}) {
  const scope = 'refund-create:' + payment.id
  const [operation, setOperation] = useState<AdminOperation<CreateRefund> | null>(() =>
    readAdminOperation(userId, scope, createRefundSchema),
  )
  const [open, setOpen] = useState(Boolean(operation))
  const [receiptId, setReceiptId] = useState(operation?.request.paymentTransactionId || '')
  const [amount, setAmount] = useState(operation ? String(operation.request.amount) : '')
  const [reason, setReason] = useState(operation?.request.reason || '')
  const [message, setMessage] = useState('')
  const submitting = useRef(false)
  const navigate = useNavigate()
  const captureNavigation = useNavigationIntent()
  const create = useAdminPaymentMutation((op: AdminOperation<CreateRefund>) =>
    paymentAdminApi.createRefund(op.request, op.idempotencyKey),
  )
  const eligible = payment.transactions.filter(
    (transaction) =>
      transaction.paymentId === payment.id &&
      transaction.transactionType === 'PAYMENT' &&
      transaction.providerStatus === 'APPROVED' &&
      transaction.currency === 'VND',
  )
  const receipt = eligible.find((item) => item.id === receiptId)
  const reserved = payment.refunds
    .filter(
      (item) =>
        item.paymentTransactionId === receiptId &&
        ['REQUESTED', 'PROCESSING', 'COMPLETED'].includes(item.status),
    )
    .reduce((sum, item) => sum + item.amount, 0)
  const remaining = receipt ? Math.max(0, receipt.amount - reserved) : 0
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || disabled) return
    const parsed = createRefundSchema.safeParse({
      paymentId: payment.id,
      paymentTransactionId: receiptId,
      amount: Number(amount),
      reason,
    })
    if (!operation && (!parsed.success || Number(amount) > remaining)) {
      setMessage(
        'Chọn giao dịch hợp lệ, số tiền nguyên dương trong số tiền còn có thể hoàn và lý do tối đa 1000 ký tự.',
      )
      return
    }
    const op = operation || saveAdminOperation(userId, scope, parsed.data!)
    setOperation(op)
    submitting.current = true
    setMessage('')
    const stillHere = captureNavigation()
    try {
      const refund = await create.mutateAsync(op)
      clearAdminOperation(userId, scope, op.idempotencyKey)
      if (stillHere()) navigate('/admin/refunds/' + encodeURIComponent(refund.id))
    } catch (error) {
      if (!stillHere()) return
      setMessage(
        error instanceof ApiError && error.code === 'REFUND_AMOUNT_EXCEEDED'
          ? 'Số tiền hoàn vượt phần còn lại của giao dịch. Kiểm tra dữ liệu mới nhất trước khi tạo lại.'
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
    <section className="content-panel workflow-panel" aria-label="Tạo yêu cầu hoàn tiền">
      <h2>Hoàn tiền thủ công</h2>
      <p>
        Tạo và theo dõi yêu cầu hoàn tiền cho khoản đã thu. Việc chuyển tiền được thực hiện bên
        ngoài hệ thống.
      </p>
      <Link to={'/admin/refunds?' + new URLSearchParams({ paymentId: payment.id })}>
        Xem các yêu cầu hoàn tiền
      </Link>
      {!open ? (
        <Button
          variant="secondary"
          disabled={disabled || !eligible.length}
          onClick={() => setOpen(true)}
        >
          Tạo yêu cầu hoàn tiền
        </Button>
      ) : (
        <form className="workflow-stack" onSubmit={(event) => void submit(event)}>
          {operation && (
            <p role="status">
              Có yêu cầu đang cần kiểm tra. Thử lại sẽ giữ nguyên thông tin yêu cầu trước.
            </p>
          )}
          <fieldset
            disabled={disabled || create.isPending || Boolean(operation)}
            className="workflow-fields"
          >
            <label className="form-field">
              Giao dịch đã thu
              <select
                aria-label="Giao dịch đã thu"
                required
                value={receiptId}
                onChange={(event) => setReceiptId(event.target.value)}
              >
                <option value="">Chọn giao dịch</option>
                {eligible.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.providerTransactionId} · {formatMoney(item.amount)}
                  </option>
                ))}
              </select>
            </label>
            {receipt && (
              <p>
                Còn có thể hoàn: <strong>{formatMoney(remaining)}</strong>
              </p>
            )}
            <label className="form-field">
              Số tiền hoàn (đ)
              <input
                type="number"
                required
                min="1"
                max={remaining}
                step="1"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
            <label className="form-field">
              Lý do hoàn tiền
              <textarea
                aria-label="Lý do hoàn tiền"
                required
                maxLength={1000}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
          </fieldset>
          {message && <p role="alert">{message}</p>}
          <Button type="submit" busy={create.isPending} disabled={disabled}>
            {operation ? 'Kiểm tra lại yêu cầu hoàn tiền' : 'Xác nhận tạo yêu cầu'}
          </Button>
        </form>
      )}
    </section>
  )
}
