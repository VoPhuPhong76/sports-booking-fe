import { useMemo } from 'react'
import { Link } from 'react-router'
import { CalendarCheck2, RefreshCw, SlidersHorizontal } from 'lucide-react'
import { useCourtAvailability } from '@/features/courts/queries'
import { bookingDate, scheduleDate } from '@/features/courts/schedule'
import type { CourtAvailabilitySlot } from '@/features/courts/types'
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
  LoadingState,
  Select,
  SkeletonGroup,
} from '@/shared/components'
import { useFilterParams } from '@/shared/hooks/use-filter-params'
import { useInitialLoading } from '@/shared/hooks/use-initial-loading'
import { useNow } from '@/shared/hooks/use-now'
import { formatMoney } from '@/shared/utils/format'
import { CourtClosuresPanel } from '../components/court-closures-panel'
import { PublishCourtButton } from '../components/publish-court-button'
import { useCourtClosures, useOwnedCourts } from '../queries'

function slotState(slot: CourtAvailabilitySlot): {
  key: 'available' | 'booked' | 'pending' | 'held' | 'closed' | 'past' | 'unconfigured'
  label: string
  badge: 'success' | 'primary' | 'warning' | 'neutral'
} {
  if (slot.available) {
    return { key: 'available', label: 'Còn trống', badge: 'success' }
  }
  switch (slot.unavailableReason) {
    case 'BOOKED':
      return { key: 'booked', label: 'Đã đặt', badge: 'primary' }
    case 'PENDING_PAYMENT':
      return { key: 'pending', label: 'Chờ thanh toán', badge: 'warning' }
    case 'HELD':
      return { key: 'held', label: 'Đang giữ chỗ', badge: 'warning' }
    case 'CLOSED':
      return { key: 'closed', label: 'Đã đóng', badge: 'neutral' }
    case 'PRICE_NOT_CONFIGURED':
      return { key: 'unconfigured', label: 'Chưa cấu hình giá', badge: 'neutral' }
    case 'PAST':
    default:
      return { key: 'past', label: 'Đã qua giờ', badge: 'neutral' }
  }
}

