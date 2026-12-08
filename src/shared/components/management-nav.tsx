import { NavLink } from 'react-router'
import { useAuth } from '@/shared/auth/use-auth'
import { useWorkspace } from '@/shared/hooks/use-workspace'
import { ProviderNav } from '@/features/provider/components/provider-nav'

export function ManagementNav() {
  const { user } = useAuth()
  const workspace = useWorkspace()

  if (user?.roles.includes('PROVIDER') && !workspace.admin) {
    return <ProviderNav className="provider-nav-standalone" />
  }

  return (
    <nav className="management-nav" aria-label="Quản lý đặt sân và thanh toán">
      <NavLink
        className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
        to={workspace.management + '/bookings'}
      >
        Booking
      </NavLink>
      <NavLink
        className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
        to={workspace.management + '/payments'}
      >
        Thanh toán
      </NavLink>
    </nav>
  )
}
