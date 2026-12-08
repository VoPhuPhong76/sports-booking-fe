import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { SectionLoadingState, ErrorState, EmptyState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { identityApi } from '../api'
export function Component() {
  const { user } = useAuth()
  const query = useQuery({
    queryKey: ['identity', user?.id, 'roles'],
    queryFn: ({ signal }) => identityApi.roles(signal),
  })
  usePageLoading(query.isLoading)
  return (
    <div className="identity-stack">
      <h1>Vai trò hệ thống</h1>
      <p>Xem danh sách quyền của từng vai trò. Thay đổi quyền cần xác nhận bằng OTP.</p>
      {query.isPending && <SectionLoadingState label="Đang tải danh sách vai trò…" />}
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
          <div className="admin-card-grid">
            {query.data.map((role) => (
              <Link
                key={role.code}
                to={'/admin/roles/' + encodeURIComponent(role.code)}
                className="content-panel identity-stack"
              >
                <h2>{role.name}</h2>
                <p>{role.code}</p>
                <p>{role.description}</p>
                <span>{role.permissionCodes.length} quyền · Xem chi tiết →</span>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Chưa có vai trò"
            description="Vai trò sẽ xuất hiện khi được cấu hình trong hệ thống."
          />
        ))}
    </div>
  )
}
