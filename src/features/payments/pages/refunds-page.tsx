import { Link } from 'react-router'
import { Button } from '@/shared/components/button'
import { EmptyState, ErrorState, SectionLoadingState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { useFilterDraft, useFilterParams } from '@/shared/hooks/use-filter-params'
import { readPage, formatMoney } from '@/shared/utils/format'
import {
  filterProblem,
  formFilters,
  paymentDateRange,
  readUuid,
} from '@/shared/utils/record-filters'
import { formatBookingTime, readBookingDate } from '@/features/bookings/presentation'
import { refundStatusSchema } from '../admin-api'
import { useRefunds } from '../admin-queries'
import { refundStatusLabels } from '../presentation'

const readStatus = (value: string) =>
  refundStatusSchema.safeParse(value).success ? value : undefined
export function Component() {
  const [params, setParams] = useFilterParams()
  const page = readPage(params.get('page'))
  const status = refundStatusSchema.safeParse(params.get('status'))
  const problem =
    filterProblem(params, {
      paymentId: readUuid,
      paymentTransactionId: readUuid,
      status: readStatus,
      from: readBookingDate,
      to: readBookingDate,
    }) ||
    (params.get('from') && params.get('to') && params.get('from')! > params.get('to')!
      ? 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.'
      : null)
  const query = useRefunds(
    {
      paymentId: readUuid(params.get('paymentId')),
      paymentTransactionId: readUuid(params.get('paymentTransactionId')),
      status: status.success ? status.data : undefined,
      ...paymentDateRange(params.get('from'), params.get('to')),
      page,
      size: 20,
    },
    !problem,
  )
  usePageLoading(query.isLoading)
  const draft = useFilterDraft({
    paymentId: params.get('paymentId') || '',
    paymentTransactionId: params.get('paymentTransactionId') || '',
    status: params.get('status') || '',
    from: params.get('from') || '',
    to: params.get('to') || '',
  })
  function changePage(value: number) {
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      next.set('page', String(value))
      return next
    })
  }
  return (
    <div className="workflow-stack refunds-page">
      <div className="workflow-heading">
        <div>
          <p className="eyebrow">THANH TOÁN</p>
          <h1>Quản lý hoàn tiền</h1>
          <p>Yêu cầu hoàn tiền và kết quả chuyển tiền thủ công.</p>
        </div>
        <Button
          variant="secondary"
          disabled={Boolean(problem)}
          busy={query.isFetching}
          onClick={() => void query.refetch()}
        >
          Cập nhật hoàn tiền
        </Button>
      </div>
      <form
        className="workflow-filter"
        aria-label="Lọc hoàn tiền"
        onSubmit={(event) => {
          event.preventDefault()
          setParams(formFilters(event.currentTarget))
        }}
      >
        <label className="form-field">
          ID thanh toán
          <input name="paymentId" {...draft.field('paymentId')} />
        </label>
        <label className="form-field">
          ID giao dịch
          <input name="paymentTransactionId" {...draft.field('paymentTransactionId')} />
        </label>
        <label className="form-field">
          Trạng thái hoàn tiền
          <select name="status" {...draft.field('status')}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(refundStatusLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          Từ ngày
          <input type="date" name="from" {...draft.field('from')} />
        </label>
        <label className="form-field">
          Đến hết ngày
          <input type="date" name="to" {...draft.field('to')} />
        </label>
        <Button type="submit" variant="secondary">
          Áp dụng
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            draft.clear()
            setParams({})
          }}
        >
          Xóa bộ lọc
        </Button>
      </form>
      {problem ? (
        <p role="alert">{problem}</p>
      ) : query.isPending ? (
        <SectionLoadingState label="Đang tải hoàn tiền…" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          {!query.data.items.length && (
            <EmptyState
              title="Chưa có yêu cầu hoàn tiền"
              description="Mở chi tiết thanh toán để tạo yêu cầu cho giao dịch đã thu."
            />
          )}
          {query.data.items.map((refund) => (
            <article key={refund.id} className="content-panel workflow-panel">
              <div className="workflow-heading">
                <h2>
                  <Link to={'/admin/refunds/' + encodeURIComponent(refund.id)}>
                    {formatMoney(refund.amount)}
                  </Link>
                </h2>
                <span className="badge">{refundStatusLabels[refund.status]}</span>
              </div>
              <p>{refund.reason}</p>
              <p>Tạo lúc {formatBookingTime(refund.createdAt)}</p>
              <Link
                to={'/admin/refunds/' + encodeURIComponent(refund.id)}
                state={{ from: '/admin/refunds?' + params }}
              >
                Xem và xử lý hoàn tiền
              </Link>
            </article>
          ))}
          {query.data.pagination.totalPages > 1 && (
            <nav className="pagination" aria-label="Phân trang hoàn tiền">
              <Button
                variant="secondary"
                disabled={!query.data.pagination.hasPrevious || query.isFetching}
                onClick={() => changePage(page - 1)}
              >
                Trang trước
              </Button>
              <span>
                Trang {page + 1} / {query.data.pagination.totalPages}
              </span>
              <Button
                variant="secondary"
                disabled={!query.data.pagination.hasNext || query.isFetching}
                onClick={() => changePage(page + 1)}
              >
                Trang sau
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
