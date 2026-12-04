import { Link, NavLink, Outlet } from 'react-router'
import { LayoutDashboard, PanelLeft, Star, ArrowUpRight, Sparkles, Trophy } from 'lucide-react'
import { useAuth } from '@/shared/auth/use-auth'
import { NavigationEffects } from '@/shared/components/navigation-effects'
import { LogoutButton } from '@/shared/components/logout-button'
import { initials } from '@/shared/utils/format'
import { env } from '@/shared/config/env'
import { can } from '../access'
import { adminLinks } from './admin-navigation'
import './admin-workspace.css'

export function Component() {
  const { user } = useAuth()
  return (
    <div className="admin-workspace">
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>
      <aside className="admin-rail">
        <Link to="/admin" className="admin-brand">
          <img src="/favicon.svg" alt="" width="34" height="34" />
          {env.appName}
        </Link>
        <nav aria-label="Quản trị hệ thống">
          <NavLink to="/admin" end>
            <LayoutDashboard />
            Tổng quan
          </NavLink>
          {adminLinks
            .filter((link) => can(user, link.permission))
            .map((link) => (
              <NavLink key={link.path} to={link.path} end>
                <link.icon />
                {link.title}
              </NavLink>
            ))}
          {user?.roles.includes('ADMIN') && (
            <NavLink to="/admin/recommendations">
              <Sparkles />
              Gợi ý sân
            </NavLink>
          )}
          {user?.roles.includes('ADMIN') && (
            <>
              <NavLink to="/admin/sports">
                <Trophy />
                Môn thể thao
              </NavLink>
              <NavLink to="/admin/reviews">
                <Star />
                Đánh giá sân
              </NavLink>
            </>
          )}
        </nav>
        <Link className="admin-exit" to="/">
          Về trang sân <ArrowUpRight />
        </Link>
      </aside>
      <div className="admin-body">
        <header className="admin-toolbar">
          <span>
            <PanelLeft /> Quản trị
          </span>
          <div>
            <Link
              className="account-link"
              to={can(user, 'USER_READ_SELF') ? '/account' : '/account/security'}
              aria-label="Tài khoản của tôi"
            >
              <span className="avatar">{initials(user?.fullName ?? '')}</span>
              {user?.fullName}
            </Link>
            <LogoutButton />
          </div>
        </header>
        <main id="main-content" className="admin-main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      <NavigationEffects />
    </div>
  )
}
