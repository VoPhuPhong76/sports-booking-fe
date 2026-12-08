import { useState, type FormEvent } from 'react'
import { Copy, RotateCcw } from 'lucide-react'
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
  Switch,
  toast,
} from '@/shared/components'
import { DAYS_OF_WEEK, type CourtOperatingHours, type DayOfWeek } from '../api'
import {
  COURT_LIMITS,
  DAY_OF_WEEK_LABELS,
  isValidWholeMinuteTime,
  timeToMinutes,
  toTimeInput,
} from '../court-form'
import { useUpdateCourtOperatingHours } from '../queries'

type DayRow = {
  dayOfWeek: DayOfWeek
  enabled: boolean
  openingTime: string
  closingTime: string
  slotDurationMinutes: string
}

function buildWeekRows(hours: CourtOperatingHours[]): DayRow[] {
  const map = new Map(hours.map((item) => [item.dayOfWeek, item]))
  return DAYS_OF_WEEK.map((dayOfWeek) => {
    const existing = map.get(dayOfWeek)
    return existing
      ? {
          dayOfWeek,
          enabled: true,
          openingTime: toTimeInput(existing.openingTime),
          closingTime: toTimeInput(existing.closingTime),
          slotDurationMinutes: String(existing.slotDurationMinutes),
        }
      : {
          dayOfWeek,
          enabled: false,
          openingTime: '06:00',
          closingTime: '22:00',
          slotDurationMinutes: '60',
        }
  })
}

function calculateSlotCount(row: DayRow): number | null {
  if (!isValidWholeMinuteTime(row.openingTime) || !isValidWholeMinuteTime(row.closingTime)) {
    return null
  }
  const openMin = timeToMinutes(row.openingTime)
  const closeMin = timeToMinutes(row.closingTime)
  const duration = Number(row.slotDurationMinutes)
  if (
    !Number.isInteger(duration) ||
    duration < COURT_LIMITS.minSlotMinutes ||
    duration > COURT_LIMITS.maxSlotMinutes
  ) {
    return null
  }
  if (closeMin <= openMin) return 0
  return Math.floor((closeMin - openMin) / duration)
}

