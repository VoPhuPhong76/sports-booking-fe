import { useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { LoadingState, ErrorState, EmptyState } from '@/shared/components/page-state'
import { Button } from '@/shared/components/button'
import { identityApi } from '../api'
export function Component() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const module = params.get('module') ?? ''
  const query = useQuery({
    queryKey: ['identity', user?.id, 'permissions', module],
    queryFn: ({ signal }) => identityApi.permissions(module, signal),
  })
  return (
    <div className="identity-stack">
      <h1>Danh mục quyền</h1>
      <p>Tra cứu mã quyền và nhóm chức năng tương ứng.</p>
      <form
        className="identity-actions"
        key={module}
        onSubmit={(event) => {
          event.preventDefault()
          const value = String(new FormData(event.currentTarget).get('module') ?? '').trim()
          setParams(value ? { module: value } : {})
        }}
      >
        <div className="form-field">
          <label htmlFor="permission-module">Nhóm chức năng</label>
          <input
            id="permission-module"
            name="module"
            defaultValue={module}
            placeholder="Ví dụ: USER"
          />
        </div>
        <Button type="submit">Lọc quyền</Button>
        <Button variant="secondary" onClick={() => setParams({})}>
          Xem tất cả
        </Button>
      </form>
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
        (query.data.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mã quyền</th>
                  <th>Tên quyền</th>
                  <th>Nhóm</th>
                  <th>Mô tả</th>
                </tr>
              </thead>
              <tbody>
                {query.data.map((item) => (
                  <tr key={item.code}>
                    <td>{item.code}</td>
                    <td>{item.name}</td>
                    <td>{item.module}</td>
                    <td>{item.description || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="Không có quyền phù hợp" description="Thử thay đổi nhóm chức năng." />
        ))}
    </div>
  )
}
