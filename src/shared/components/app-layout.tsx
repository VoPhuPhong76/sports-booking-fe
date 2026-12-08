import { LogoutButton } from './logout-button'
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router'
import { adminDestination, loginDestination, providerDestination } from '@/shared/auth/workspace'
import { LoadingState } from './page-state'
import {
  ArrowUpRight,
  CalendarDays,
  Compass,
  CreditCard,
  House,
  LayoutGrid,
  MapPin,
} from 'lucide-react'
import { restoreSession } from '@/shared/api/client'
import { useAuth } from '@/shared/auth/use-auth'
import { env } from '@/shared/config/env'
import { initials } from '@/shared/utils/format'
import { Button } from './button'
import { canAdmin } from '@/features/identity/access'
import { SiteFooter } from './site-footer'
import { NavigationEffects } from './navigation-effects'
import { BrandLogo } from './brand-logo'
import { NotificationCenter } from '@/features/notifications/notification-center'
import { PendingBookingReminder } from '@/features/bookings/components/pending-booking-reminder'
import { useStickyHeader } from '@/shared/hooks/use-sticky-header'
import { NavigationDrawer } from './navigation-drawer'

export function AppLayout() {
  const auth = useAuth()
  const headerRef = useStickyHeader(
    auth.status !== 'restoring' && !auth.user?.roles.includes('ADMIN'),
  )
  const location = useLocation()
  if (auth.status === 'restoring') return <LoadingState fullPage label="Đang khôi phục phiên…" />
  if (auth.user?.roles.includes('ADMIN')) {
    return (
      <Navigate
        replace
        state={location.state}
        to={
          location.pathname === '/login'
            ? loginDestination(
                auth.user,
                typeof location.state?.from === 'string' ? location.state.from : undefined,
              )
            : adminDestination(location.pathname, location.search)
        }
      />
    )
  }
  if (
    auth.user?.roles.includes('PROVIDER') &&
    /^\/management(?:\/(bookings|payments))?$/.test(location.pathname)
  ) {
    return (
      <Navigate
        replace
        state={location.state}
        to={providerDestination(location.pathname, location.search)}
      />
    )
  }
  const navigation = (
    <nav aria-label="Điều hướng chính" className="main-nav">
      <NavLink end className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')} to="/">
        <House size={16} aria-hidden="true" /> Trang chủ
      </NavLink>
      <NavLink className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')} to="/courts">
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
          <MapPin size={16} aria-hidden="true" /> Kênh chủ sân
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
      {canAdmin(auth.user) && (
        <NavLink className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')} to="/admin">
          <LayoutGrid size={16} aria-hidden="true" /> Quản trị
        </NavLink>
      )}
    </nav>
  )
  const account = auth.user ? (
    <>
      <Link to="/account" className="account-link">
        <span className="avatar">{initials(auth.user.fullName)}</span>
        <span className="account-name">{auth.user.fullName}</span>
      </Link>
      <LogoutButton />
    </>
  ) : auth.status === 'restore-unavailable' ? (
    <Button variant="secondary" onClick={() => void restoreSession()}>
      Thử lại phiên đăng nhập
    </Button>
  ) : (
    <Link to="/login" className="button button-primary">
      Đăng nhập <ArrowUpRight size={16} aria-hidden="true" />
    </Link>
  )
  return (
    <>
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>
      <header ref={headerRef} className="site-header" id="dau-trang" tabIndex={-1}>
        <div className="container header-inner">
          <NavigationDrawer key={location.key} account={account}>
            {navigation}
          </NavigationDrawer>
          <Link className="brand" to="/" aria-label={env.appName + ' — Trang chủ'}>
            <BrandLogo />
            <small>TÌM SÂN, VÀO TRẬN</small>
          </Link>
          {navigation}
          <div className="header-actions">
            <NotificationCenter />
            <div className="header-account-actions">{account}</div>
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <SiteFooter user={auth.user} status={auth.status} />
      <PendingBookingReminder />
      <NavigationEffects />
    </>
  )
}
