import { useState, type FormEvent } from 'react'
import { CalendarOff, Plus, Trash2 } from 'lucide-react'
import { ApiError, errorMessage } from '@/shared/api/errors'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DatePicker,
  EmptyState,
  ErrorState,
  Input,
  SkeletonGroup,
  Modal,
  toast,
} from '@/shared/components'
import type { CourtClosure } from '../api'
import { COURT_LIMITS, isValidWholeMinuteTime, timeToMinutes, toTimeInput } from '../court-form'
import { useCourtClosures, useCreateCourtClosure, useDeleteCourtClosure } from '../queries'

export function CourtClosuresPanel({
  courtId,
  date,
  onDateChange,
  title = 'Đóng cửa tạm thời',
  description = 'Chặn các khung giờ bảo trì hoặc sự kiện riêng trong một ngày cụ thể.',
}: {
  courtId: string
  date: string
  onDateChange?: (nextDate: string) => void
  title?: string
  description?: string
}) {
  const closuresQuery = useCourtClosures(courtId, date)
  const createClosure = useCreateCourtClosure(courtId)
  const deleteClosure = useDeleteCourtClosure(courtId, date)

  const [startTime, setStartTime] = useState('12:00')
  const [endTime, setEndTime] = useState('14:00')
  const [reason, setReason] = useState('')
  const [validationError, setValidationError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<CourtClosure | null>(null)

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (createClosure.isPending) return

    const trimmedReason = reason.trim()
    if (!date) {
      setValidationError('Vui lòng chọn ngày đóng cửa.')
      return
    }
    if (!isValidWholeMinuteTime(startTime) || !isValidWholeMinuteTime(endTime)) {
      setValidationError('Giờ bắt đầu và kết thúc phải đúng định dạng HH:mm (phút tròn).')
      return
    }
    if (timeToMinutes(startTime) >= timeToMinutes(endTime)) {
      setValidationError('Giờ bắt đầu đóng cửa phải trước giờ kết thúc.')
      return
    }
    if (!trimmedReason || trimmedReason.length > COURT_LIMITS.maxClosureReasonLength) {
      setValidationError(
        `Vui lòng nhập lý do đóng cửa từ 1 đến ${COURT_LIMITS.maxClosureReasonLength} ký tự.`,
      )
      return
    }

    const existing = closuresQuery.data ?? []
    const overlaps = existing.some(
      (item) =>
        timeToMinutes(startTime) < timeToMinutes(item.endTime) &&
        timeToMinutes(endTime) > timeToMinutes(item.startTime),
    )
    if (overlaps) {
      setValidationError('Khoảng thời gian này bị trùng với một lịch đóng cửa đã có.')
      return
    }

    setValidationError('')
    try {
      await createClosure.mutateAsync({
        closureDate: date,
        startTime,
        endTime,
        reason: trimmedReason,
      })
      setReason('')
      toast.success('Đã thêm lịch đóng cửa tạm thời', `${date} · ${startTime} – ${endTime}`)
    } catch {
      // ErrorState displays API error.
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleteClosure.isPending) return
    try {
      await deleteClosure.mutateAsync(deleteTarget.id)
      toast.success('Đã xóa lịch đóng cửa')
      setDeleteTarget(null)
    } catch {
      // Error is shown in modal.
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="provider-section-head">
          <div>
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          {onDateChange && (
            <div style={{ minWidth: 210 }}>
              <DatePicker
                label="Ngày áp dụng"
                value={date}
                clearable={false}
                onValueChange={(nextDate) => {
                  if (nextDate) onDateChange(nextDate)
                }}
              />
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="provider-stack">
        <form
          className="provider-closure-form"
          noValidate
          onSubmit={(event) => void handleCreate(event)}
        >
          <Input
            label="Từ giờ"
            type="time"
            step={60}
            required
            value={startTime}
            disabled={createClosure.isPending}
            onChange={(event) => setStartTime(event.target.value)}
          />
          <Input
            label="Đến giờ"
            type="time"
            step={60}
            required
            value={endTime}
            disabled={createClosure.isPending}
            onChange={(event) => setEndTime(event.target.value)}
          />
          <Input
            label="Lý do đóng cửa"
            required
            maxLength={COURT_LIMITS.maxClosureReasonLength}
            placeholder="VD: Bảo trì mặt sân, thay lưới…"
            value={reason}
            disabled={createClosure.isPending}
            onChange={(event) => setReason(event.target.value)}
          />
          <Button type="submit" busy={createClosure.isPending}>
            <Plus size={16} aria-hidden="true" /> Thêm lịch đóng
          </Button>
        </form>

        {validationError && (
          <p className="ds-error-text" role="alert">
            {validationError}
          </p>
        )}
        {createClosure.isError && (
          <ErrorState title="Chưa tạo được lịch đóng cửa" error={createClosure.error} />
        )}

        {closuresQuery.isPending ? (
          <SkeletonGroup label="Đang tải lịch đóng cửa…" />
        ) : closuresQuery.isError ? (
          <ErrorState error={closuresQuery.error} onRetry={() => void closuresQuery.refetch()} />
        ) : closuresQuery.data.length === 0 ? (
          <EmptyState
            title={`Ngày ${date} chưa có lịch đóng cửa`}
            description="Toàn bộ khung giờ trong ngày vẫn tuân theo giờ mở cửa hàng tuần."
          />
        ) : (
          <ul className="provider-list" aria-label={`Danh sách lịch đóng cửa ngày ${date}`}>
            {closuresQuery.data.map((closure) => (
              <li key={closure.id} className="provider-list-item">
                <div className="provider-list-main">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Badge variant="warning" size="sm">
                      <CalendarOff size={12} aria-hidden="true" /> {toTimeInput(closure.startTime)}{' '}
                      – {toTimeInput(closure.endTime)}
                    </Badge>
                    <strong>{closure.reason}</strong>
                  </div>
                  <span className="muted" style={{ fontSize: '0.8rem' }}>
                    Ngày {closure.closureDate}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={deleteClosure.isPending}
                  aria-label={`Xóa lịch đóng cửa ${toTimeInput(closure.startTime)} – ${toTimeInput(closure.endTime)}`}
                  onClick={() => {
                    deleteClosure.reset()
                    setDeleteTarget(closure)
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" /> Xóa
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        variant="danger"
        size="sm"
        title="Xóa lịch đóng cửa"
        description={
          deleteTarget
            ? `Mở lại khung giờ ${toTimeInput(deleteTarget.startTime)} – ${toTimeInput(deleteTarget.endTime)} ngày ${deleteTarget.closureDate}?`
            : undefined
        }
        loading={deleteClosure.isPending}
        error={
          deleteClosure.isError
            ? deleteClosure.error instanceof ApiError
              ? errorMessage(deleteClosure.error)
              : 'Chưa xóa được lịch đóng cửa.'
            : undefined
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={deleteClosure.isPending}
              onClick={() => setDeleteTarget(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="danger"
              busy={deleteClosure.isPending}
              onClick={() => void handleConfirmDelete()}
            >
              Xóa lịch đóng
            </Button>
          </>
        }
      >
        {deleteTarget && (
          <p className="muted" style={{ fontSize: '0.88rem' }}>
            Lý do đã ghi nhận: <strong>{deleteTarget.reason}</strong>. Sau khi xóa, các khung giờ
            trong khoảng này sẽ mở lại theo giờ hoạt động bình thường.
          </p>
        )}
      </Modal>
    </Card>
  )
}
