import { type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useFilterDraft, useFilterParams } from '@/shared/hooks/use-filter-params'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { ArrowRight, CalendarDays, RefreshCw, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/shared/components/button'
import { EmptyState, ErrorState } from '@/shared/components/page-state'
import { ResultsRegion } from '@/shared/components/results-region'
import { formatMoney, readPage } from '@/shared/utils/format'
import { useBookings, useMyBookings } from '../queries'
import { useAuth } from '@/shared/auth/use-auth'
import { ManagementNav } from '@/shared/components/management-nav'
import { filterProblem, formFilters, readUuid } from '@/shared/utils/record-filters'
import {
  bookingStatusLabels,
  formatBookingTime,
  readBookingDate,
  readBookingStatus,
} from '../presentation'
import { BookingStatusBadge } from '../components/booking-status'
import { useWorkspace } from '@/shared/hooks/use-workspace'

export function Component() {
  return <BookingListPage />
}

export function BookingListPage({ managed = false }: { managed?: boolean }) {
  const workspace = useWorkspace()
  const { user } = useAuth()
  const location = useLocation()
  const [params, setParams] = useFilterParams()
  const status = readBookingStatus(params.get('status'))
  const date = readBookingDate(params.get('date'))
  const page = readPage(params.get('page'))
  const customerId = managed ? readUuid(params.get('customerId')) : undefined
  const courtId = managed ? readUuid(params.get('courtId')) : undefined
  const problem = filterProblem(params, {
    status: readBookingStatus,
    date: readBookingDate,
    ...(managed ? { customerId: readUuid, courtId: readUuid } : {}),
  })
  const mine = useMyBookings({ status, date, page, size: 20 }, !managed && !problem)
  const management = useBookings(
    { status, date, customerId, courtId, page, size: 20 },
    managed && !problem,
  )
  const bookings = managed ? management : mine
  usePageLoading(bookings.isLoading)
  const draft = useFilterDraft({
    status: status || '',
    date: date || '',
    customerId: managed ? params.get('customerId') || '' : '',
    courtId: managed ? params.get('courtId') || '' : '',
  })

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setParams(formFilters(event.currentTarget))
  }

  function changePage(nextPage: number) {
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      if (nextPage > 0) next.set('page', String(nextPage))
      else next.delete('page')
      return next
    })
  }

  return (
    <div className="container page-container bookings-page">
      {managed && !workspace.admin && !workspace.provider && <ManagementNav />}
      <div className="booking-page-heading">
        <div className="page-heading">
          <p className="eyebrow">
            <CalendarDays size={16} aria-hidden="true" />{' '}
            {workspace.admin ? 'QUẢN LÝ ĐẶT SÂN' : 'LỊCH HẸN TRÊN SÂN'}
          </p>
          <h1>{managed ? 'Quản lý booking' : 'Lịch đặt của tôi'}</h1>
          <p className="muted">
            {managed
              ? user?.roles.includes('ADMIN')
                ? 'Theo dõi các lượt đặt sân trong hệ thống.'
                : 'Theo dõi các lượt đặt thuộc phạm vi sân của bạn.'
              : 'Theo dõi những buổi chơi sắp tới và các lần đặt sân của bạn.'}
          </p>
        </div>
        {managed ? (
          <Button
            variant="secondary"
            busy={bookings.isFetching}
            disabled={Boolean(problem)}
            onClick={() => void bookings.refetch()}
          >
            <RefreshCw size={16} aria-hidden="true" /> Cập nhật
          </Button>
        ) : (
          <Link className="button button-primary" to="/courts">
            Tìm sân để chơi <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
      </div>
      <form
        className={'booking-filters' + (managed ? ' record-filters' : '')}
        onSubmit={applyFilters}
      >
        <div className="form-field">
          <label htmlFor="booking-filter-status">Trạng thái</label>
          <select id="booking-filter-status" name="status" {...draft.field('status')}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(bookingStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {managed && (
          <>
            <div className="form-field">
              <label htmlFor="booking-filter-customer">ID khách hàng</label>
              <input
                id="booking-filter-customer"
                name="customerId"
                {...draft.field('customerId')}
                placeholder="UUID khách hàng"
              />
            </div>
            <div className="form-field">
              <label htmlFor="booking-filter-court">ID sân</label>
              <input
                id="booking-filter-court"
                name="courtId"
                {...draft.field('courtId')}
                placeholder="UUID sân"
              />
            </div>
          </>
        )}
        <div className="form-field">
          <label htmlFor="booking-filter-date">Ngày chơi</label>
          <input id="booking-filter-date" name="date" type="date" {...draft.field('date')} />
        </div>
        <Button type="submit" variant="secondary">
          <SlidersHorizontal size={16} aria-hidden="true" /> Áp dụng
        </Button>
        {(status || date || customerId || courtId || problem) && (
          <Button
            variant="ghost"
            onClick={() => {
              draft.clear()
              setParams({})
            }}
          >
            Xóa bộ lọc
          </Button>
        )}
      </form>
      {problem && (
        <p className="checkout-error filter-error" role="alert">
          {problem}
        </p>
      )}
      {!problem && (
        <ResultsRegion
          label="Kết quả lịch đặt sân"
          pending={bookings.isPending}
          updating={bookings.isFetching && !bookings.isPending}
          previous={bookings.isPlaceholderData}
          loadingLabel="Đang tải lịch đặt sân…"
        >
          {bookings.isError && (
            <ErrorState error={bookings.error} onRetry={() => void bookings.refetch()} />
          )}
          {bookings.isSuccess && (
            <>
              <p className="booking-results-count" role="status">
                {bookings.data.pagination.totalElements} lượt đặt sân
                {status || date || customerId || courtId ? ' phù hợp bộ lọc' : ''}
              </p>
              {bookings.data.items.length ? (
                <div className="booking-list">
                  {bookings.data.items.map((booking) => {
                    const slots = [...booking.slots].sort((a, b) =>
                      a.startAt.localeCompare(b.startAt),
                    )
                    return (
                      <article className="booking-card" key={booking.id}>
                        <div className="booking-card-main">
                          <BookingStatusBadge status={booking.status} />
                          <h2>
                            <Link
                              to={workspace.booking(booking.id)}
                              state={{ from: location.pathname + location.search }}
                            >
                              {booking.bookingCode}
                            </Link>
                          </h2>
                          <ul className="booking-card-slots">
                            {slots.slice(0, 2).map((slot) => (
                              <li key={slot.id}>
                                <CalendarDays size={15} aria-hidden="true" />
                                <time dateTime={slot.startAt}>
                                  {formatBookingTime(slot.startAt)}
                                </time>
                                <span>– {formatBookingTime(slot.endAt, true)}</span>
                              </li>
                            ))}
                          </ul>
                          {slots.length > 2 && (
                            <p className="muted">Và {slots.length - 2} khung giờ khác</p>
                          )}
                          <p className="booking-created">
                            Đặt lúc {formatBookingTime(booking.createdAt)}
                          </p>
                          {managed && <p className="record-id">Khách hàng: {booking.customerId}</p>}
                        </div>
                        <div className="booking-card-action">
                          <span>{slots.length} khung giờ</span>
                          <strong>{formatMoney(booking.totalAmount)}</strong>
                          <Link
                            className="button button-secondary"
                            to={workspace.booking(booking.id)}
                            state={{ from: location.pathname + location.search }}
                          >
                            Xem chi tiết <ArrowRight size={16} aria-hidden="true" />
                          </Link>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <EmptyState
                  title={status || date ? 'Chưa có lịch đặt phù hợp' : 'Chưa có lượt đặt sân'}
                  description={
                    workspace.admin
                      ? 'Thử đổi bộ lọc hoặc cập nhật danh sách khi có lượt đặt mới.'
                      : 'Bạn có thể đổi bộ lọc hoặc tìm một sân cho buổi chơi tiếp theo.'
                  }
                />
              )}
              {(bookings.data.pagination.totalPages > 1 || page > 0) && (
                <nav className="pagination" aria-label="Phân trang lịch đặt sân">
                  <Button
                    variant="secondary"
                    disabled={bookings.isPlaceholderData || !bookings.data.pagination.hasPrevious}
                    onClick={() => changePage(Math.max(0, page - 1))}
                  >
                    Trang trước
                  </Button>
                  <span>
                    Trang {bookings.data.pagination.page + 1}
                    {bookings.data.pagination.totalPages
                      ? ` / ${bookings.data.pagination.totalPages}`
                      : ''}
                  </span>
                  <Button
                    variant="secondary"
                    disabled={bookings.isPlaceholderData || !bookings.data.pagination.hasNext}
                    onClick={() => changePage(page + 1)}
                  >
                    Trang sau
                  </Button>
                </nav>
              )}
            </>
          )}
        </ResultsRegion>
      )}
    </div>
  )
}
