import { useMemo, useRef, useState, type FormEvent } from 'react'
import { AlertCircle, Copy, Plus, RotateCcw, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
  Select,
  toast,
} from '@/shared/components'
import { formatMoney } from '@/shared/utils/format'
import { DAYS_OF_WEEK, type CourtOperatingHours, type CourtPriceRule, type DayOfWeek } from '../api'
import {
  COURT_LIMITS,
  DAY_OF_WEEK_LABELS,
  DAY_OF_WEEK_OPTIONS,
  isValidWholeMinuteTime,
  timeToMinutes,
  toTimeInput,
} from '../court-form'
import { useUpdateCourtPriceRules } from '../queries'

type PriceRuleRow = {
  key: string
  dayOfWeek: DayOfWeek
  startTime: string
  endTime: string
  pricePerHour: string
}

function dayIndex(day: DayOfWeek): number {
  return DAYS_OF_WEEK.indexOf(day)
}

function isValidPriceText(raw: string): boolean {
  const trimmed = raw.trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return false
  const value = Number(trimmed)
  return Number.isFinite(value) && value > 0 && value < 10_000_000_000
}

export function PriceRulesEditor({
  courtId,
  initialRules,
  operatingHours = [],
}: {
  courtId: string
  initialRules: CourtPriceRule[]
  operatingHours?: CourtOperatingHours[]
}) {
  const update = useUpdateCourtPriceRules(courtId)
  const nextKeyRef = useRef(1)
  const [draft, setDraft] = useState<PriceRuleRow[] | null>(null)
  const [validationError, setValidationError] = useState('')

  const initialRows = useMemo<PriceRuleRow[]>(
    () =>
      initialRules.map((rule, index) => ({
        key: `init-${index}-${rule.dayOfWeek}-${rule.startTime}`,
        dayOfWeek: rule.dayOfWeek,
        startTime: toTimeInput(rule.startTime),
        endTime: toTimeInput(rule.endTime),
        pricePerHour: String(rule.pricePerHour),
      })),
    [initialRules],
  )

  const rows = draft ?? initialRows
  const isDirty = draft !== null

  const uncoveredDays = useMemo(() => {
    if (operatingHours.length === 0) return []
    const rulesByDay = new Map<DayOfWeek, { start: number; end: number }[]>()
    for (const row of rows) {
      if (!isValidWholeMinuteTime(row.startTime) || !isValidWholeMinuteTime(row.endTime)) continue
      const start = timeToMinutes(row.startTime)
      const end = timeToMinutes(row.endTime)
      if (start >= end) continue
      const list = rulesByDay.get(row.dayOfWeek) ?? []
      list.push({ start, end })
      rulesByDay.set(row.dayOfWeek, list)
    }
    return operatingHours
      .filter((day) => {
        const intervals = (rulesByDay.get(day.dayOfWeek) ?? []).sort((a, b) => a.start - b.start)
        let cursor = timeToMinutes(day.openingTime)
        const closing = timeToMinutes(day.closingTime)
        for (const interval of intervals) {
          if (interval.end <= cursor) continue
          if (interval.start > cursor) return true
          cursor = Math.max(cursor, interval.end)
          if (cursor >= closing) return false
        }
        return cursor < closing
      })
      .map((day) => DAY_OF_WEEK_LABELS[day.dayOfWeek])
  }, [operatingHours, rows])

  function allocKey(): string {
    nextKeyRef.current += 1
    return `new-${nextKeyRef.current}`
  }

  function updateRow(key: string, patch: Partial<Omit<PriceRuleRow, 'key'>>) {
    setDraft((prev) => {
      const current = prev ?? initialRows
      return current.map((row) => (row.key === key ? { ...row, ...patch } : row))
    })
    if (validationError) setValidationError('')
  }

  function addRow() {
    if (rows.length >= COURT_LIMITS.maxPriceRules) {
      setValidationError(`Mỗi sân có tối đa ${COURT_LIMITS.maxPriceRules} quy tắc giá.`)
      return
    }
    const last = rows[rows.length - 1]
    const defaultDay: DayOfWeek = last?.dayOfWeek ?? 'MONDAY'
    const nextStart = last && last.endTime < '22:00' ? last.endTime : '06:00'
    const nextEnd = nextStart < '22:00' ? '22:00' : '23:00'
    const openHour = operatingHours.find((item) => item.dayOfWeek === defaultDay)
    setDraft((prev) => [
      ...(prev ?? initialRows),
      {
        key: allocKey(),
        dayOfWeek: defaultDay,
        startTime: openHour && !last ? toTimeInput(openHour.openingTime) : nextStart,
        endTime: openHour && !last ? toTimeInput(openHour.closingTime) : nextEnd,
        pricePerHour: last?.pricePerHour || '100000',
      },
    ])
    setValidationError('')
  }

  function removeRow(key: string) {
    setDraft((prev) => (prev ?? initialRows).filter((row) => row.key !== key))
    setValidationError('')
  }

  function copyMondayToWeek() {
    const sourceDay: DayOfWeek = rows.some((row) => row.dayOfWeek === 'MONDAY')
      ? 'MONDAY'
      : (rows[0]?.dayOfWeek ?? 'MONDAY')
    const templateRows = rows.filter((row) => row.dayOfWeek === sourceDay)
    if (templateRows.length === 0) {
      setValidationError('Hãy thêm ít nhất 1 khung giá trước khi sao chép cho cả tuần.')
      return
    }
    const total = templateRows.length * DAYS_OF_WEEK.length
    if (total > COURT_LIMITS.maxPriceRules) {
      setValidationError(
        `Sao chép sẽ tạo ${total} quy tắc, vượt giới hạn tối đa ${COURT_LIMITS.maxPriceRules}.`,
      )
      return
    }
    const next: PriceRuleRow[] = []
    for (const day of DAYS_OF_WEEK) {
      for (const template of templateRows) {
        next.push({
          key: allocKey(),
          dayOfWeek: day,
          startTime: template.startTime,
          endTime: template.endTime,
          pricePerHour: template.pricePerHour,
        })
      }
    }
    setDraft(next)
    setValidationError('')
  }

  function handleReset() {
    setDraft(null)
    setValidationError('')
    update.reset()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (update.isPending) return

    if (rows.length > COURT_LIMITS.maxPriceRules) {
      setValidationError(`Mỗi sân có tối đa ${COURT_LIMITS.maxPriceRules} quy tắc giá.`)
      return
    }

    const parsed: CourtPriceRule[] = []
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i]
      const label = DAY_OF_WEEK_LABELS[row.dayOfWeek]
      if (!isValidWholeMinuteTime(row.startTime) || !isValidWholeMinuteTime(row.endTime)) {
        setValidationError(
          `${label} (dòng ${i + 1}): Giờ bắt đầu và kết thúc phải đúng định dạng HH:mm.`,
        )
        return
      }
      if (timeToMinutes(row.startTime) >= timeToMinutes(row.endTime)) {
        setValidationError(`${label} (dòng ${i + 1}): Giờ bắt đầu phải trước giờ kết thúc.`)
        return
      }
      if (!isValidPriceText(row.pricePerHour)) {
        setValidationError(`${label} (dòng ${i + 1}): Đơn giá/giờ phải lớn hơn 0 (tối đa 2 số lẻ).`)
        return
      }
      parsed.push({
        dayOfWeek: row.dayOfWeek,
        startTime: row.startTime,
        endTime: row.endTime,
        pricePerHour: Number(row.pricePerHour.trim()),
      })
    }

    const sorted = [...parsed].sort(
      (a, b) =>
        dayIndex(a.dayOfWeek) - dayIndex(b.dayOfWeek) ||
        timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
    )

    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1]
      const curr = sorted[i]
      if (
        prev.dayOfWeek === curr.dayOfWeek &&
        timeToMinutes(curr.startTime) < timeToMinutes(prev.endTime)
      ) {
        setValidationError(
          `${DAY_OF_WEEK_LABELS[curr.dayOfWeek]}: Khung ${curr.startTime}–${curr.endTime} bị chồng lấn với khung ${prev.startTime}–${prev.endTime}.`,
        )
        return
      }
    }

    setValidationError('')
    try {
      await update.mutateAsync({ rules: sorted })
      setDraft(null)
      toast.success('Đã lưu bảng giá theo khung giờ')
    } catch {
      // ErrorState displays API error.
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="provider-section-head">
          <div>
            <CardTitle>Bảng giá theo khung giờ</CardTitle>
            <CardDescription>
              Cấu hình đơn giá theo giờ (VND/giờ) cho từng ngày và khoảng thời gian. Các khung trong
              cùng một ngày không được chồng lấn nhau.
            </CardDescription>
          </div>
          <div className="provider-list-actions">
            {rows.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={update.isPending}
                onClick={copyMondayToWeek}
              >
                <Copy size={14} aria-hidden="true" /> Sao chép cho cả tuần
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={update.isPending || rows.length >= COURT_LIMITS.maxPriceRules}
              onClick={addRow}
            >
              <Plus size={14} aria-hidden="true" /> Thêm khung giá
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <form className="provider-stack" noValidate onSubmit={(event) => void handleSubmit(event)}>
          {uncoveredDays.length > 0 && (
            <div className="provider-notice-banner" role="status">
              <AlertCircle size={16} aria-hidden="true" />
              <span>
                Lưu ý: Khung giờ mở cửa của <strong>{uncoveredDays.join(', ')}</strong> chưa được
                phủ giá đầy đủ — các slot thiếu giá sẽ hiển thị là &ldquo;Chưa cấu hình giá&rdquo;
                và không thể đặt.
              </span>
            </div>
          )}

          {rows.length === 0 ? (
            <div className="provider-empty-inline">
              <p className="muted">
                Chưa có quy tắc giá nào. Bấm <strong>Thêm khung giá</strong> để cấu hình giá thuê
                sân theo giờ.
              </p>
            </div>
          ) : (
            <div className="provider-price-list">
              {rows.map((row, index) => {
                const numericPrice = isValidPriceText(row.pricePerHour)
                  ? Number(row.pricePerHour.trim())
                  : null
                return (
                  <div key={row.key} className="provider-price-row">
                    <Select
                      label={`Ngày (${index + 1})`}
                      size="sm"
                      value={row.dayOfWeek}
                      disabled={update.isPending}
                      onValueChange={(nextDay) =>
                        updateRow(row.key, { dayOfWeek: nextDay as DayOfWeek })
                      }
                      options={DAY_OF_WEEK_OPTIONS}
                    />
                    <Input
                      label={`Từ giờ (${index + 1})`}
                      type="time"
                      step={60}
                      size="sm"
                      value={row.startTime}
                      disabled={update.isPending}
                      onChange={(event) => updateRow(row.key, { startTime: event.target.value })}
                    />
                    <Input
                      label={`Đến giờ (${index + 1})`}
                      type="time"
                      step={60}
                      size="sm"
                      value={row.endTime}
                      disabled={update.isPending}
                      onChange={(event) => updateRow(row.key, { endTime: event.target.value })}
                    />
                    <Input
                      label={`Giá / giờ (VND) (${index + 1})`}
                      type="number"
                      min={1}
                      step="any"
                      size="sm"
                      hint={
                        numericPrice !== null ? `${formatMoney(numericPrice)} / giờ` : undefined
                      }
                      value={row.pricePerHour}
                      disabled={update.isPending}
                      onChange={(event) => updateRow(row.key, { pricePerHour: event.target.value })}
                    />
                    <div className="provider-price-remove">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={update.isPending}
                        aria-label={`Xóa khung giá ${index + 1}`}
                        onClick={() => removeRow(row.key)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {validationError && (
            <p className="ds-error-text" role="alert">
              {validationError}
            </p>
          )}
          {update.isError && <ErrorState title="Chưa lưu được bảng giá" error={update.error} />}

          <div className="provider-form-footer">
            <div className="provider-list-actions">
              <Button type="submit" busy={update.isPending}>
                Lưu bảng giá
              </Button>
              {isDirty && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={update.isPending}
                  onClick={handleReset}
                >
                  <RotateCcw size={15} aria-hidden="true" /> Khôi phục
                </Button>
              )}
            </div>
            <Badge variant="outline" size="sm">
              {rows.length}/{COURT_LIMITS.maxPriceRules} quy tắc
            </Badge>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
