import { Link, NavLink, Outlet, useLocation } from 'react-router'
import {
  ArrowUpRight,
  CalendarCheck2,
  Clock3,
  CreditCard,
  LayoutDashboard,
  MapPin,
  MessageSquareText,
  PanelLeft,
  PlusCircle,
  ShieldCheck,
  User,
} from 'lucide-react'
import { NotificationCenter } from '@/features/notifications/notification-center'
import { useAuth } from '@/shared/auth/use-auth'
import { Badge } from '@/shared/components/primitives/badge'
import { BrandLogo } from '@/shared/components/brand-logo'
import { LogoutButton } from '@/shared/components/logout-button'
import { NavigationDrawer } from '@/shared/components/navigation-drawer'
import { NavigationEffects } from '@/shared/components/navigation-effects'
import { env } from '@/shared/config/env'
import { useStickyHeader } from '@/shared/hooks/use-sticky-header'
import { initials } from '@/shared/utils/format'
import '../provider.css'

export function Component() {
  const headerRef = useStickyHeader()
  const { user } = useAuth()
  const location = useLocation()

  const isCourtSubpage =
    location.pathname.startsWith('/provider/courts/') &&
    location.pathname !== '/provider/courts/new'

  const navigation = (
    <nav aria-label="Điều hướng kênh chủ sân">
      <p className="provider-rail-group">Vận hành</p>
      <NavLink to="/provider" end>
        <LayoutDashboard />
        <span>Tổng quan</span>
      </NavLink>
      <NavLink to="/provider/schedule">
        <Clock3 />
        <span>Lịch & Khung giờ</span>
      </NavLink>
      <NavLink to="/provider/bookings">
        <CalendarCheck2 />
        <span>Booking</span>
      </NavLink>
      <NavLink to="/provider/payments">
        <CreditCard />
        <span>Thanh toán</span>
      </NavLink>

      <p className="provider-rail-group">Quản lý sân</p>
      <NavLink
        to="/provider/courts"
        end
        className={({ isActive }) => (isActive || isCourtSubpage ? 'active' : undefined)}
      >
        <MapPin />
        <span>Sân của tôi</span>
      </NavLink>
      <NavLink to="/provider/courts/new">
        <PlusCircle />
        <span>Tạo sân mới</span>
      </NavLink>
      <NavLink to="/provider/reviews">
        <MessageSquareText />
        <span>Đánh giá & Phản hồi</span>
      </NavLink>

      <p className="provider-rail-group">Tài khoản</p>
      <NavLink to="/provider/account" end>
        <User />
        <span>Thông tin cá nhân</span>
      </NavLink>
      <NavLink to="/provider/account/security">
        <ShieldCheck />
        <span>Bảo mật tài khoản</span>
      </NavLink>

      <div className="provider-rail-divider" />
      <Link to="/" className="provider-rail-public">
        <span>Trang công khai</span>
        <ArrowUpRight />
      </Link>
    </nav>
  )

  const account = (
    <>
      <Link className="account-link" to="/provider/account" aria-label="Tài khoản của tôi">
        <span className="avatar">{initials(user?.fullName ?? '')}</span>
        <span className="account-name">{user?.fullName}</span>
      </Link>
      <LogoutButton />
    </>
  )

  return (
    <div className="provider-workspace">
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>
      <aside className="provider-rail">
        <div className="provider-rail-brand">
          <Link to="/provider" aria-label={env.appName + ' — Kênh chủ sân'}>
            <BrandLogo />
          </Link>
          <Badge variant="secondary" size="sm">
            Chủ sân
          </Badge>
        </div>
        {navigation}
      </aside>
      <div className="provider-body">
        <header ref={headerRef} className="provider-toolbar">
          <div className="provider-toolbar-title">
            <NavigationDrawer key={location.key} workspace="provider" account={account}>
              {navigation}
            </NavigationDrawer>
            <PanelLeft aria-hidden="true" />
            <span>Kênh chủ sân</span>
          </div>
          <div className="provider-toolbar-actions">
            <NotificationCenter />
            <div className="header-account-actions">{account}</div>
          </div>
        </header>
        <main id="main-content" className="provider-main" tabIndex={-1}>
          <div className="provider-shell">
            <Outlet />
          </div>
        </main>
      </div>
      <NavigationEffects />
    </div>
  )
}