export function OperatingHoursEditor({
  courtId,
  initialHours,
}: {
  courtId: string
  initialHours: CourtOperatingHours[]
}) {
  const update = useUpdateCourtOperatingHours(courtId)
  const [draft, setDraft] = useState<DayRow[] | null>(null)
  const [validationError, setValidationError] = useState('')

  const rows = draft ?? buildWeekRows(initialHours)
  const isDirty = draft !== null

  function updateRow(dayOfWeek: DayOfWeek, patch: Partial<Omit<DayRow, 'dayOfWeek'>>) {
    setDraft((prev) => {
      const current = prev ?? buildWeekRows(initialHours)
      return current.map((row) => (row.dayOfWeek === dayOfWeek ? { ...row, ...patch } : row))
    })
    if (validationError) setValidationError('')
  }

  function applyTemplateToAllWeek() {
    const template = rows.find((row) => row.dayOfWeek === 'MONDAY' && row.enabled) ??
      rows.find((row) => row.enabled) ?? {
        openingTime: '06:00',
        closingTime: '22:00',
        slotDurationMinutes: '60',
      }
    setDraft(
      rows.map((row) => ({
        ...row,
        enabled: true,
        openingTime: template.openingTime,
        closingTime: template.closingTime,
        slotDurationMinutes: template.slotDurationMinutes,
      })),
    )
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

    const days: CourtOperatingHours[] = []
    for (const row of rows) {
      if (!row.enabled) continue
      const label = DAY_OF_WEEK_LABELS[row.dayOfWeek]
      if (!isValidWholeMinuteTime(row.openingTime) || !isValidWholeMinuteTime(row.closingTime)) {
        setValidationError(
          `${label}: Giờ mở cửa và đóng cửa phải đúng định dạng HH:mm (phút tròn).`,
        )
        return
      }
      const openMin = timeToMinutes(row.openingTime)
      const closeMin = timeToMinutes(row.closingTime)
      const duration = Number(row.slotDurationMinutes)
      if (
        !Number.isInteger(duration) ||
        duration < COURT_LIMITS.minSlotMinutes ||
        duration > COURT_LIMITS.maxSlotMinutes
      ) {
        setValidationError(
          `${label}: Thời lượng mỗi khung phải là số nguyên từ ${COURT_LIMITS.minSlotMinutes} đến ${COURT_LIMITS.maxSlotMinutes} phút.`,
        )
        return
      }
      if (openMin >= closeMin || closeMin - openMin < duration) {
        setValidationError(
          `${label}: Giờ mở cửa phải trước giờ đóng cửa và đủ cho ít nhất 1 khung (${duration} phút).`,
        )
        return
      }
      days.push({
        dayOfWeek: row.dayOfWeek,
        openingTime: row.openingTime,
        closingTime: row.closingTime,
        slotDurationMinutes: duration,
      })
    }

    setValidationError('')
    try {
      await update.mutateAsync({ days })
      setDraft(null)
      toast.success('Đã lưu giờ mở cửa hàng tuần')
    } catch {
      // ErrorState displays API error.
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="provider-section-head">
          <div>
            <CardTitle>Giờ mở cửa hàng tuần</CardTitle>
            <CardDescription>
              Thiết lập khung giờ hoạt động và thời lượng mỗi lượt đặt (15–240 phút) cho từng ngày
              trong tuần.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={update.isPending}
            onClick={applyTemplateToAllWeek}
          >
            <Copy size={14} aria-hidden="true" /> Áp dụng cả tuần
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <form className="provider-stack" noValidate onSubmit={(event) => void handleSubmit(event)}>
          <div className="provider-hours-list">
            {rows.map((row) => {
              const label = DAY_OF_WEEK_LABELS[row.dayOfWeek]
              const slotCount = row.enabled ? calculateSlotCount(row) : null
              return (
                <div
                  key={row.dayOfWeek}
                  className="provider-hours-row"
                  data-disabled={!row.enabled ? 'true' : undefined}
                >
                  <div className="provider-hours-day">
                    <Switch
                      checked={row.enabled}
                      disabled={update.isPending}
                      label={label}
                      description={row.enabled ? 'Đang mở cửa' : 'Nghỉ'}
                      onCheckedChange={(checked) => updateRow(row.dayOfWeek, { enabled: checked })}
                    />
                  </div>

                  {row.enabled ? (
                    <div className="provider-hours-fields">
                      <Input
                        label={`Giờ mở (${label})`}
                        type="time"
                        step={60}
                        size="sm"
                        value={row.openingTime}
                        disabled={update.isPending}
                        onChange={(event) =>
                          updateRow(row.dayOfWeek, { openingTime: event.target.value })
                        }
                      />
                      <Input
                        label={`Giờ đóng (${label})`}
                        type="time"
                        step={60}
                        size="sm"
                        value={row.closingTime}
                        disabled={update.isPending}
                        onChange={(event) =>
                          updateRow(row.dayOfWeek, { closingTime: event.target.value })
                        }
                      />
                      <Input
                        label={`Thời lượng/khung (${label})`}
                        type="number"
                        min={COURT_LIMITS.minSlotMinutes}
                        max={COURT_LIMITS.maxSlotMinutes}
                        step={5}
                        size="sm"
                        value={row.slotDurationMinutes}
                        disabled={update.isPending}
                        onChange={(event) =>
                          updateRow(row.dayOfWeek, { slotDurationMinutes: event.target.value })
                        }
                      />
                      <div className="provider-hours-meta">
                        {slotCount !== null && slotCount > 0 ? (
                          <Badge variant="outline" size="sm">
                            {slotCount} khung/ngày
                          </Badge>
                        ) : (
                          <Badge variant="warning" size="sm">
                            Chưa hợp lệ
                          </Badge>
                        )}
                      </div>
                    </div>
                  ) : (
                    <span className="muted" style={{ fontSize: '0.84rem' }}>
                      Không nhận đặt sân vào {label}
                    </span>
                  )}
                </div>
              )
            })}
          </div>

          {validationError && (
            <p className="ds-error-text" role="alert">
              {validationError}
            </p>
          )}
          {update.isError && <ErrorState title="Chưa lưu được giờ mở cửa" error={update.error} />}

          <div className="provider-form-footer">
            <div className="provider-list-actions">
              <Button type="submit" busy={update.isPending}>
                Lưu giờ mở cửa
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
            <span className="muted" style={{ fontSize: '0.8rem' }}>
              {rows.filter((r) => r.enabled).length}/7 ngày mở cửa
            </span>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
