import { useQuery } from '@tanstack/react-query'
import { UserRound } from 'lucide-react'
import { getMe } from '../api'
import { useAuth } from '@/shared/auth/use-auth'
import { ErrorState, LoadingState } from '@/shared/components/page-state'

export function Component() {
  const auth = useAuth()
  const query = useQuery({
    queryKey: ['account', auth.user?.id],
    queryFn: ({ signal }) => getMe(signal),
  })
  if (query.isPending) return <LoadingState label="Đang tải tài khoản…" />
  if (query.isError)
    return (
      <div className="container page-container">
        <ErrorState
          error={query.error}
          onRetry={() => {
            void query.refetch()
          }}
        />
      </div>
    )
  return (
    <div className="container page-container narrow-page">
      <p className="eyebrow">TÀI KHOẢN CỦA BẠN</p>
      <h1>Thông tin cá nhân</h1>
      <section className="content-panel account-panel">
        <span className="section-icon">
          <UserRound size={24} aria-hidden="true" />
        </span>
        <h2>{query.data.fullName}</h2>
        <dl className="info-list">
          <div>
            <dt>Email</dt>
            <dd>{query.data.email}</dd>
          </div>
          <div>
            <dt>Số điện thoại</dt>
            <dd>{query.data.phone || 'Chưa cập nhật'}</dd>
          </div>
          <div>
            <dt>Trạng thái</dt>
            <dd>{query.data.status === 'ACTIVE' ? 'Đang hoạt động' : query.data.status}</dd>
          </div>
          <div>
            <dt>Vai trò</dt>
            <dd>{query.data.roles.join(', ')}</dd>
          </div>
        </dl>
      </section>
    </div>
  )
}