export function Component() {
  const now = useNow(30_000)
  const today = bookingDate(now)
  const [params, setParams] = useFilterParams()
  const courts = useOwnedCourts(0)
  const courtList = courts.data?.items ?? []

  const requestedCourtId = params.get('courtId') ?? ''
  const selectedCourt =
    courtList.find((item) => item.id === requestedCourtId) ?? courtList[0] ?? null
  const date = scheduleDate(params.get('date'), today)

  const availability = useCourtAvailability(
    selectedCourt?.status === 'ACTIVE' ? selectedCourt.id : '',
    date,
  )
  const closures = useCourtClosures(selectedCourt?.id ?? '', date)
  const initialLoading = useInitialLoading(
    courts.isPending ||
      Boolean(
        selectedCourt &&
        (closures.isPending || (selectedCourt.status === 'ACTIVE' && availability.isPending)),
      ),
  )

  const summary = useMemo(() => {
    const slots = availability.data?.slots ?? []
    return {
      total: slots.length,
      available: slots.filter((s) => s.available).length,
      booked: slots.filter((s) => s.unavailableReason === 'BOOKED').length,
      pending: slots.filter(
        (s) => s.unavailableReason === 'HELD' || s.unavailableReason === 'PENDING_PAYMENT',
      ).length,
      unavailable: slots.filter((s) =>
        ['CLOSED', 'PRICE_NOT_CONFIGURED', 'PAST'].includes(s.unavailableReason ?? ''),
      ).length,
    }
  }, [availability.data])

  function updateQuery(nextCourtId: string, nextDate: string) {
    const next: Record<string, string> = {}
    if (nextCourtId) next.courtId = nextCourtId
    if (nextDate) next.date = nextDate
    setParams(next)
  }

  if (initialLoading) return <LoadingState fullPage label="Đang tải lịch sân…" />

  return (
    <section className="provider-stack" aria-label="Lịch sân và khung giờ">
      <div className="provider-header">
        <div className="page-heading">
          <p className="eyebrow">LỊCH VẬN HÀNH</p>
          <h1>Lịch sân & Khung giờ theo ngày</h1>
          <p className="muted">
            Theo dõi trạng thái lấp đầy khung giờ, quản lý đóng cửa tạm thời và cấu hình giờ mở cửa
            / bảng giá theo từng sân.
          </p>
        </div>
        {selectedCourt && (
          <div className="provider-header-actions">
            <Link
              className="button button-primary"
              to={`/provider/courts/${selectedCourt.id}/schedule`}
            >
              <SlidersHorizontal size={16} aria-hidden="true" /> Cấu hình giờ & bảng giá
            </Link>
            <Link
              className="button button-secondary"
              to={`/provider/bookings?courtId=${selectedCourt.id}&date=${date}`}
            >
              <CalendarCheck2 size={16} aria-hidden="true" /> Xem booking ngày này
            </Link>
          </div>
        )}
      </div>

      {courts.isPending && <SkeletonGroup label="Đang tải danh sách sân…" />}
      {courts.isError && <ErrorState error={courts.error} onRetry={() => void courts.refetch()} />}
      {courts.isSuccess && courtList.length === 0 && (
        <EmptyState
          title="Chưa có sân để xem lịch"
          description="Hãy tạo sân trước để theo dõi lịch khung giờ theo ngày."
        />
      )}

      {courtList.length > 0 && (
        <>
          <Card>
            <CardContent>
              <div className="provider-schedule-controls">
                <Select
                  label="Chọn sân"
                  value={selectedCourt?.id ?? ''}
                  onValueChange={(nextId) => updateQuery(nextId, date)}
                  options={courtList.map((court) => ({
                    value: court.id,
                    label: `${court.name} (${court.sportName})`,
                  }))}
                />
                <DatePicker
                  label="Ngày xem lịch"
                  value={date}
                  clearable={false}
                  onValueChange={(nextDate) => {
                    if (selectedCourt && nextDate) updateQuery(selectedCourt.id, nextDate)
                  }}
                />
                <Button
                  variant="secondary"
                  busy={availability.isFetching}
                  disabled={!selectedCourt || selectedCourt.status !== 'ACTIVE'}
                  onClick={() => void availability.refetch()}
                >
                  <RefreshCw size={16} aria-hidden="true" /> Cập nhật
                </Button>
              </div>
            </CardContent>
          </Card>

          {selectedCourt && (
            <>
              <Card>
                <CardHeader>
                  <div className="provider-section-head">
                    <div>
                      <CardTitle>
                        {selectedCourt.name} · {date}
                      </CardTitle>
                      <CardDescription>
                        {selectedCourt.status === 'ACTIVE'
                          ? 'Tự động làm mới mỗi 30 giây. Khung giờ hiển thị theo giờ Việt Nam (GMT+7).'
                          : 'Sân chưa được công bố nên chưa mở lịch đặt công khai cho người chơi.'}
                      </CardDescription>
                    </div>
                    {availability.data && selectedCourt.status === 'ACTIVE' && (
                      <div className="provider-slot-legend">
                        <Badge variant="success" size="sm">
                          Trống: {summary.available}
                        </Badge>
                        <Badge variant="primary" size="sm">
                          Đã đặt: {summary.booked}
                        </Badge>
                        <Badge variant="warning" size="sm">
                          Giữ chỗ / Chờ TT: {summary.pending}
                        </Badge>
                        <Badge variant="neutral" size="sm">
                          Khác: {summary.unavailable}
                        </Badge>
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  {selectedCourt.status !== 'ACTIVE' ? (
                    <div className="provider-stack">
                      <EmptyState
                        title={
                          selectedCourt.status === 'DRAFT'
                            ? 'Sân đang ở trạng thái bản nháp'
                            : 'Sân đang ngừng hoạt động'
                        }
                        description="Bạn vẫn có thể cấu hình giờ mở cửa, bảng giá và lịch đóng cửa tạm thời trước khi công bố sân."
                      />
                      <div className="provider-list-actions" style={{ justifyContent: 'center' }}>
                        <Link
                          className="button button-secondary"
                          to={`/provider/courts/${selectedCourt.id}/schedule`}
                        >
                          <SlidersHorizontal size={16} aria-hidden="true" /> Thiết lập giờ & bảng
                          giá
                        </Link>
                        <PublishCourtButton court={selectedCourt} />
                      </div>
                    </div>
                  ) : availability.isPending ? (
                    <SkeletonGroup label="Đang tải khung giờ…" />
                  ) : availability.isError ? (
                    <ErrorState
                      error={availability.error}
                      onRetry={() => void availability.refetch()}
                    />
                  ) : availability.data.slots.length === 0 ? (
                    <EmptyState
                      title="Chưa có khung giờ cho ngày này"
                      description="Sân này chưa cấu hình lịch hoạt động hoặc đang đóng cửa vào ngày đã chọn."
                    />
                  ) : (
                    <div className="provider-slot-grid">
                      {availability.data.slots.map((slot) => {
                        const state = slotState(slot)
                        return (
                          <article
                            key={`${slot.startTime}-${slot.endTime}`}
                            className="provider-slot-tile"
                            data-state={state.key}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                              }}
                            >
                              <span className="provider-slot-time">
                                {slot.startTime.slice(0, 5)} – {slot.endTime.slice(0, 5)}
                              </span>
                              <Badge variant={state.badge} size="sm">
                                {state.label}
                              </Badge>
                            </div>
                            <span className="provider-slot-price">
                              {slot.totalPrice !== null
                                ? formatMoney(slot.totalPrice)
                                : 'Chưa cấu hình giá'}
                            </span>
                          </article>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              <CourtClosuresPanel
                courtId={selectedCourt.id}
                date={date}
                title={`Đóng cửa tạm thời ngày ${date}`}
                description={`Tạo hoặc gỡ các khung giờ tạm ngưng nhận khách cho ${selectedCourt.name} trong ngày ${date}.`}
              />
            </>
          )}
        </>
      )}
    </section>
  )
}
