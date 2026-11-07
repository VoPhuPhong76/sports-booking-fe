import { Link, NavLink, Outlet } from 'react-router'
import { useAuth } from '@/shared/auth/use-auth'
import { can } from '../access'
import { adminLinks } from './admin-navigation'
export function Component() {
  const { user } = useAuth()
  return (
    <div className="container page-container identity-admin">
      <aside className="admin-sidebar">
        <p className="eyebrow">QUẢN TRỊ</p>
        <nav aria-label="Quản trị hệ thống">
          <NavLink to="/admin" end>
            Tổng quan
          </NavLink>
          {adminLinks
            .filter((link) => can(user, link.permission))
            .map((link) => (
              <NavLink key={link.path} to={link.path} end>
                {link.title}
              </NavLink>
            ))}
        </nav>
        <Link to="/account">Tài khoản của tôi</Link>
      </aside>
      <div className="admin-main">
        <Outlet />
      </div>
    </div>
  )
}
