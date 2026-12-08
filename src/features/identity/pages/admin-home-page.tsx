import { Link } from 'react-router'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { useQuery } from '@tanstack/react-query'
import { identityApi } from '../api'
import { ArrowUpRight } from 'lucide-react'
import { useAuth } from '@/shared/auth/use-auth'
import { can } from '../access'
import { adminLinks, adminOperationalLinks } from '../components/admin-navigation'
import { useBookings } from '@/features/bookings/queries'
import { usePayments } from '@/features/payments/queries'

export function Component() {
  const { user } = useAuth()
  const actions = adminLinks.filter((link) => can(user, link.permission))
  const administrator = Boolean(user?.roles.includes('ADMIN'))
  const bookings = useBookings({ page: 0, size: 1 }, administrator)
  const payments = usePayments({ page: 0, size: 1 }, administrator)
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
  usePageLoading(bookings.isLoading || payments.isLoading || users.isLoading || roles.isLoading)
  return (
    <section className="identity-stack">
      <h1>Quản trị hệ thống</h1>
      {(administrator || can(user, 'USER_READ') || can(user, 'ROLE_READ')) && (
        <div className="admin-metrics">
          {administrator && (
            <>
              <Link to="/admin/bookings">
                <small>Lượt đặt sân</small>
                <strong>
                  {bookings.data?.pagination.totalElements ??
                    (bookings.isError ? 'Chưa tải được' : '…')}
                </strong>
                <ArrowUpRight />
              </Link>
              <Link to="/admin/payments">
                <small>Thanh toán</small>
                <strong>
                  {payments.data?.pagination.totalElements ??
                    (payments.isError ? 'Chưa tải được' : '…')}
                </strong>
                <ArrowUpRight />
              </Link>
            </>
          )}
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
          <h2>Vận hành hệ thống</h2>
          {adminOperationalLinks.map(({ path, title, description, icon: Icon }) => (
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
    </section>
  )
}
