import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { LayoutDashboard, PanelLeft, ShieldCheck, Sparkles } from 'lucide-react'
import { useAuth } from '@/shared/auth/use-auth'
import { NavigationEffects } from '@/shared/components/navigation-effects'
import { LogoutButton } from '@/shared/components/logout-button'
import { initials } from '@/shared/utils/format'
import { env } from '@/shared/config/env'
import { BrandLogo } from '@/shared/components/brand-logo'
import { NotificationCenter } from '@/features/notifications/notification-center'
import { useStickyHeader } from '@/shared/hooks/use-sticky-header'
import { NavigationDrawer } from '@/shared/components/navigation-drawer'
import { can } from '../access'
import { adminLinks, adminOperationalLinks } from './admin-navigation'
import './admin-workspace.css'

export function Component() {
  const headerRef = useStickyHeader()
  const { user } = useAuth()
  const location = useLocation()
  const navigation = (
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
      {user?.roles.includes('ADMIN') &&
        adminOperationalLinks.map((link) => (
          <NavLink key={link.path} to={link.path}>
            <link.icon />
            {link.title}
          </NavLink>
        ))}
      <NavLink to="/admin/account/security">
        <ShieldCheck /> Bảo mật tài khoản
      </NavLink>
    </nav>
  )
  const account = (
    <>
      <Link
        className="account-link"
        to={can(user, 'USER_READ_SELF') ? '/admin/account' : '/admin/account/security'}
        aria-label="Tài khoản của tôi"
      >
        <span className="avatar">{initials(user?.fullName ?? '')}</span>
        <span className="account-name">{user?.fullName}</span>
      </Link>
      <LogoutButton redirectTo="/admin/login" />
    </>
  )
  return (
    <div className="admin-workspace">
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>
      <aside className="admin-rail">
        <Link to="/admin" className="admin-brand" aria-label={env.appName + ' — Quản trị'}>
          <BrandLogo inverse />
        </Link>
        {navigation}
      </aside>
      <div className="admin-body">
        <header ref={headerRef} className="admin-toolbar">
          <div className="admin-toolbar-title">
            <NavigationDrawer key={location.key} admin account={account}>
              {navigation}
            </NavigationDrawer>
            <PanelLeft aria-hidden="true" /> <span>Quản trị</span>
          </div>
          <div>
            <NotificationCenter />
            <div className="header-account-actions">{account}</div>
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
