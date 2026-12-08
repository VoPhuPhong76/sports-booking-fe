import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, CalendarOff, Clock3, Coins, ExternalLink } from 'lucide-react'
import { bookingDate, scheduleDate } from '@/features/courts/schedule'
import { session } from '@/shared/auth/session'
import { useAuth } from '@/shared/auth/use-auth'
import {
  Badge,
  ErrorState,
  LoadingState,
  SkeletonGroup,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from '@/shared/components'
import { useInitialLoading } from '@/shared/hooks/use-initial-loading'
import { useNow } from '@/shared/hooks/use-now'
import { CourtClosuresPanel } from '../components/court-closures-panel'
import { CourtWorkspaceTabs } from '../components/court-workspace-tabs'
import { OperatingHoursEditor } from '../components/operating-hours-editor'
import { PriceRulesEditor } from '../components/price-rules-editor'
import { PublishCourtButton } from '../components/publish-court-button'
import { courtStatusBadgeMap } from '../court-form'
import {
  useCourtClosures,
  useCourtOperatingHours,
  useCourtPriceRules,
  useOwnedCourt,
} from '../queries'

type ScheduleConfigTab = 'hours' | 'prices' | 'closures'

function readTab(raw: string | null): ScheduleConfigTab {
  if (raw === 'prices' || raw === 'closures') return raw
  return 'hours'
}

export function Component() {
  const { id = '' } = useParams()
  const auth = useAuth()
  return (
    <CourtScheduleConfig
      key={session.getSessionId() + ':' + auth.user?.id + ':' + id}
      courtId={id}
    />
  )
}

function CourtScheduleConfig({ courtId }: { courtId: string }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const now = useNow(60_000)
  const today = bookingDate(now)
  const [closureDate, setClosureDate] = useState(() =>
    scheduleDate(searchParams.get('date'), today),
  )

  const activeTab = readTab(searchParams.get('tab'))
  const courtQuery = useOwnedCourt(courtId)
  const hoursQuery = useCourtOperatingHours(courtId)
  const priceRulesQuery = useCourtPriceRules(courtId)
  const closuresQuery = useCourtClosures(activeTab === 'closures' ? courtId : '', closureDate)
  const activeQuery =
    activeTab === 'prices' ? priceRulesQuery : activeTab === 'closures' ? closuresQuery : hoursQuery
  const initialLoading = useInitialLoading(
    courtQuery.isPending || Boolean(courtQuery.data && activeQuery.isPending),
  )

  function handleTabChange(nextTab: string) {
    const normalized = readTab(nextTab)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (normalized === 'hours') next.delete('tab')
      else next.set('tab', normalized)
      return next
    })
  }

  if (initialLoading) return <LoadingState fullPage label="Đang tải cấu hình lịch sân…" />

  return (
    <section className="provider-stack" aria-label="Cấu hình giờ mở cửa, giá và đóng cửa sân">
      <div>
        <Link to="/provider/courts" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" /> Quay lại danh sách sân
        </Link>
      </div>

      {courtQuery.isPending && <SkeletonGroup label="Đang tải thông tin sân…" />}
      {courtQuery.isError && (
        <ErrorState
          title="Chưa tải được thông tin sân"
          error={courtQuery.error}
          onRetry={() => void courtQuery.refetch()}
        />
      )}

      {courtQuery.data && (
        <>
          <div className="provider-header">
            <div className="page-heading">
              <p className="eyebrow">CẤU HÌNH LỊCH & GIÁ</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h1>{courtQuery.data.name}</h1>
                <Badge variant={courtStatusBadgeMap[courtQuery.data.status].variant} size="sm" dot>
                  {courtStatusBadgeMap[courtQuery.data.status].label}
                </Badge>
              </div>
              <p className="muted">
                Thiết lập giờ mở cửa hàng tuần, đơn giá theo khung giờ và các ngày đóng cửa tạm
                thời.
              </p>
            </div>
            <div className="provider-header-actions">
              <PublishCourtButton court={courtQuery.data} />
              <Link
                className="button button-secondary"
                to={`/provider/schedule?courtId=${courtQuery.data.id}`}
              >
                <Clock3 size={16} aria-hidden="true" /> Xem lịch theo ngày
              </Link>
              {courtQuery.data.status === 'ACTIVE' && (
                <Link className="button button-outline" to={`/courts/${courtQuery.data.id}`}>
                  <ExternalLink size={16} aria-hidden="true" /> Xem trang công khai
                </Link>
              )}
            </div>
          </div>

          <CourtWorkspaceTabs
            courtId={courtQuery.data.id}
            imageCount={courtQuery.data.images.length}
          />

          <Tabs value={activeTab} onValueChange={handleTabChange} variant="primary">
            <TabList label="Danh mục cấu hình lịch và giá">
              <Tab value="hours" icon={<Clock3 size={15} aria-hidden="true" />}>
                Giờ mở cửa ({hoursQuery.data ? `${hoursQuery.data.length}/7` : '…'})
              </Tab>
              <Tab value="prices" icon={<Coins size={15} aria-hidden="true" />}>
                Bảng giá ({priceRulesQuery.data ? priceRulesQuery.data.length : '…'})
              </Tab>
              <Tab value="closures" icon={<CalendarOff size={15} aria-hidden="true" />}>
                Đóng cửa tạm thời
              </Tab>
            </TabList>

            <TabPanel value="hours">
              {hoursQuery.isPending ? (
                <SkeletonGroup label="Đang tải giờ mở cửa…" />
              ) : hoursQuery.isError ? (
                <ErrorState
                  title="Chưa tải được giờ mở cửa"
                  error={hoursQuery.error}
                  onRetry={() => void hoursQuery.refetch()}
                />
              ) : (
                <OperatingHoursEditor courtId={courtId} initialHours={hoursQuery.data} />
              )}
            </TabPanel>

            <TabPanel value="prices">
              {priceRulesQuery.isPending ? (
                <SkeletonGroup label="Đang tải bảng giá…" />
              ) : priceRulesQuery.isError ? (
                <ErrorState
                  title="Chưa tải được bảng giá"
                  error={priceRulesQuery.error}
                  onRetry={() => void priceRulesQuery.refetch()}
                />
              ) : (
                <PriceRulesEditor
                  courtId={courtId}
                  initialRules={priceRulesQuery.data}
                  operatingHours={hoursQuery.data ?? []}
                />
              )}
            </TabPanel>

            <TabPanel value="closures">
              <CourtClosuresPanel
                courtId={courtId}
                date={closureDate}
                onDateChange={setClosureDate}
              />
            </TabPanel>
          </Tabs>
        </>
      )}
    </section>
  )
}
