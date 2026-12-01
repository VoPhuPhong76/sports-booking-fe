import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { courtsApi } from '@/features/courts/api'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { EmptyState, ErrorState, LoadingState } from '@/shared/components/page-state'
import { readPage } from '@/shared/utils/format'

export function Component() {
  const auth = useAuth()
  const [params, setParams] = useSearchParams()
  const page = readPage(params.get('page'))
  const query = useQuery({
    queryKey: ['provider-courts', auth.user?.id, page],
    queryFn: ({ signal }) => courtsApi.owned(page, signal),
  })
  return (
    <div className="container page-container">
      <div className="page-heading">
        <p className="eyebrow">DÀNH CHO CHỦ SÂN</p>
        <h1>Sân của tôi</h1>
        <Link className="button button-primary" to="/provider/courts/new">
          Tạo sân
        </Link>
      </div>
      {query.isPending && <LoadingState />}
      {query.isError && (
        <ErrorState
          error={query.error}
          onRetry={() => {
            void query.refetch()
          }}
        />
      )}
      {query.data &&
        (query.data.items.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tên sân</th>
                  <th>Môn thể thao</th>
                  <th>Thành phố</th>
                  <th>Trạng thái</th>
                  <th>Quản lý</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((court) => (
                  <tr key={court.id}>
                    <td>
                      <strong>{court.name}</strong>
                    </td>
                    <td>{court.sportName}</td>
                    <td>{court.city}</td>
                    <td>
                      <span className={'badge ' + court.status.toLowerCase()}>
                        {
                          { DRAFT: 'Bản nháp', ACTIVE: 'Đã công bố', INACTIVE: 'Ngừng hoạt động' }[
                            court.status
                          ]
                        }
                      </span>
                    </td>
                    <td>
                      <Link to={'/provider/courts/' + court.id + '/images'}>Quản lý ảnh</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="Bạn chưa có sân nào"
            description="Các sân được tạo cho tài khoản này sẽ xuất hiện tại đây."
          />
        ))}
      {query.data && query.data.pagination.totalPages > 1 && (
        <nav className="pagination" aria-label="Phân trang sân của tôi">
          <Button
            variant="secondary"
            disabled={!query.data.pagination.hasPrevious}
            onClick={() => setParams({ page: String(page - 1) })}
          >
            Trang trước
          </Button>
          <span>
            Trang {page + 1} / {query.data.pagination.totalPages}
          </span>
          <Button
            variant="secondary"
            disabled={!query.data.pagination.hasNext}
            onClick={() => setParams({ page: String(page + 1) })}
          >
            Trang sau
          </Button>
        </nav>
      )}
    </div>
  )
}
