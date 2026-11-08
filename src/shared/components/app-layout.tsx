import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowUpRight,
  CalendarDays,
  Compass,
  CreditCard,
  House,
  LayoutGrid,
  LogOut,
  MapPin,
  LoaderCircle,
} from 'lucide-react'
import { restoreSession } from '@/shared/api/client'
import { logout } from '@/features/auth/api'
import { useAuth } from '@/shared/auth/use-auth'
import { env } from '@/shared/config/env'
import { initials } from '@/shared/utils/format'
import { Button } from './button'
import { canAdmin } from '@/features/identity/access'
import { SiteFooter } from './site-footer'
import { NavigationEffects } from './navigation-effects'

export function AppLayout() {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [loggingOut, setLoggingOut] = useState(false)

  async function handleLogout() {
    setLoggingOut(true)
    await queryClient.cancelQueries()
    try {
      await logout()
    } catch {
      // Local session is already cleared even if the server is temporarily unavailable.
    } finally {
      queryClient.clear()
      setLoggingOut(false)
      navigate('/', { replace: true })
    }
  }

  return (
    <>
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>
      <header className="site-header" id="dau-trang" tabIndex={-1}>
        <div className="container header-inner">
          <Link className="brand" to="/" aria-label={env.appName + ' — Trang chủ'}>
            <img src="/favicon.svg" alt="" width="38" height="38" />
            <span>
              {env.appName}
              <small>TÌM SÂN, VÀO TRẬN</small>
            </span>
          </Link>
          <nav aria-label="Điều hướng chính" className="main-nav">
            <NavLink
              end
              className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
              to="/"
            >
              <House size={16} aria-hidden="true" /> Trang chủ
            </NavLink>
            <NavLink
              className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
              to="/courts"
            >
              <Compass size={16} aria-hidden="true" /> Khám phá sân
            </NavLink>
            {auth.user?.roles.includes('CUSTOMER') && (
              <NavLink
                className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
                to="/bookings"
              >
                <CalendarDays size={16} aria-hidden="true" /> Lịch đặt của tôi
              </NavLink>
            )}
            {auth.user?.roles.includes('PROVIDER') && (
              <NavLink
                className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
                to="/provider"
              >
                <MapPin size={16} aria-hidden="true" /> Sân của tôi
              </NavLink>
            )}
            {auth.user?.roles.includes('CUSTOMER') && (
              <NavLink
                className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
                to="/payments"
              >
                <CreditCard size={16} aria-hidden="true" /> Thanh toán của tôi
              </NavLink>
            )}
            {auth.user?.roles.some((role) => role === 'PROVIDER' || role === 'ADMIN') && (
              <NavLink
                className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
                to="/management"
              >
                <LayoutGrid size={16} aria-hidden="true" /> Quản lý đặt sân
              </NavLink>
            )}
            {canAdmin(auth.user) && (
              <NavLink
                className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
                to="/admin"
              >
                <LayoutGrid size={16} aria-hidden="true" /> Quản trị
              </NavLink>
            )}
          </nav>
          <div className="header-actions">
            {auth.user ? (
              <>
                <Link to="/account" className="account-link">
                  <span className="avatar">{initials(auth.user.fullName)}</span>
                  <span className="account-name">{auth.user.fullName}</span>
                </Link>
                <Button
                  variant="ghost"
                  className="logout-button"
                  onClick={() => {
                    void handleLogout()
                  }}
                  busy={loggingOut}
                  aria-label="Đăng xuất"
                >
                  <LogOut size={18} aria-hidden="true" />
                </Button>
              </>
            ) : auth.status === 'restoring' ? (
              <span className="text-link" role="status">
                <LoaderCircle className="spin" size={16} aria-hidden="true" />
                Đang khôi phục phiên…
              </span>
            ) : auth.status === 'restore-unavailable' ? (
              <Button variant="secondary" onClick={() => void restoreSession()}>
                Thử lại phiên đăng nhập
              </Button>
            ) : (
              <Link to="/login" className="button button-primary">
                Đăng nhập <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <SiteFooter user={auth.user} status={auth.status} />
      <NavigationEffects />
    </>
  )
}
