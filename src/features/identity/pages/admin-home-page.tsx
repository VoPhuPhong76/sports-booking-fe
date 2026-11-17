import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { identityApi } from '../api'
import { ArrowUpRight, Star } from 'lucide-react'
import { useAuth } from '@/shared/auth/use-auth'
import { can } from '../access'
import { adminLinks } from '../components/admin-navigation'

export function Component() {
  const { user } = useAuth()
  const actions = adminLinks.filter((link) => can(user, link.permission))
  const users = useQuery({
    queryKey: ['identity', user?.id, 'users', '', 0],
    queryFn: ({ signal }) => identityApi.users('', 0, signal),
    enabled: can(user, 'USER_READ'),
  })
  const roles = useQuery({
    queryKey: ['identity', user?.id, 'roles'],
    queryFn: ({ signal }) => identityApi.roles(signal),
    enabled: can(user, 'ROLE_READ'),
  })
  return (
    <section className="identity-stack">
      <h1>Quản trị hệ thống</h1>
      {(can(user, 'USER_READ') || can(user, 'ROLE_READ')) && (
        <div className="admin-metrics">
          {can(user, 'USER_READ') && (
            <Link to="/admin/users">
              <small>Tổng số người dùng</small>
              <strong>
                {users.data?.pagination.totalElements ?? (users.isError ? 'Chưa tải được' : '…')}
              </strong>
              <ArrowUpRight />
            </Link>
          )}
          {can(user, 'ROLE_READ') && (
            <Link to="/admin/roles">
              <small>Vai trò hệ thống</small>
              <strong>{roles.data?.length ?? (roles.isError ? 'Chưa tải được' : '…')}</strong>
              <ArrowUpRight />
            </Link>
          )}
        </div>
      )}
      {actions.length > 0 && (
        <section className="admin-directory">
          <h2>Tài khoản và phân quyền</h2>
          {actions.map(({ path, title, description, icon: Icon }) => (
            <Link key={path} to={path}>
              <span className="admin-action-icon">
                <Icon />
              </span>
              <span>
                <strong>{title}</strong>
                <small>{description}</small>
              </span>
              <ArrowUpRight />
            </Link>
          ))}
        </section>
      )}
      {user?.roles.includes('ADMIN') && (
        <section className="admin-directory">
          <h2>Nội dung trên sân</h2>
          <Link to="/admin/reviews">
            <span className="admin-action-icon">
              <Star />
            </span>
            <span>
              <strong>Đánh giá sân</strong>
              <small>Kiểm tra nhận xét và quản lý nội dung công khai.</small>
            </span>
            <ArrowUpRight />
          </Link>
        </section>
      )}
    </section>
  )
}
