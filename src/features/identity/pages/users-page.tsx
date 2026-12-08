import { Link } from 'react-router'
import { useFilterParams } from '@/shared/hooks/use-filter-params'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { ErrorState, EmptyState } from '@/shared/components/page-state'
import { ResultsRegion } from '@/shared/components/results-region'
import { Button } from '@/shared/components/button'
import { identityApi } from '../api'
import { can, userStatusLabels } from '../access'

export function Component() {
  const { user } = useAuth()
  const [params, setParams] = useFilterParams()
  const status = Object.hasOwn(userStatusLabels, params.get('status') ?? '')
    ? params.get('status')!
    : ''
  const rawPage = Number(params.get('page') ?? 0)
  const page = Number.isSafeInteger(rawPage) && rawPage >= 0 ? rawPage : 0
  const query = useQuery<Awaited<ReturnType<typeof identityApi.users>>>({
    queryKey: ['identity', user?.id, 'users', status, page],
    placeholderData: (data, query) => (query?.queryKey[1] === user?.id ? data : undefined),
    queryFn: ({ signal }) => identityApi.users(status, page, signal),
  })
  return (
    <div className="identity-stack">
      <div className="identity-heading">
        <div>
          <p className="eyebrow">QUẢN TRỊ TÀI KHOẢN</p>
          <h1>Người dùng</h1>
        </div>
        {can(user, 'USER_CREATE') && (
          <Link className="button button-primary" to="/admin/users/new">
            Tạo người dùng
          </Link>
        )}
      </div>
      <div className="form-field">
        <label htmlFor="user-status">Trạng thái tài khoản</label>
        <select
          id="user-status"
          value={status}
          onChange={(event) => setParams(event.target.value ? { status: event.target.value } : {})}
        >
          <option value="">Tất cả trạng thái</option>
          {Object.entries(userStatusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <ResultsRegion
        fullPage
        label="Danh sách người dùng"
        layout="table"
        pending={query.isPending}
        updating={query.isFetching && !query.isPending}
        previous={query.isPlaceholderData}
      >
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
            <>
              <p>{query.data.pagination.totalElements} tài khoản</p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Họ và tên</th>
                      <th>Email</th>
                      <th>Vai trò</th>
                      <th>Trạng thái</th>
                      <th>Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody>
                    {query.data.items.map((item) => (
                      <tr key={item.id}>
                        <td>{item.fullName}</td>
                        <td>{item.email}</td>
                        <td>{item.roles.join(', ')}</td>
                        <td>{userStatusLabels[item.status] ?? item.status}</td>
                        <td>
                          <Link to={'/admin/users/' + item.id}>Xem {item.fullName}</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <EmptyState
              title="Không có tài khoản phù hợp"
              description="Thử chọn trạng thái khác để xem danh sách."
            />
          ))}
        {query.data && (
          <nav className="pagination" aria-label="Phân trang người dùng">
            <Button
              variant="secondary"
              disabled={query.isPlaceholderData || !query.data.pagination.hasPrevious}
              onClick={() => setParams({ ...(status ? { status } : {}), page: String(page - 1) })}
            >
              Trang trước
            </Button>
            <span>
              Trang {query.data.pagination.page + 1} /{' '}
              {Math.max(1, query.data.pagination.totalPages)}
            </span>
            <Button
              variant="secondary"
              disabled={query.isPlaceholderData || !query.data.pagination.hasNext}
              onClick={() => setParams({ ...(status ? { status } : {}), page: String(page + 1) })}
            >
              Trang sau
            </Button>
          </nav>
        )}
      </ResultsRegion>
    </div>
  )
}
